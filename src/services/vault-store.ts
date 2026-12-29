import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from '@/lib/supabase';
import { RegisteredAsset, VerificationStatus } from '@/types/vault';

const VAULT_STORAGE_KEY = '@notapplone_vault_assets_v1';

// Bóveda limpia en producción: sin objetos de prueba pre-cargados
const INITIAL_ASSETS: RegisteredAsset[] = [];

type Listener = () => void;
let assets: RegisteredAsset[] = [...INITIAL_ASSETS];
const listeners: Set<Listener> = new Set();
let isRealtimeSubscribed = false;

const DEMO_OWNER_IDS = new Set([
  'usr-101',
  'usr-102',
  'usr-103',
  'usr-104',
  'usr-105',
  'usr-106',
  'usr-107',
]);

function persistVaultLocally() {
  try {
    const customAssets = assets.filter(
      (a) => !INITIAL_ASSETS.some((init) => init.id === a.id) || a.status === 'recovered' || a.hasGpsDevice
    );
    AsyncStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(customAssets)).catch(() => {});
  } catch {
    // Ignorar errores de escritura local
  }
}

async function convertPhotoToBase64(uri: string): Promise<string> {
  if (!uri || uri.startsWith('data:') || uri.startsWith('http')) {
    return uri;
  }
  try {
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const mimeType = uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    return `data:${mimeType};base64,${base64}`;
  } catch {
    return uri;
  }
}

function notifyVault() {
  persistVaultLocally();
  listeners.forEach((cb) => cb());
}

