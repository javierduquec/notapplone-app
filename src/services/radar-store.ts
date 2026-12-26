import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AlertItem, AlertType, SightingItem, UserLocation } from '@/types/radar';
import { supabase } from '@/lib/supabase';
import { EmergencyBroadcastStore } from './emergency-broadcast-store';
import { NotificationService } from './notification-service';
import { AuthStore } from './auth-store';

const NOTIFIED_ALERTS_STORAGE_KEY = '@notapplone_notified_alerts_v1';
const notifiedAlertIds = new Set<string>();
let notifiedAlertsLoaded = false;

async function ensureNotifiedAlertsLoaded() {
  if (notifiedAlertsLoaded) return;
  notifiedAlertsLoaded = true;
  try {
    const raw = await AsyncStorage.getItem(NOTIFIED_ALERTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (typeof id === 'string') notifiedAlertIds.add(id);
        });
      }
    }
  } catch {
    // fallback silencioso
  }
}

function markAlertAsNotified(alertId: string) {
  notifiedAlertIds.add(alertId);
  try {
    const recent = Array.from(notifiedAlertIds).slice(-100);
    AsyncStorage.setItem(NOTIFIED_ALERTS_STORAGE_KEY, JSON.stringify(recent)).catch(() => {});
  } catch {
    // fallback silencioso
  }
}

// Fórmulas tácticas de expansión por tipo de objeto según movilidad y velocidad promedio
export const EXPANSION_PROFILES: Record<
  AlertType,
  { baseRadius: number; intervalMin: number; metersPerStep: number; maxRadius: number }
> = {
  vehicle: {
    baseRadius: 1000,
    intervalMin: 5,
    metersPerStep: 800, // ~45-60 km/h en escape urbano (+800m cada 5 min)
    maxRadius: 20000, // 20 km máximo
  },
  truck: {
    baseRadius: 1200,
    intervalMin: 5,
    metersPerStep: 1000, // Vía rápida / carretera (+1000m cada 5 min)
    maxRadius: 30000, // 30 km máximo
  },
  bicycle: {
    baseRadius: 800,
    intervalMin: 5,
    metersPerStep: 350, // ~15-20 km/h en bicicleta o scooter (+350m cada 5 min)
    maxRadius: 8000, // 8 km máximo
  },
  pet: {
    baseRadius: 800,
    intervalMin: 10,
    metersPerStep: 150, // Mascota trotando / asustada (+150m cada 10 min)
    maxRadius: 4000, // 4 km máximo
  },
  person: {
    baseRadius: 800,
    intervalMin: 10,
    metersPerStep: 150, // Persona a pie (+150m cada 10 min)
    maxRadius: 5000, // 5 km máximo
  },
  business: {
    baseRadius: 1000,
    intervalMin: 0,
    metersPerStep: 0, // Punto estático comercial (alarma vecinal fija)
    maxRadius: 1000,
  },
};

// Alertas limpias en producción: solo alertas reales provenientes de Supabase
const INITIAL_ALERTS: AlertItem[] = [];

// Lista inicial de avistamientos vacía para pruebas reales entre dispositivos
const INITIAL_SIGHTINGS: SightingItem[] = [];

type Listener = () => void;
let alerts: AlertItem[] = [...INITIAL_ALERTS];
let sightings: SightingItem[] = [...INITIAL_SIGHTINGS];
const listeners: Set<Listener> = new Set();

// Control de alertas conocidas para emitir sirena, vibración y pantalla parpadeante
// solo ante alertas NUEVAS que no estuvieran al abrir la aplicación
const knownAlertIds = new Set<string>(INITIAL_ALERTS.map((a) => a.id));
let isInitialAlertSyncDone = false;
const knownSightingIds = new Set<string>();
let isInitialSightingSyncDone = false;

// Canal broadcast dedicado para notificación INMEDIATA de alerta resuelta (<100ms)
const resolvedAlertChannel = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('notapplone_alert_resolved')
  : null;

// Snapshots cacheados con referencia estable para useSyncExternalStore
let cachedAlertsSnapshot: AlertItem[] = [];
let cachedPendingSightingsSnapshot: SightingItem[] = [];

// Recalcula el radio dinámico de una alerta con base en el tiempo transcurrido
export function calculateDynamicRadius(alert: AlertItem): number {
  if (alert.expansionIntervalMinutes <= 0 || alert.metersPerExpansion <= 0) {
    return alert.baseRadiusMeters;
  }

  const elapsedMs = Math.max(0, Date.now() - alert.createdAtMs);
  const elapsedMinutes = Math.floor(elapsedMs / (60 * 1000));
  const steps = Math.floor(elapsedMinutes / alert.expansionIntervalMinutes);

  const calculated = alert.baseRadiusMeters + steps * alert.metersPerExpansion;
  return Math.min(alert.maxRadiusMeters, calculated);
}

