const net = require('net');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// ==============================================================================
// CONFIGURACIÓN DE SUPABASE (HARDENING DE SEGURIDAD)
// La SUPABASE_SERVICE_ROLE_KEY nunca debe tener un valor por defecto hardcodeado.
// Debe provenir estrictamente de variables de entorno seguras (.env o secret manager).
// ==============================================================================
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ijcxdqnnjasrkpcidvop.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ [FATAL DE SEGURIDAD] SUPABASE_SERVICE_ROLE_KEY no está definida en las variables de entorno.');
  console.error('   Por favor configura la clave en tu archivo .env o entorno de ejecución.');
  process.exit(1);
}

const PORT = parseInt(process.env.PORT || '5013', 10);
const HOST = process.env.HOST || '0.0.0.0';

// Configuración de límites y seguridad TCP
const MAX_TCP_BUFFER_LENGTH = 1024; // 1 KB máximo por paquete (previene desbordamiento de memoria)
const IMEI_REGEX = /^[0-9]{10,16}$/; // Validación estricta de formato numérico de IMEI

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Control de intervalo dinámico por IMEI: 60s en alerta activa, 600s en modo reposo
const ALERT_REPORT_INTERVAL_SEC = 60;
const IDLE_REPORT_INTERVAL_SEC = 600;
const lastIntervalByImei = new Map();

function formatH02TimeUtc() {
  const now = new Date();
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');
  return `${hh}${mm}${ss}`;
}

function syncDeviceUploadInterval(socket, gpsImei, hasActiveAlert) {
  const targetMode = hasActiveAlert ? 'alert' : 'idle';
  const targetSeconds = hasActiveAlert ? ALERT_REPORT_INTERVAL_SEC : IDLE_REPORT_INTERVAL_SEC;
  const prev = lastIntervalByImei.get(gpsImei);
  const nowMs = Date.now();

  // Reenviar si cambió de modo (normal <-> alerta) o cada 10 min en alerta por si el GPS se reinició
  const shouldSend =
    !prev ||
    prev.mode !== targetMode ||
    (hasActiveAlert && nowMs - prev.sentAt > 10 * 60 * 1000);

  if (!shouldSend || socket.destroyed) return;

  const cmd = `*HQ,${gpsImei},D1,${formatH02TimeUtc()},${targetSeconds},1#`;
  try {
    socket.write(cmd);
    lastIntervalByImei.set(gpsImei, { mode: targetMode, sentAt: nowMs });
    console.log(
      `[COMANDO H02 ENVIADO] IMEI: ${gpsImei} | Modo: ${targetMode.toUpperCase()} | Intervalo: ${targetSeconds}s | Trama: ${cmd}`
    );
  } catch (err) {
    console.warn(`[COMANDO H02 ERROR] IMEI ${gpsImei}:`, err.message);
  }
}

/**
 * Convierte el formato NMEA/H02 de SinoTrack (DDMM.MMMM) a Grados Decimales estándar
 * Ejemplo: 0438.9142, N -> 4 + (38.9142 / 60) = 4.648570
 *          07405.8412, W -> -(74 + (5.8412 / 60)) = -74.097353 (Bogotá, Colombia)
 */
function parseH02Coord(rawCoord, hemisphere) {
  if (!rawCoord || typeof rawCoord !== 'string' || rawCoord.length < 4) return null;
  const dotIndex = rawCoord.indexOf('.');
  if (dotIndex === -1) return null;

  const degreesStr = rawCoord.substring(0, dotIndex - 2);
  const minutesStr = rawCoord.substring(dotIndex - 2);

  const degrees = parseFloat(degreesStr);
  const minutes = parseFloat(minutesStr) / 60.0;
  if (isNaN(degrees) || isNaN(minutes)) return null;

  let decimal = degrees + minutes;
  if (hemisphere === 'S' || hemisphere === 'W') {
    decimal = -decimal;
  }

  // Validación de rangos geográficos reales (-90 a 90 latitud, -180 a 180 longitud)
  if (decimal < -180 || decimal > 180) return null;

  return Number(decimal.toFixed(6));
}