function syncAssetToSupabase(asset: RegisteredAsset) {
  try {
    supabase
      .from('notapplone_vault_assets')
      .upsert(
        {
          id: asset.id,
          owner_id: asset.ownerId,
          owner_name: asset.ownerName,
          owner_email: asset.ownerEmail,
          type: asset.type,
          identifier: asset.identifier,
          color: asset.color,
          brand_or_breed: asset.brandOrBreed,
          features: asset.features,
          distinctive_mark_photo_uri: asset.distinctiveMarkPhotoUri || null,
          photo_uri: asset.photoUri,
          gallery_photos: Array.isArray(asset.galleryPhotos) ? asset.galleryPhotos.slice(0, 4) : [],
          document_uri: asset.documentUri || null,
          serial_number: asset.serialNumber || null,
          national_id_number: asset.nationalIdNumber || null,
          person_consent_basis: asset.personConsentBasis || null,
          person_consent_accepted_at: asset.personConsentAcceptedAt || null,
          status: asset.status,
          created_at: asset.createdAt,
          has_gps_device: !!asset.hasGpsDevice,
          gps_imei: asset.gpsImei || null,
          gps_model: asset.gpsModel || null,
          gps_lat: asset.gpsLastLat ?? null,
          gps_lng: asset.gpsLastLng ?? null,
          gps_velocidad: asset.gpsSpeedKmh ?? 0,
          gps_bateria: asset.gpsBatteryLevel ?? 100,
          gps_conectado: !!asset.gpsIsConnected,
          is_live_captured: !!asset.isLiveCaptured,
          captured_at_iso: asset.capturedAtIso || null,
          forensic_hash_sha256: asset.forensicHashSha256 || null,
          document_scanned_code: asset.documentScannedCode || null,
          document_verification_status: asset.documentVerificationStatus || 'none',
          recovered_at_iso: asset.recoveredAtIso || null,
          recovery_photo_uri: asset.recoveryPhotoUri || null,
          recovery_forensic_hash: asset.recoveryForensicHash || null,
          recovery_notes: asset.recoveryNotes || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .then(({ error }) => {
        if (error) {
          console.warn('[VaultStore Supabase upsert]:', error.message);
        }
      });
  } catch (e) {
    console.warn('[VaultStore sync catch]:', e);
  }
}

function mapDbRowToAsset(row: Record<string, any>): RegisteredAsset {
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.owner_name || 'Ciudadano Verificado',
    ownerEmail: row.owner_email || '',
    type: row.type,
    identifier: row.identifier,
    color: row.color || '',
    brandOrBreed: row.brand_or_breed || '',
    features: row.features || '',
    distinctiveMarkPhotoUri: row.distinctive_mark_photo_uri || undefined,
    photoUri: row.photo_uri || '',
    galleryPhotos: Array.isArray(row.gallery_photos) ? row.gallery_photos.filter(Boolean) : undefined,
    documentUri: row.document_uri || undefined,
    serialNumber: row.serial_number || undefined,
    nationalIdNumber: row.national_id_number || undefined,
    personConsentBasis: row.person_consent_basis || undefined,
    personConsentAcceptedAt: row.person_consent_accepted_at || undefined,
    status: (row.status as VerificationStatus) || 'verified',
    createdAt: row.created_at || 'Registrado',
    hasGpsDevice: !!row.has_gps_device,
    gpsImei: row.gps_imei || undefined,
    gpsModel: row.gps_model || undefined,
    gpsLastLat: row.gps_lat != null ? Number(row.gps_lat) : undefined,
    gpsLastLng: row.gps_lng != null ? Number(row.gps_lng) : undefined,
    gpsSpeedKmh: row.gps_velocidad != null ? Number(row.gps_velocidad) : 0,
    gpsBatteryLevel: row.gps_bateria != null ? Number(row.gps_bateria) : 100,
    gpsIsConnected: !!row.gps_conectado,
    gpsLastReport: row.gps_ultimo_reporte
      ? new Date(row.gps_ultimo_reporte).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : row.gps_conectado
      ? 'En línea'
      : undefined,
    isLiveCaptured: !!row.is_live_captured,
    capturedAtIso: row.captured_at_iso || undefined,
    forensicHashSha256: row.forensic_hash_sha256 || undefined,
    documentScannedCode: row.document_scanned_code || undefined,
    documentVerificationStatus: row.document_verification_status || undefined,
    recoveredAtIso: row.recovered_at_iso || undefined,
    recoveryPhotoUri: row.recovery_photo_uri || undefined,
    recoveryForensicHash: row.recovery_forensic_hash || undefined,
    recoveryNotes: row.recovery_notes || undefined,
  };
}

export const VaultStore = {
  async init(ownerId?: string): Promise<void> {
    try {
      const savedRaw = await AsyncStorage.getItem(VAULT_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as RegisteredAsset[];
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const idx = assets.findIndex((a) => a.id === item.id);
            if (idx !== -1) {
              assets[idx] = { ...assets[idx], ...item };
            } else {
              assets = [item, ...assets];
            }
          }
          listeners.forEach((cb) => cb());
        }
      }

      if (ownerId) {
        await this.syncFromSupabase(ownerId);
      }

      if (!isRealtimeSubscribed) {
        isRealtimeSubscribed = true;
        supabase
          .channel('notapplone_vault_realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'notapplone_vault_assets' },
            (payload) => {
              const row = payload.new as Record<string, any> | undefined;
              if (!row?.id) return;
              const mapped = mapDbRowToAsset(row);
              const idx = assets.findIndex((a) => a.id === mapped.id);
              if (idx !== -1) {
                assets[idx] = { ...assets[idx], ...mapped };
              } else {
                assets = [mapped, ...assets];
              }
              notifyVault();
            }
          )
          .subscribe();
      }
    } catch (err) {
      console.warn('[VaultStore.init]:', err);
    }
  },

  async syncFromSupabase(ownerId: string): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('notapplone_vault_assets')
        .select('*')
        .eq('owner_id', ownerId)
        .order('updated_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapDbRowToAsset(row);
          const idx = assets.findIndex((a) => a.id === mapped.id);
          if (idx !== -1) {
            assets[idx] = { ...assets[idx], ...mapped };
          } else {
            assets = [mapped, ...assets];
          }
        }
        notifyVault();
      }
    } catch (err) {
      console.warn('[VaultStore.syncFromSupabase]:', err);
    }
  },

  getAssets(): RegisteredAsset[] {
    return assets;
  },

  getAssetsForUser(ownerId: string, role: 'citizen' | 'admin' = 'citizen'): RegisteredAsset[] {
    if (role === 'admin') {
      return assets;
    }
    if (DEMO_OWNER_IDS.has(ownerId)) {
      return assets.filter((a) => a.ownerId === ownerId || DEMO_OWNER_IDS.has(a.ownerId));
    }
    return assets.filter((a) => a.ownerId === ownerId);
  },

  getPendingAssets(): RegisteredAsset[] {
    return assets.filter((a) => a.status === 'pending');
  },

  getAssetsByCategory(category: RegisteredAsset['type']): RegisteredAsset[] {
    return assets.filter((a) => a.type === category);
  },

  getAssetsByOwner(ownerId: string): RegisteredAsset[] {
    return assets.filter((a) => a.ownerId === ownerId);
  },

  addAsset(
    newAsset: Omit<RegisteredAsset, 'id' | 'createdAt' | 'status'> & {
      status?: VerificationStatus;
    }
  ): RegisteredAsset {
    const isAutoVerified = newAsset.documentVerificationStatus === 'verified_match';
    const created: RegisteredAsset = {
      ...newAsset,
      id: `asset-${Date.now()}`,
      createdAt: 'Ahora mismo',
      status: newAsset.status || (isAutoVerified ? 'verified' : 'pending'),
    };
    assets = [created, ...assets];
    notifyVault();

    (async () => {
      const base64Photo = await convertPhotoToBase64(created.photoUri || '');
      const base64Doc = await convertPhotoToBase64(created.documentUri || '');
      const updated = { ...created };
      if (base64Photo && base64Photo !== created.photoUri) updated.photoUri = base64Photo;
      if (base64Doc && base64Doc !== created.documentUri) updated.documentUri = base64Doc;
      if (updated.photoUri !== created.photoUri || updated.documentUri !== created.documentUri) {
        assets = assets.map((a) => (a.id === created.id ? updated : a));
        notifyVault();
        syncAssetToSupabase(updated);
      } else {
        syncAssetToSupabase(created);
      }
    })();

    return created;
  },

  updateAssetStatus(id: string, status: VerificationStatus, notes?: string) {
    let updated: RegisteredAsset | undefined;
    assets = assets.map((a) => {
      if (a.id === id) {
        updated = { ...a, status, adminNotes: notes };
        return updated;
      }
      return a;
    });
    notifyVault();
    if (updated) syncAssetToSupabase(updated);
  },

  // 🗑️ Eliminar permanentemente un objeto de La Bóveda (local + Supabase)
  deleteAsset(id: string): boolean {
    const exists = assets.some((a) => a.id === id);
    if (!exists) return false;
    assets = assets.filter((a) => a.id !== id);
    notifyVault();
    try {
      supabase
        .from('notapplone_vault_assets')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.warn('[VaultStore delete Supabase]:', error.message);
        });
    } catch {}
    return true;
  },

  // 🎉 Marcar como recuperado por el propio dueño con fotografía en vivo
  markAsRecovered(
    id: string,
    evidence: {
      recoveryPhotoUri: string;
      recoveryForensicHash?: string;
      recoveryNotes?: string;
    }
  ): RegisteredAsset | undefined {
    const nowIso = new Date().toISOString();
    let updated: RegisteredAsset | undefined;
    assets = assets.map((a) => {
      if (a.id === id) {
        updated = {
          ...a,
          status: 'recovered',
          recoveredAtIso: nowIso,
          recoveryPhotoUri: evidence.recoveryPhotoUri,
          recoveryForensicHash: evidence.recoveryForensicHash,
          recoveryNotes: evidence.recoveryNotes || 'Recuperado y certificado por el titular con foto en vivo.',
        };
        return updated;
      }
      return a;
    });
    notifyVault();
    if (updated) syncAssetToSupabase(updated);
    return updated;
  },

  // 🔒 Verifica si un vehículo (placa), bicicleta (serial) o documento ya está registrado en otra cuenta
  async isAssetAlreadyRegistered(params: {
    type: RegisteredAsset['type'];
    identifier: string;
    serialNumber?: string;
    nationalIdNumber?: string;
    excludeAssetId?: string;
  }): Promise<boolean> {
    const norm = (val?: string) => (val || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const normId = norm(params.identifier);
    const normSerial = norm(params.serialNumber);
    const normDni = norm(params.nationalIdNumber);

    // 1. Verificación rápida en memoria local
    const existsLocally = assets.some((a) => {
      if (params.excludeAssetId && a.id === params.excludeAssetId) return false;
      if (['vehicle', 'truck'].includes(params.type) && ['vehicle', 'truck'].includes(a.type) && normId.length >= 4) {
        return norm(a.identifier) === normId;
      }
      if (params.type === 'bicycle' && a.type === 'bicycle' && normSerial.length >= 4) {
        return norm(a.serialNumber) === normSerial;
      }
      if (params.type === 'person' && a.type === 'person' && normDni.length >= 5) {
        return norm(a.nationalIdNumber) === normDni;
      }
      return false;
    });
    if (existsLocally) return true;

    // 2. Verificación global en Supabase a través de todas las cuentas
    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc('check_asset_already_registered', {
        p_type: params.type,
        p_identifier: params.identifier,
        p_serial_number: params.serialNumber || null,
        p_national_id: params.nationalIdNumber || null,
        p_exclude_asset_id: params.excludeAssetId || null,
      });

      if (!rpcError && typeof rpcResult === 'boolean') {
        return rpcResult;
      }
    } catch (err) {
      console.warn('[VaultStore.isAssetAlreadyRegistered]:', err);
    }

    return false;
  },

  // 🔒 Verifica si un IMEI GPS ya está registrado en otro objeto o cuenta (local + Supabase)
  async isGpsImeiRegistered(imei: string, excludeAssetId?: string): Promise<boolean> {
    const normalized = (imei || '').trim();
    if (!normalized) return false;

    // 1. Verificación inmediata en memoria local
    const existsLocally = assets.some(
      (a) => a.id !== excludeAssetId && (a.gpsImei || '').trim() === normalized
    );
    if (existsLocally) return true;

    // 2. Verificación global en Supabase (a través de todas las cuentas)
    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc('check_gps_imei_in_use', {
        p_imei: normalized,
        p_exclude_asset_id: excludeAssetId || null,
      });

      if (!rpcError && typeof rpcResult === 'boolean') {
        return rpcResult;
      }

      // Respaldo si aún no se ejecutó la función RPC en Supabase
      const { data: rows, error: queryError } = await supabase
        .from('notapplone_vault_assets')
        .select('id')
        .eq('gps_imei', normalized)
        .limit(2);

      if (!queryError && Array.isArray(rows)) {
        return rows.some((r: { id: string }) => r.id !== excludeAssetId);
      }
    } catch (err) {
      console.warn('[VaultStore.isGpsImeiRegistered]:', err);
    }

    return false;
  },

  // 📡 Vincular dispositivo GPS físico (ej. SinoTrack ST-904L / ST-905)
  linkGpsDevice(assetId: string, imei: string, model: string = 'SinoTrack 4G (ST-904L / ST-905)') {
    let updated: RegisteredAsset | undefined;
    assets = assets.map((a) => {
      if (a.id === assetId) {
        updated = {
          ...a,
          hasGpsDevice: true,
          gpsImei: imei.trim(),
          gpsModel: model,
          gpsIsConnected: true,
          gpsBatteryLevel: 100,
          gpsSpeedKmh: 0,
          gpsLastReport: 'En espera de señal en vivo',
        };
        return updated;
      }
      return a;
    });
    notifyVault();
    if (updated) syncAssetToSupabase(updated);
  },

  // 📡 Desvincular GPS físico
  unlinkGpsDevice(assetId: string) {
    let updated: RegisteredAsset | undefined;
    assets = assets.map((a) => {
      if (a.id === assetId) {
        updated = {
          ...a,
          hasGpsDevice: false,
          gpsImei: undefined,
          gpsIsConnected: false,
          gpsSpeedKmh: undefined,
          gpsBatteryLevel: undefined,
        };
        return updated;
      }
      return a;
    });
    notifyVault();
    if (updated) syncAssetToSupabase(updated);
  },

  // 📡 Actualizar telemetría satelital en tiempo real (llamado por el puente TCP o simulador)
  updateGpsTelemetry(
    imei: string,
    data: { lat: number; lng: number; speed: number; battery?: number }
  ) {
    assets = assets.map((a) =>
      a.gpsImei === imei
        ? {
            ...a,
            gpsLastLat: data.lat,
            gpsLastLng: data.lng,
            gpsSpeedKmh: data.speed,
            gpsBatteryLevel: data.battery ?? a.gpsBatteryLevel ?? 95,
            gpsIsConnected: true,
            gpsLastReport: 'Hace unos segundos',
          }
        : a
    );
    notifyVault();
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