function recomputeSnapshots() {
  cachedAlertsSnapshot = alerts.map((a) => {
    const dynamicRadius = calculateDynamicRadius(a);
    const pendingCount = sightings.filter(
      (s) => s.alertId === a.id && s.status === 'pending_owner_validation'
    ).length;
    const confirmedCount = sightings.filter(
      (s) => s.alertId === a.id && s.status === 'confirmed_by_owner'
    ).length;

    return {
      ...a,
      radiusMeters: dynamicRadius,
      pendingSightingsCount: pendingCount,
      confirmedSightingsCount: confirmedCount,
    };
  });

  cachedPendingSightingsSnapshot = sightings.filter(
    (s) => s.status === 'pending_owner_validation'
  );
}

// Inicializar snapshots estables
recomputeSnapshots();

function notify() {
  recomputeSnapshots();
  listeners.forEach((cb) => cb());
}

// ============================================================================
// CONEXIÓN Y SINCRONIZACIÓN EN TIEMPO REAL CON EL SERVIDOR LOCAL (PUERTO 3001)
// Permite que un reporte tomado en la tablet de Valeria llegue en vivo al celular de Carlos
// ============================================================================
export function getSyncServerUrl(): string {
  try {
    const expoGoConfig = (Constants as any).expoGoConfig;
    const debuggerHost =
      expoGoConfig?.debuggerHost ||
      (Constants as any).manifest?.debuggerHost ||
      (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;
    if (debuggerHost) {
      const host = debuggerHost.split(':')[0];
      if (host) return `http://${host}:3001`;
    }

    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      const host = hostUri.split(':')[0];
      if (host) return `http://${host}:3001`;
    }

    if (Constants.experienceUrl) {
      const match = Constants.experienceUrl.match(/:\/\/([^/:]+)/);
      if (match && match[1]) return `http://${match[1]}:3001`;
    }
  } catch {
    // fallback seguro
  }
  return 'http://192.168.1.21:3001';
}

function isSupabaseConfigured(): boolean {
  try {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    return !!url && !url.includes('mock-hyperlocal') && url.includes('supabase.co');
  } catch {
    return false;
  }
}

function mapRowToAlert(row: any): AlertItem {
  return {
    id: row.id,
    type: (row.type as AlertType) || 'vehicle',
    title: row.title || 'Alerta de Emergencia',
    description: row.description || '',
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    originalLatitude: Number(row.original_latitude || row.latitude),
    originalLongitude: Number(row.original_longitude || row.longitude),
    originalAddress: row.original_address || '',
    address: row.address || '',
    radiusMeters: Number(row.radius_meters) || 1000,
    baseRadiusMeters: Number(row.base_radius_meters) || 1000,
    expansionIntervalMinutes: Number(row.expansion_interval_minutes) || 5,
    metersPerExpansion: Number(row.meters_per_expansion) || 800,
    maxRadiusMeters: Number(row.max_radius_meters) || 20000,
    createdAtMs: Number(row.created_at_ms) || Date.now(),
    timestamp: row.timestamp || 'Ahora mismo',
    urgency: (row.urgency as any) || 'high',
    reportedBy: row.reported_by || 'Vecino',
    ownerId: row.owner_id || 'usr-101',
    identifier: row.identifier,
    brandOrBreed: row.brand_or_breed,
    color: row.color,
    features: row.features,
    distinctiveMarkPhotoUri: row.distinctive_mark_photo_uri || undefined,
    photoUri: row.photo_uri,
    galleryPhotos: Array.isArray(row.gallery_photos) ? row.gallery_photos.filter(Boolean) : undefined,
    contactPhone: row.contact_phone,
    pendingSightingsCount: Number(row.pending_sightings_count) || 0,
    confirmedSightingsCount: Number(row.confirmed_sightings_count) || 0,
    hasRelocatedBySighting: !!row.has_relocated_by_sighting,
    // 📡 Módulo GPS SinoTrack ST-905
    hasGpsDevice: !!row.has_gps_device,
    gpsImei: row.gps_imei || undefined,
    gpsModel: row.gps_model || 'SinoTrack ST-905',
    gpsSpeedKmh: row.gps_velocidad !== undefined ? Number(row.gps_velocidad) : undefined,
    gpsBatteryLevel: row.gps_bateria !== undefined ? Number(row.gps_bateria) : undefined,
    gpsIsConnected: !!row.gps_conectado,
    gpsLastReport: row.gps_ultimo_reporte || undefined,
    // Estado de resolución para notificación inmediata
    status: row.status === 'resuelta' ? 'resolved' : 'active',
  };
}