// Servidor TCP nativo con protecciones de seguridad
const server = net.createServer((socket) => {
  const clientAddr = `${socket.remoteAddress}:${socket.remotePort}`;
  console.log(`[CONEXIÓN TCP ENTRANTE] Cliente conectado desde: ${clientAddr}`);

  let frameBuffer = '';

  socket.on('data', async (chunk) => {
    try {
      frameBuffer += chunk.toString('utf8');

      // Protección DoS: si un cliente envía > 4KB sin delimitador '#', cerrar conexión
      if (frameBuffer.length > 4096) {
        console.warn(`[SEGURIDAD] Buffer sin delimitador excedió 4KB (${frameBuffer.length} bytes). Desconectando ${clientAddr}`);
        socket.destroy();
        return;
      }

      // Procesar todas las tramas completas terminadas en '#'
      let delimiterIndex;
      while ((delimiterIndex = frameBuffer.indexOf('#')) !== -1) {
        const rawData = frameBuffer.slice(0, delimiterIndex).trim();
        frameBuffer = frameBuffer.slice(delimiterIndex + 1);

        if (!rawData) continue;

        // Valida protocolo SinoTrack H02: *HQ,ID,V1,...
        if (!rawData.startsWith('*HQ')) {
          console.log('[AVISO] Trama ignorada (no coincide con cabecera *HQ)');
          continue;
        }

        const parts = rawData.split(',');

        if (parts.length < 11) {
          console.warn(`[SEGURIDAD] Trama malformada o incompleta recibida desde ${clientAddr}`);
          continue;
        }

        const gpsImei = parts[1]?.trim(); // ID del SinoTrack (ej. 7026175983)

        // Validación estricta anti-inyección / anti-spoofing de IMEI
        if (!gpsImei || !IMEI_REGEX.test(gpsImei)) {
          console.warn(`[SEGURIDAD] IMEI inválido o sospechoso rechazado: "${gpsImei}" desde ${clientAddr}`);
          continue;
        }

        const status = parts[4]; // 'A' = Señal GPS fija y válida | 'V' = Buscando satélites

        if (status === 'A') {
          const lat = parseH02Coord(parts[5], parts[6]);
          const lng = parseH02Coord(parts[7], parts[8]);
          const speedKnots = parseFloat(parts[9] || '0');
          const speedKmh = isNaN(speedKnots) ? 0 : Number((speedKnots * 1.852).toFixed(1));
          const course = parseFloat(parts[10] || '0');

          if (lat !== null && lng !== null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
            const nowIso = new Date().toISOString();
            console.log(
              `[GPS VÁLIDO] IMEI: ${gpsImei} | Coords: (${lat}, ${lng}) | Vel: ${speedKmh} km/h | Rumbo: ${course}°`
            );

            // 1. Actualizar alerta activa asociada a este GPS (si existe una emergencia vigente)
            const { data: updatedAlerts, error: errAlert } = await supabase
              .from('notapplone_alerts')
              .update({
                latitude: lat,
                longitude: lng,
                gps_velocidad: speedKmh,
                gps_conectado: true,
                gps_ultimo_reporte: nowIso,
              })
              .eq('gps_imei', gpsImei)
              .eq('status', 'activa')
              .select('id');

            const hasActiveAlert = Array.isArray(updatedAlerts) && updatedAlerts.length > 0;

            if (errAlert) {
              console.warn(`[SUPABASE ALERTS] Error al actualizar IMEI ${gpsImei}:`, errAlert.message);
            } else if (hasActiveAlert) {
              console.log(`[SUPABASE ALERTS] Coordenada de alerta activa reubicada en tiempo real para IMEI ${gpsImei}`);
            }

            // Ajustar frecuencia del rastreador automáticamente: 60s en alerta, 600s en reposo
            syncDeviceUploadInterval(socket, gpsImei, hasActiveAlert);

            // 2. Actualizar la pertenencia en la Bóveda del usuario
            const { error: errVault } = await supabase
              .from('notapplone_vault_assets')
              .update({
                gps_lat: lat,
                gps_lng: lng,
                gps_velocidad: speedKmh,
                gps_conectado: true,
                gps_ultimo_reporte: nowIso,
              })
              .eq('gps_imei', gpsImei);

            if (errVault) {
              console.warn(`[SUPABASE VAULT] Info IMEI ${gpsImei}:`, errVault.message);
            }
          }
        } else {
          console.log(`[GPS SIN SEÑAL FIJA] IMEI: ${gpsImei} en estado 'V' (adquiriendo satélites...)`);
        }
      }
    } catch (err) {
      console.error('[ERROR AL PROCESAR TRAMA]:', err);
    }
  });

  socket.on('close', () => {
    console.log(`[CONEXIÓN CERRADA] Dispositivo ${clientAddr} desconectado`);
  });

  socket.on('error', (err) => {
    console.warn(`[SOCKET ERROR ${clientAddr}]:`, err.message);
  });
});

