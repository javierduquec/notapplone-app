const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 3001;
const BASE_LAT = 19.4326;
const BASE_LNG = -99.1332;

// Carpeta local para almacenar fotografías capturadas en vivo
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Almacén central en memoria sincronizado para toda la red Wi-Fi
const INITIAL_ALERTS_TEMPLATE = [
  {
    id: 'alert-vehicle-1',
    type: 'vehicle',
    title: 'Mazda 3 Grand Touring (Placa KLS-89D)',
    description:
      'Hurtado hace 15 minutos en la zona comercial. Visto huyendo con rumbo norte. Si lo ves, reporta avistamiento con cámara en vivo.',
    latitude: BASE_LAT + 0.0035,
    longitude: BASE_LNG + 0.0035,
    originalLatitude: BASE_LAT + 0.0035,
    originalLongitude: BASE_LNG + 0.0035,
    originalAddress: 'Calle 10 # 45-20, Zona Comercial',
    address: 'Calle 10 # 45-20, Zona Comercial',
    radiusMeters: 3400,
    baseRadiusMeters: 1000,
    expansionIntervalMinutes: 5,
    metersPerExpansion: 800,
    maxRadiusMeters: 20000,
    createdAtMs: Date.now() - 15 * 60 * 1000,
    timestamp: 'Hace 15 min',
    urgency: 'critical',
    reportedBy: 'Carlos Mendoza (Dueño)',
    ownerId: 'usr-101',
    identifier: 'Mazda 3 (Placa KLS-89D)',
    brandOrBreed: 'Mazda 3 Grand Touring 2023',
    color: 'Rojo Diamante Metalizado',
    features: 'Rines de aleación negros, película oscura, rayón leve en puerta derecha',
    photoUri:
      'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80',
    contactPhone: '+57 310 555 1234',
    pendingSightingsCount: 0,
    confirmedSightingsCount: 0,
    hasRelocatedBySighting: false,
  },
  {
    id: 'alert-pet-1',
    type: 'pet',
    title: 'Golden Retriever "Max"',
    description:
      'Porta collar rojo reflectante con microchip #9821. Se escapó del parque hace 20 minutos.',
    latitude: BASE_LAT - 0.004,
    longitude: BASE_LNG - 0.003,
    originalLatitude: BASE_LAT - 0.004,
    originalLongitude: BASE_LNG - 0.003,
    originalAddress: 'Parque Central, Puerta Norte',
    address: 'Parque Central, Puerta Norte',
    radiusMeters: 1100,
    baseRadiusMeters: 800,
    expansionIntervalMinutes: 10,
    metersPerExpansion: 150,
    maxRadiusMeters: 4000,
    createdAtMs: Date.now() - 20 * 60 * 1000,
    timestamp: 'Hace 20 min',
    urgency: 'critical',
    reportedBy: 'Carlos Mendoza (Dueño)',
    ownerId: 'usr-101',
    identifier: 'Golden Retriever "Max"',
    brandOrBreed: 'Golden Retriever',
    color: 'Dorado / Canela',
    features: 'Cicatriz leve en pata delantera izquierda, mancha blanca en pecho',
    photoUri:
      'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=800&q=80',
    contactPhone: '+57 310 555 1234',
    pendingSightingsCount: 0,
    confirmedSightingsCount: 0,
    hasRelocatedBySighting: false,
  },
];