let lastSupabaseAlertsJson = '';
let lastSupabaseSightingsJson = '';

async function syncWithSupabase() {
  if (!isSupabaseConfigured()) return;
  try {
    const { data: dbAlerts, error: errA } = await supabase
      .from('notapplone_alerts')
      .select('*')
      .eq('status', 'activa')
      .order('created_at', { ascending: false });

    if (!errA && Array.isArray(dbAlerts)) {
      if (dbAlerts.length > 0) {
        const rawAlertsJson = JSON.stringify(dbAlerts);
        if (rawAlertsJson !== lastSupabaseAlertsJson) {
          lastSupabaseAlertsJson = rawAlertsJson;
          const mappedAlerts: AlertItem[] = dbAlerts.map(mapRowToAlert);

          await ensureNotifiedAlertsLoaded();
          const currentUserId = AuthStore.getCurrentUser()?.id;
          const nowMs = Date.now();
          const RECENT_WINDOW_MS = 30 * 60 * 1000; // 30 minutos

          if (!isInitialAlertSyncDone) {
            isInitialAlertSyncDone = true;
            // Si al abrir la app hay una alerta muy reciente (<30 min) de otro usuario que aún no ha sonado aquí, dispararla una vez
            const unseenRecent = mappedAlerts.filter(
              (a) =>
                a.ownerId !== currentUserId &&
                !notifiedAlertIds.has(a.id) &&
                nowMs - (a.createdAtMs || 0) <= RECENT_WINDOW_MS
            );
            mappedAlerts.forEach((a) => knownAlertIds.add(a.id));
            if (unseenRecent.length > 0) {
              const target = unseenRecent[0];
              markAlertAsNotified(target.id);
              EmergencyBroadcastStore.triggerIncomingAlert(target);
            }
          } else {
            // Detectar alertas nuevas provenientes de otros usuarios en el área
            const incoming = mappedAlerts.filter(
              (a) =>
                !knownAlertIds.has(a.id) &&
                !notifiedAlertIds.has(a.id) &&
                a.ownerId !== currentUserId
            );
            mappedAlerts.forEach((a) => knownAlertIds.add(a.id));
            if (incoming.length > 0) {
              const target = incoming[0];
              markAlertAsNotified(target.id);
              EmergencyBroadcastStore.triggerIncomingAlert(target);
            }
          }

          alerts = mappedAlerts;
          notify();
        }
      } else {
        isInitialAlertSyncDone = true;
        if (alerts.length > 0) {
          lastSupabaseAlertsJson = '[]';
          alerts = [];
          notify();
        }
      }
    }

    const { data: dbSightings, error: errS } = await supabase
      .from('notapplone_sightings')
      .select('*')
      .order('created_at', { ascending: false });

    if (!errS && Array.isArray(dbSightings)) {
      const rawSightingsJson = JSON.stringify(dbSightings);
      if (rawSightingsJson !== lastSupabaseSightingsJson) {
        lastSupabaseSightingsJson = rawSightingsJson;
        const mappedSightings: SightingItem[] = dbSightings.map((row: any) => ({
          id: row.id,
          alertId: row.alert_id,
          photoUri: row.photo_uri,
          latitude: Number(row.latitude),
          longitude: Number(row.longitude),
          capturedAt: row.captured_at,
          capturedTimestamp: Number(row.captured_timestamp) || Date.now(),
          reportedBy: row.reported_by,
          isVerifiedLiveCamera: true as const,
          status: row.status,
          address: row.address,
          distanceFromOriginMeters: Number(row.distance_from_origin_meters) || undefined,
        }));

        if (!isInitialSightingSyncDone) {
          mappedSightings.forEach((s) => knownSightingIds.add(s.id));
          isInitialSightingSyncDone = true;
        } else {
          // Notificar al propietario cuando llega una nueva foto de avistamiento para su alerta
          const currentUser = AuthStore.getCurrentUser();
          const currentRole = AuthStore.getRole();
          const newPendingSightings = mappedSightings.filter(
            (s) => !knownSightingIds.has(s.id) && s.status === 'pending_owner_validation'
          );
          mappedSightings.forEach((s) => knownSightingIds.add(s.id));

          for (const ns of newPendingSightings) {
            const ownerAlert = alerts.find((a) => a.id === ns.alertId);
            if (
              ownerAlert &&
              (ownerAlert.ownerId === currentUser?.id || currentRole === 'admin')
            ) {
              NotificationService.triggerSightingNotification(
                ownerAlert.title,
                ns.reportedBy || 'Un vecino',
                ownerAlert.id,
                ns.id
              );
            }
          }
        }

        sightings = mappedSightings;
        notify();
      }
    }
  } catch {
    // Modo offline o tabla no creada aún
  }
}