server.listen(PORT, HOST, () => {
  console.log('================================================================');
  console.log(`📡 PUENTE TCP + PUSH NOTAPPLONE LISTO (Modo Seguro)`);
  console.log(`Escuchando rastreadores SinoTrack ST-904L/905 en ${HOST}:${PORT}`);
  console.log(`Destino: Supabase Realtime (${SUPABASE_URL})`);
  console.log('================================================================');
});

// ==============================================================================
// DESPACHADOR DE NOTIFICACIONES PUSH 24/7 (EXPO PUSH / FCM ANDROID / APNs iOS)
// Despierta celulares cercanos aunque tengan la app cerrada o pantalla apagada.
// ==============================================================================
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const dispatchedAlertPushIds = new Set();
const dispatchedSightingPushIds = new Set();

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function sendExpoPushBatch(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });
      const data = await res.json().catch(() => ({}));
      console.log(`[EXPO PUSH] Enviadas ${chunk.length} notificaciones (HTTP ${res.status})`, JSON.stringify(data).slice(0, 200));
    } catch (err) {
      console.warn('[EXPO PUSH ERROR]:', err.message);
    }
  }
}

async function dispatchEmergencyAlertPush(alertRow) {
  if (!alertRow || !alertRow.id || alertRow.status !== 'activa') return;
  if (dispatchedAlertPushIds.has(alertRow.id)) return;
  dispatchedAlertPushIds.add(alertRow.id);

  try {
    const { data: tokens, error } = await supabase
      .from('notapplone_push_tokens')
      .select('expo_push_token, user_id, last_latitude, last_longitude');

    if (error || !Array.isArray(tokens) || tokens.length === 0) return;

    const alertLat = Number(alertRow.latitude);
    const alertLng = Number(alertRow.longitude);
    const maxNotifyRadiusMeters = Math.max(Number(alertRow.radius_meters) || 1000, 3000);

    const targets = tokens.filter((t) => {
      if (!t.expo_push_token || !t.expo_push_token.startsWith('ExponentPushToken[')) return false;
      if (t.user_id && alertRow.owner_id && t.user_id === alertRow.owner_id) return false;

      if (
        typeof t.last_latitude === 'number' &&
        typeof t.last_longitude === 'number' &&
        !isNaN(alertLat) &&
        !isNaN(alertLng)
      ) {
        const dist = haversineMeters(t.last_latitude, t.last_longitude, alertLat, alertLng);
        return dist <= maxNotifyRadiusMeters;
      }
      // Si el dispositivo aún no reportó última ubicación, incluirlo para no perder emergencias
      return true;
    });

    if (targets.length === 0) {
      console.log(`[EXPO PUSH] Alerta ${alertRow.id}: sin dispositivos elegibles en el área.`);
      return;
    }

    const messages = targets.map((t) => ({
      to: t.expo_push_token,
      sound: 'default',
      priority: 'high',
      channelId: 'emergency_alerts',
      title: `🚨 ¡ALERTA VECINAL NOTAPPLONE!`,
      body: `${alertRow.title || 'Emergencia activa'} • ${alertRow.address || 'Reportado cerca de tu sector'}`,
      data: {
        alertId: alertRow.id,
        type: 'emergency_alert',
      },
    }));

    await sendExpoPushBatch(messages);
  } catch (err) {
    console.warn('[PUSH ALERTA ERROR]:', err.message);
  }
}