let alerts = JSON.parse(JSON.stringify(INITIAL_ALERTS_TEMPLATE));
let sightings = [];

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 50 * 1024 * 1024) {
        // Límite de 50MB para fotos de cámara en alta resolución
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const hostHeader = req.headers.host || '192.168.1.21:3001';
  const url = new URL(req.url, `http://${hostHeader}`);
  const pathname = url.pathname;

  try {
    // 0. Servir imágenes de avistamientos capturadas por cualquier dispositivo
    if (req.method === 'GET' && pathname.startsWith('/uploads/')) {
      const fileName = path.basename(pathname);
      const filePath = path.join(UPLOADS_DIR, fileName);

      if (fs.existsSync(filePath)) {
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=86400',
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Image not found' }));
        return;
      }
    }

    // 1. Sincronización completa de estado (GET /api/sync)
    if (req.method === 'GET' && pathname === '/api/sync') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ alerts, sightings, timestamp: Date.now() }));
      return;
    }

    // 2. Health check (GET /api/status)
    if (req.method === 'GET' && pathname === '/api/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          alertsCount: alerts.length,
          sightingsCount: sightings.length,
          host: hostHeader,
        })
      );
      return;
    }

    // 3. Registrar nuevo avistamiento de un vecino con foto y GPS (POST /api/sightings)
    if (req.method === 'POST' && pathname === '/api/sightings') {
      const data = await parseBody(req);

      let finalPhotoUri = data.photoUri || '';

      // Si el cliente envía base64 de la cámara, lo guardamos como archivo JPEG real accesible por HTTP
      if (data.photoBase64) {
        try {
          const fileName = `sighting-${Date.now()}-${Math.floor(Math.random() * 10000)}.jpg`;
          const filePath = path.join(UPLOADS_DIR, fileName);
          const buffer = Buffer.from(data.photoBase64, 'base64');
          fs.writeFileSync(filePath, buffer);
          finalPhotoUri = `http://${hostHeader}/uploads/${fileName}`;
          console.log(`[Sync] Foto de avistamiento guardada (${buffer.length} bytes): ${finalPhotoUri}`);
        } catch (err) {
          console.warn('[Sync] No se pudo guardar foto en disco, usando URI original:', err.message);
        }
      }

      const newSighting = {
        id: `sighting-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        alertId: data.alertId,
        photoUri: finalPhotoUri,
        latitude: Number(data.latitude),
        longitude: Number(data.longitude),
        capturedAt: 'Ahora mismo',
        capturedTimestamp: Date.now(),
        reportedBy: data.reportedBy || 'Vecino en vivo',
        isVerifiedLiveCamera: true,
        status: 'pending_owner_validation',
        address: data.address || `GPS: ${Number(data.latitude).toFixed(4)}, ${Number(data.longitude).toFixed(4)}`,
        distanceFromOriginMeters: data.distanceMeters || 1200,
      };

      sightings = [newSighting, ...sightings];

      // Actualizar contador en la alerta correspondiente
      alerts = alerts.map((a) =>
        a.id === data.alertId
          ? {
              ...a,
              pendingSightingsCount: (a.pendingSightingsCount || 0) + 1,
            }
          : a
      );

      console.log(`[Sync] Nuevo avistamiento recibido de "${newSighting.reportedBy}" para alerta ${newSighting.alertId}`);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, sighting: newSighting }));
      return;
    }

    // 4. Confirmación del dueño: valida foto y reubica radar (POST /api/confirm-sighting)
    if (req.method === 'POST' && pathname === '/api/confirm-sighting') {
      const data = await parseBody(req);
      const { sightingId, alertId, relocatedLatitude, relocatedLongitude, relocatedAddress, ownerFeedback } = data;

      let foundSighting = null;
      sightings = sightings.map((s) => {
        if (s.id === sightingId) {
          foundSighting = {
            ...s,
            status: 'confirmed_by_owner',
            ownerFeedback: ownerFeedback || 'Confirmado positivamente por el propietario.',
            validatedAt: new Date().toLocaleTimeString(),
          };
          return foundSighting;
        }
        return s;
      });

      alerts = alerts.map((a) => {
        if (a.id === alertId) {
          const newLat = relocatedLatitude ?? (foundSighting ? foundSighting.latitude : a.latitude);
          const newLng = relocatedLongitude ?? (foundSighting ? foundSighting.longitude : a.longitude);
          const newAddr = relocatedAddress || (foundSighting ? foundSighting.address : a.address);

          return {
            ...a,
            hasRelocatedBySighting: true,
            latitude: newLat,
            longitude: newLng,
            address: newAddr,
            relocatedAt: new Date().toLocaleTimeString(),
            relocationSightingId: sightingId,
            confirmedSightingsCount: (a.confirmedSightingsCount || 0) + 1,
            pendingSightingsCount: Math.max(0, (a.pendingSightingsCount || 1) - 1),
            // Reiniciar reloj de expansión a partir del nuevo punto
            createdAtMs: Date.now(),
            radiusMeters: a.baseRadiusMeters,
          };
        }
        return a;
      });

      console.log(`[Sync] Dueño confirmó avistamiento ${sightingId}. Radar reubicado.`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, alert: alerts.find((a) => a.id === alertId) }));
      return;
    }

    // 5. Rechazo del dueño: descarta foto que no coincide (POST /api/reject-sighting)
    if (req.method === 'POST' && pathname === '/api/reject-sighting') {
      const data = await parseBody(req);
      const { sightingId, reason } = data;

      let targetAlertId = null;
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

      console.log(`[Sync] Dueño descartó avistamiento ${sightingId}.`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // 6. Emitir nueva alerta desde cualquier dispositivo (POST /api/alerts)
    if (req.method === 'POST' && pathname === '/api/alerts') {
      const data = await parseBody(req);
      const newAlert = {
        ...data,
        id: data.id || `alert-${Date.now()}`,
        createdAtMs: data.createdAtMs || Date.now(),
        timestamp: data.timestamp || 'Hace un momento',
        pendingSightingsCount: 0,
        confirmedSightingsCount: 0,
        hasRelocatedBySighting: false,
      };

      alerts = [newAlert, ...alerts];
      console.log(`[Sync] Nueva alerta emitida por "${newAlert.reportedBy}": ${newAlert.title}`);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, alert: newAlert }));
      return;
    }

    // 7. Cancelar / Resolver alerta (POST /api/cancel-alert)
    if (req.method === 'POST' && pathname === '/api/cancel-alert') {
      const data = await parseBody(req);
      const { alertId, reason } = data;

      alerts = alerts.filter((a) => a.id !== alertId);
      sightings = sightings.filter((s) => s.alertId !== alertId);

      console.log(`[Sync] Alerta ${alertId} cancelada. Motivo: ${reason || 'Resuelta'}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // 8. Reiniciar datos para pruebas frescas (POST /api/reset)
    if (req.method === 'POST' && pathname === '/api/reset') {
      alerts = JSON.parse(JSON.stringify(INITIAL_ALERTS_TEMPLATE));
      sightings = [];
      console.log('[Sync] Estado reiniciado a valores iniciales de prueba.');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, alerts, sightings }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  } catch (err) {
    console.error('[Sync Server Error]:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 [Radar Sync Server] Escuchando en http://0.0.0.0:${PORT} (Red local: http://192.168.1.21:${PORT})`);
});