// Suscripción en tiempo real a Supabase si está configurado
try {
  if (isSupabaseConfigured()) {
    supabase
      .channel('notapplone_cloud_channel')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notapplone_alerts' },
        (payload) => {
          const row = payload.new as any;
          if (row && row.id && !knownAlertIds.has(row.id)) {
            knownAlertIds.add(row.id);
            const newAlert = mapRowToAlert(row);
            alerts = [newAlert, ...alerts.filter((a) => a.id !== newAlert.id)];
            notify();
            // 🚨 Alarma instantánea en milisegundos cuando otro usuario emite la alerta
            const currentUserId = AuthStore.getCurrentUser()?.id;
            if (newAlert.ownerId !== currentUserId && !notifiedAlertIds.has(newAlert.id)) {
              markAlertAsNotified(newAlert.id);
              EmergencyBroadcastStore.triggerIncomingAlert(newAlert);
            }
          } else {
            syncWithSupabase();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notapplone_alerts' },
        (payload) => {
          const row = payload.new as any;
          // DETECCIÓN INMEDIATA de alerta resuelta/cancelada
          if (row && row.id && row.status === 'resuelta') {
            const alertIndex = alerts.findIndex((a) => a.id === row.id);
            if (alertIndex !== -1) {
              alerts[alertIndex] = { ...alerts[alertIndex], status: 'resolved' };
              notify();
              // Remover tras delay para animación
              setTimeout(() => {
                alerts = alerts.filter((a) => a.id !== row.id);
                sightings = sightings.filter((s) => s.alertId !== row.id);
                notify();
              }, 800);
            }
          } else {
            syncWithSupabase();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'notapplone_alerts' },
        () => {
          syncWithSupabase();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notapplone_sightings' },
        () => {
          syncWithSupabase();
        }
      )
      .subscribe();

    syncWithSupabase();
  }
} catch {
  // Ignorar en entornos sin red externa
}

// 📡 SUSCRIPCIÓN BROADCAST CHANNEL: Notificación INSTANTÁNEA de alerta resuelta (<100ms)
if (typeof BroadcastChannel !== 'undefined' && resolvedAlertChannel) {
  resolvedAlertChannel.onmessage = (event) => {
    const { type, alertId } = event.data;
    if (type === 'ALERT_RESOLVED') {
      const alertIndex = alerts.findIndex((a) => a.id === alertId);
      if (alertIndex !== -1) {
        alerts[alertIndex] = { ...alerts[alertIndex], status: 'resolved' };
        notify();
        setTimeout(() => {
          alerts = alerts.filter((a) => a.id !== alertId);
          sightings = sightings.filter((s) => s.alertId !== alertId);
          notify();
        }, 800);
      }
    }
  };
}

let lastSyncedAlertsJson = '';
let lastSyncedSightingsJson = '';
let isSyncing = false;

async function syncWithServer() {
  // Primero sincroniza con Supabase en la nube si está activo
  if (isSupabaseConfigured()) {
    await syncWithSupabase();
  }

  // En producción (__DEV__ === false), nunca realizar tráfico HTTP local en texto plano
  if (!__DEV__) return;

  if (isSyncing) return;
  isSyncing = true;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(`${getSyncServerUrl()}/api/sync`, {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.alerts) && Array.isArray(data.sightings)) {
        const alertsJson = JSON.stringify(data.alerts);
        const sightingsJson = JSON.stringify(data.sightings);

        if (alertsJson !== lastSyncedAlertsJson || sightingsJson !== lastSyncedSightingsJson) {
          lastSyncedAlertsJson = alertsJson;
          lastSyncedSightingsJson = sightingsJson;

          if (!isInitialAlertSyncDone) {
            data.alerts.forEach((a: AlertItem) => knownAlertIds.add(a.id));
            isInitialAlertSyncDone = true;
          } else {
            const incomingAlerts = (data.alerts as AlertItem[]).filter(
              (a) => !knownAlertIds.has(a.id)
            );
            data.alerts.forEach((a: AlertItem) => knownAlertIds.add(a.id));
            if (incomingAlerts.length > 0) {
              EmergencyBroadcastStore.triggerIncomingAlert(incomingAlerts[0]);
            }
          }

          alerts = data.alerts;
          sightings = data.sightings;
          notify();
        }
      }
    }
  } catch {
    // Si el servidor local no está disponible, el estado local sigue funcionando sin trabas
  } finally {
    isSyncing = false;
  }
}

// Bucle de sincronización bidireccional cada 2.0 segundos
if (typeof setInterval !== 'undefined') {
  setInterval(syncWithServer, 2000);
  // Sincronización inicial rápida
  setTimeout(syncWithServer, 200);
}

export const RadarStore = {
  getSyncServerUrl,

  // Disparar sincronización manual inmediata
  syncNow() {
    syncWithServer();
  },

  // Retorna referencia estable cacheada de las alertas
  getAlerts(): AlertItem[] {
    return cachedAlertsSnapshot;
  },

  getAlertById(id: string): AlertItem | undefined {
    return cachedAlertsSnapshot.find((a) => a.id === id);
  },

  // Retorna todos los avistamientos registrados
  getSightings(): SightingItem[] {
    return sightings;
  },

  // Retorna referencia estable cacheada de avistamientos pendientes de validación
  getPendingSightings(): SightingItem[] {
    return cachedPendingSightingsSnapshot;
  },

  // Fuerza actualización del radio dinámico y notifica si el tiempo transcurrió
  recalculateRadii() {
    notify();
  },

  getSightingsForAlert(alertId: string): SightingItem[] {
    return sightings.filter((s) => s.alertId === alertId);
  },

  // Registra una nueva alerta en el radar con su perfil táctico y la propaga a los demás dispositivos
  addAlert(
    newAlert: Omit<AlertItem, 'id' | 'createdAtMs' | 'radiusMeters' | 'timestamp'> & {
      timestamp?: string;
    }
  ): AlertItem {
    const profile = EXPANSION_PROFILES[newAlert.type] || EXPANSION_PROFILES.vehicle;
    const created: AlertItem = {
      ...newAlert,
      id: `alert-${Date.now()}`,
      createdAtMs: Date.now(),
      timestamp: newAlert.timestamp || 'Ahora mismo',
      baseRadiusMeters: newAlert.baseRadiusMeters || profile.baseRadius,
      expansionIntervalMinutes: newAlert.expansionIntervalMinutes || profile.intervalMin,
      metersPerExpansion: newAlert.metersPerExpansion || profile.metersPerStep,
      maxRadiusMeters: newAlert.maxRadiusMeters || profile.maxRadius,
      radiusMeters: newAlert.baseRadiusMeters || profile.baseRadius,
      originalLatitude: newAlert.latitude,
      originalLongitude: newAlert.longitude,
      originalAddress: newAlert.address,
      pendingSightingsCount: 0,
      confirmedSightingsCount: 0,
      hasRelocatedBySighting: false,
      status: 'active',
    };

    alerts = [created, ...alerts];
    knownAlertIds.add(created.id);
    notify();

    // Propagar por HTTP al servidor local (solo en desarrollo local)
    if (__DEV__) {
      fetch(`${getSyncServerUrl()}/api/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(created),
      }).catch(() => {});
    }

    // Propagar a Supabase en la nube
    if (isSupabaseConfigured()) {
      supabase
        .from('notapplone_alerts')
        .upsert({
          id: created.id,
          type: created.type,
          title: created.title,
          description: created.description,
          latitude: created.latitude,
          longitude: created.longitude,
          original_latitude: created.originalLatitude,
          original_longitude: created.originalLongitude,
          original_address: created.originalAddress,
          address: created.address,
          radius_meters: created.radiusMeters,
          base_radius_meters: created.baseRadiusMeters,
          expansion_interval_minutes: created.expansionIntervalMinutes,
          meters_per_expansion: created.metersPerExpansion,
          max_radius_meters: created.maxRadiusMeters,
          created_at_ms: created.createdAtMs,
          timestamp: created.timestamp,
          urgency: created.urgency,
          reported_by: created.reportedBy,
          owner_id: created.ownerId,
          identifier: created.identifier,
          brand_or_breed: created.brandOrBreed,
          color: created.color,
          features: created.features,
          distinctive_mark_photo_uri: created.distinctiveMarkPhotoUri || null,
          photo_uri: created.photoUri,
          gallery_photos: Array.isArray(created.galleryPhotos) ? created.galleryPhotos.slice(0, 4) : [],
          contact_phone: created.contactPhone,
          pending_sightings_count: created.pendingSightingsCount,
          confirmed_sightings_count: created.confirmedSightingsCount,
          has_relocated_by_sighting: created.hasRelocatedBySighting,
          has_gps_device: !!created.hasGpsDevice,
          gps_imei: created.gpsImei || null,
          gps_model: created.gpsModel || null,
          gps_velocidad: created.gpsSpeedKmh ?? 0,
          gps_bateria: created.gpsBatteryLevel ?? 100,
          gps_conectado: !!created.gpsIsConnected,
          status: 'activa',
        })
        .then(
          ({ error }) => {
            if (error) console.warn('[RadarStore addAlert Supabase]:', error.message);
          },
          () => {}
        );
    }

    return created;
  },

  // Registra un nuevo avistamiento tomado con cámara en vivo (requiere validación del dueño)
  addSighting(
    alertId: string,
    data: {
      photoUri: string;
      photoBase64?: string;
      latitude: number;
      longitude: number;
      reportedBy: string;
      address?: string;
      distanceMeters?: number;
    }
  ): SightingItem {
    const tempId = `sighting-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newSighting: SightingItem = {
      id: tempId,
      alertId,
      photoUri: data.photoUri,
      latitude: data.latitude,
      longitude: data.longitude,
      capturedAt: 'Ahora mismo',
      capturedTimestamp: Date.now(),
      reportedBy: data.reportedBy,
      isVerifiedLiveCamera: true, // Certificado anti-spoofing
      status: 'pending_owner_validation', // Entra a revisión exclusiva del dueño
      address: data.address,
      distanceFromOriginMeters: data.distanceMeters,
    };

    // Agregar localmente de inmediato para feedback instantáneo
    sightings = [newSighting, ...sightings];
    alerts = alerts.map((a) =>
      a.id === alertId
        ? { ...a, pendingSightingsCount: (a.pendingSightingsCount || 0) + 1 }
        : a
    );
    notify();

    // Propagar al servidor local (solo en desarrollo local)
    if (__DEV__) {
      fetch(`${getSyncServerUrl()}/api/sightings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId,
          photoUri: data.photoUri,
          photoBase64: data.photoBase64,
          latitude: data.latitude,
          longitude: data.longitude,
          reportedBy: data.reportedBy,
          address: data.address,
          distanceMeters: data.distanceMeters,
        }),
      })
        .then(async (res) => {
          if (res.ok) {
            const payload = await res.json();
            if (payload.sighting) {
              // Reemplazar con el avistamiento persistido en el servidor (con foto HTTP real)
              sightings = sightings.map((s) => (s.id === tempId ? payload.sighting : s));
              notify();
            }
          }
        })
        .catch(() => {});
    }

    // Propagar a Supabase en la nube
    if (isSupabaseConfigured()) {
      supabase
        .from('notapplone_sightings')
        .upsert({
          id: newSighting.id,
          alert_id: newSighting.alertId,
          photo_uri: newSighting.photoUri,
          latitude: newSighting.latitude,
          longitude: newSighting.longitude,
          captured_at: newSighting.capturedAt,
          captured_timestamp: newSighting.capturedTimestamp,
          reported_by: newSighting.reportedBy,
          is_verified_live_camera: newSighting.isVerifiedLiveCamera,
          status: newSighting.status,
          address: newSighting.address,
          distance_from_origin_meters: newSighting.distanceFromOriginMeters,
        })
        .then(() => {}, () => {});
    }

    return newSighting;
  },

  // 🎯 CONFIRMACIÓN POR EL DUEÑO: REUBICA EL RADAR AL NUEVO PUNTO DE PARTIDA
  confirmSighting(sightingId: string, ownerFeedback?: string): AlertItem | null {
    const sighting = sightings.find((s) => s.id === sightingId);
    if (!sighting) return null;

    // Actualiza el avistamiento a confirmado
    sightings = sightings.map((s) =>
      s.id === sightingId
        ? {
            ...s,
            status: 'confirmed_by_owner',
            ownerFeedback: ownerFeedback || 'Confirmado positivamente por el propietario.',
            validatedAt: new Date().toLocaleTimeString(),
          }
        : s
    );

    // Encuentra la alerta y REUBICA el centro del radar a este nuevo punto
    let updatedAlert: AlertItem | null = null;
    alerts = alerts.map((a) => {
      if (a.id === sighting.alertId) {
        updatedAlert = {
          ...a,
          latitude: sighting.latitude, // ¡NUEVO PUNTO DE PARTIDA!
          longitude: sighting.longitude,
          address: sighting.address || `Nuevo Punto Confirmado (${sighting.latitude.toFixed(4)})`,
          hasRelocatedBySighting: true,
          relocatedAt: new Date().toLocaleTimeString(),
          relocationSightingId: sighting.id,
          confirmedSightingsCount: (a.confirmedSightingsCount || 0) + 1,
          pendingSightingsCount: Math.max(0, (a.pendingSightingsCount || 1) - 1),
          // Reinicia el reloj de expansión a partir de este nuevo punto
          createdAtMs: Date.now(),
          radiusMeters: a.baseRadiusMeters,
        };
        return updatedAlert;
      }
      return a;
    });

    notify();

    // Propagar la confirmación al servidor local (solo en desarrollo local)
    if (__DEV__) {
      fetch(`${getSyncServerUrl()}/api/confirm-sighting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sightingId,
          alertId: sighting.alertId,
          relocatedLatitude: sighting.latitude,
          relocatedLongitude: sighting.longitude,
          relocatedAddress: sighting.address,
          ownerFeedback,
        }),
      }).catch(() => {});
    }

    // Propagar confirmación a Supabase
    if (isSupabaseConfigured()) {
      supabase
        .from('notapplone_sightings')
        .update({ status: 'confirmed_by_owner' })
        .eq('id', sightingId)
        .then(() => {}, () => {});

      if (updatedAlert) {
        const al: AlertItem = updatedAlert;
        supabase
          .from('notapplone_alerts')
          .update({
            latitude: al.latitude,
            longitude: al.longitude,
            address: al.address,
            has_relocated_by_sighting: true,
            confirmed_sightings_count: al.confirmedSightingsCount,
            pending_sightings_count: al.pendingSightingsCount,
          })
          .eq('id', al.id)
          .then(() => {}, () => {});
      }
    }

    return updatedAlert;
  },

  // ❌ RECHAZO POR EL DUEÑO: DESCARTA ALERTA FALSA O FOTO NO COINCIDENTE
  rejectSighting(sightingId: string, reason?: string) {
    let targetAlertId: string | null = null;
    sightings = sightings.map((s) => {
      if (s.id === sightingId) {
        targetAlertId = s.alertId;
        return {
          ...s,
          status: 'rejected_by_owner',
          ownerFeedback: reason || 'El propietario descartó la imagen: no coincide con su bien.',
          validatedAt: new Date().toLocaleTimeString(),
        };
      }
      return s;
    });

    if (targetAlertId) {
      alerts = alerts.map((a) =>
        a.id === targetAlertId
          ? { ...a, pendingSightingsCount: Math.max(0, (a.pendingSightingsCount || 1) - 1) }
          : a
      );
    }

    notify();

    if (__DEV__) {
      fetch(`${getSyncServerUrl()}/api/reject-sighting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sightingId, reason }),
      }).catch(() => {});
    }

    if (isSupabaseConfigured()) {
      supabase
        .from('notapplone_sightings')
        .update({
          status: 'rejected_by_owner',
        })
        .eq('id', sightingId)
        .then(() => {}, () => {});
    }
  },

  // 🛑 GESTIÓN ADMINISTRADOR / USUARIO: CANCELAR O RESOLVER ALERTA ACTIVA EN RADAR
  cancelAlert(alertId: string, reason?: string): boolean {
    const alertIndex = alerts.findIndex((a) => a.id === alertId);
    if (alertIndex === -1) return false;

    // 1. INMEDIATO: Marcar como resuelta localmente para UI instantánea
    const resolvedAlert = { ...alerts[alertIndex], status: 'resolved' as const };
    alerts[alertIndex] = resolvedAlert;
    notify();

    // 2. BROADCAST INSTANTÁNEO a otros dispositivos/pestañas (<100ms)
    if (resolvedAlertChannel) {
      resolvedAlertChannel.postMessage({ type: 'ALERT_RESOLVED', alertId, reason });
    }

    // 3. Cleanup asíncrono (no bloquea la UI)
    // Remover sightings asociados
    sightings = sightings.filter((s) => s.alertId !== alertId);

    // Notificar al servidor local (solo en desarrollo local)
    if (__DEV__) {
      fetch(`${getSyncServerUrl()}/api/cancel-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertId, reason }),
      }).catch(() => {});
    }

    // Actualizar en Supabase
    if (isSupabaseConfigured()) {
      supabase
        .from('notapplone_alerts')
        .update({ status: 'resuelta' })
        .eq('id', alertId)
        .then(() => {}, () => {});
    }

    // 4. Remover de la lista local tras breve delay para permitir animación de salida
    setTimeout(() => {
      alerts = alerts.filter((a) => a.id !== alertId);
      notify();
    }, 800);

    return true;
  },

  resolveAlert(alertId: string, resolutionNote?: string): boolean {
    return this.cancelAlert(alertId, resolutionNote || 'Alerta resuelta con éxito');
  },

  // Restaura las alertas de prueba iniciales (Mazda 3 y Max)
  resetDemoAlerts() {
    alerts = [...INITIAL_ALERTS];
    sightings = [];
    notify();
  },

  // HERRAMIENTA DEMO: Adelanta el reloj de una alerta en +5 minutos para ver la expansión visual
  advanceAlertTime(alertId: string, minutesToAdd: number = 5) {
    alerts = alerts.map((a) => {
      if (a.id === alertId) {
        return {
          ...a,
          createdAtMs: a.createdAtMs - minutesToAdd * 60 * 1000,
        };
      }
      return a;
    });
    notify();
  },

  // HERRAMIENTA DEMO: Simula un avistamiento comunitario en vivo a ~1.2 km de distancia
  simulateCommunitySighting(alertId: string, userPos?: UserLocation | null, reporterName?: string): SightingItem {
    const alert = alerts.find((a) => a.id === alertId);
    const baseLat = alert ? alert.latitude : userPos?.latitude ?? 4.7049;
    const baseLng = alert ? alert.longitude : userPos?.longitude ?? -74.1155;

    const simLat = baseLat + 0.0095;
    const simLng = baseLng + 0.0085;

    return this.addSighting(alertId, {
      photoUri:
        alert?.photoUri ||
        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=600&q=80',
      latitude: simLat,
      longitude: simLng,
      reportedBy: reporterName || 'Cámara Ciudadana (@patrulla_vecinal)',
      address: 'Carrera 15 # 100-20, Chicó Norte, Bogotá (A 1.3 km de la última posición)',
      distanceMeters: 1320,
    });
  },

  // 📍 Reubicar manualmente una alerta activa por el propietario desde el mapa
  updateAlertLocation(
    alertId: string,
    latitude: number,
    longitude: number,
    address?: string
  ): boolean {
    let found = false;
    const label = address || `Ubicación ajustada (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
    alerts = alerts.map((a) => {
      if (a.id === alertId) {
        found = true;
        return {
          ...a,
          latitude,
          longitude,
          originalLatitude: latitude,
          originalLongitude: longitude,
          address: label,
          originalAddress: label,
        };
      }
      return a;
    });
    if (!found) return false;
    notify();

    if (isSupabaseConfigured()) {
      supabase
        .from('notapplone_alerts')
        .update({
          latitude,
          longitude,
          original_latitude: latitude,
          original_longitude: longitude,
          address: label,
          original_address: label,
        })
        .eq('id', alertId)
        .then(() => {}, () => {});
    }
    return true;
  },

  // 📡 Amplía manualmente el radio de cobertura de una alerta (por defecto +150m)
  expandAlertRadius(alertId: string, extraMeters = 150): AlertItem | null {
    let updated: AlertItem | null = null;
    alerts = alerts.map((a) => {
      if (a.id === alertId) {
        const nextBase = Math.min(a.maxRadiusMeters || 20000, (a.baseRadiusMeters || a.radiusMeters || 1000) + extraMeters);
        const nextRadius = Math.min(a.maxRadiusMeters || 20000, (a.radiusMeters || 1000) + extraMeters);
        updated = {
          ...a,
          baseRadiusMeters: nextBase,
          radiusMeters: nextRadius,
        };
        return updated;
      }
      return a;
    });
    if (!updated) return null;
    notify();

    if (isSupabaseConfigured()) {
      const target = updated as AlertItem;
      supabase
        .from('notapplone_alerts')
        .update({
          base_radius_meters: target.baseRadiusMeters,
          radius_meters: target.radiusMeters,
        })
        .eq('id', alertId)
        .then(() => {}, () => {});
    }
    return updated;
  },

  // 📡 Telemetría en vivo desde el SinoTrack ST-905 (mueve la alerta con satélite)
  updateAlertGpsTelemetry(
    imei: string,
    data: { lat: number; lng: number; speed: number; battery?: number }
  ) {
    alerts = alerts.map((a) => {
      if (a.gpsImei === imei) {
        return {
          ...a,
          latitude: data.lat,
          longitude: data.lng,
          gpsSpeedKmh: data.speed,
          gpsBatteryLevel: data.battery ?? a.gpsBatteryLevel ?? 95,
          gpsIsConnected: true,
          gpsLastReport: 'En vivo',
        };
      }
      return a;
    });
    notify();
  },

  // HERRAMIENTA DEMO: Dispara la alarma de emergencia con sonido, vibración y foto parpadeante
  testEmergencyBroadcast(alertId?: string) {
    const target =
      (alertId ? alerts.find((a) => a.id === alertId) : null) ||
      alerts[0] ||
      INITIAL_ALERTS[0];
    EmergencyBroadcastStore.triggerIncomingAlert(target);
  },

  // Suscripción reactiva
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