async function dispatchSightingPush(sightingRow) {
  if (!sightingRow || !sightingRow.id || sightingRow.status !== 'pending_owner_validation') return;
  if (dispatchedSightingPushIds.has(sightingRow.id)) return;
  dispatchedSightingPushIds.add(sightingRow.id);

  try {
    const { data: alertRow } = await supabase
      .from('notapplone_alerts')
      .select('id, title, owner_id')
      .eq('id', sightingRow.alert_id)
      .single();

    if (!alertRow || !alertRow.owner_id) return;

    const { data: ownerTokens } = await supabase
      .from('notapplone_push_tokens')
      .select('expo_push_token')
      .eq('user_id', alertRow.owner_id);

    if (!Array.isArray(ownerTokens) || ownerTokens.length === 0) return;

    const messages = ownerTokens
      .filter((t) => t.expo_push_token && t.expo_push_token.startsWith('ExponentPushToken['))
      .map((t) => ({
        to: t.expo_push_token,
        sound: 'default',
        priority: 'high',
        channelId: 'emergency_alerts',
        title: `👁️ ¡Nuevo Avistamiento de ${alertRow.title || 'tu pertenencia'}!`,
        body: `${sightingRow.reported_by || 'Un vecino'} envió una foto con GPS. Toca para verificar y mover el punto.`,
        data: {
          alertId: alertRow.id,
          sightingId: sightingRow.id,
          type: 'sighting',
        },
      }));

    await sendExpoPushBatch(messages);
  } catch (err) {
    console.warn('[PUSH AVISTAMIENTO ERROR]:', err.message);
  }
}

// Precargar alertas/avistamientos existentes al arrancar para no reenviar históricos
async function initPushDispatcher() {
  try {
    const { data: existingAlerts } = await supabase
      .from('notapplone_alerts')
      .select('id')
      .eq('status', 'activa');
    if (Array.isArray(existingAlerts)) {
      existingAlerts.forEach((a) => dispatchedAlertPushIds.add(a.id));
    }

    const { data: existingSightings } = await supabase
      .from('notapplone_sightings')
      .select('id')
      .eq('status', 'pending_owner_validation');
    if (Array.isArray(existingSightings)) {
      existingSightings.forEach((s) => dispatchedSightingPushIds.add(s.id));
    }

    // Suscripción en tiempo real a nuevas alertas y avistamientos
    supabase
      .channel('notapplone_push_dispatcher')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notapplone_alerts' },
        (payload) => {
          if (payload.new) dispatchEmergencyAlertPush(payload.new);
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notapplone_sightings' },
        (payload) => {
          if (payload.new) dispatchSightingPush(payload.new);
        }
      )
      .subscribe((status) => {
        console.log(`[PUSH DISPATCHER REALTIME] Estado: ${status}`);
      });

    // Respaldo cada 15s por si el socket Realtime se reconecta
    setInterval(async () => {
      try {
        const { data: activeAlerts } = await supabase
          .from('notapplone_alerts')
          .select('id, title, address, latitude, longitude, radius_meters, owner_id, status')
          .eq('status', 'activa');
        if (Array.isArray(activeAlerts)) {
          for (const a of activeAlerts) {
            if (!dispatchedAlertPushIds.has(a.id)) {
              await dispatchEmergencyAlertPush(a);
            }
          }
        }
      } catch {}
    }, 15000);
  } catch (err) {
    console.warn('[PUSH DISPATCHER INIT ERROR]:', err.message);
  }
}

initPushDispatcher();

