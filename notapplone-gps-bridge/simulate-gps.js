const net = require('net');

// Configuración del simulador
const HOST = process.env.BRIDGE_HOST || '127.0.0.1';
const PORT = parseInt(process.env.BRIDGE_PORT || '5013', 10);
const SIMULATED_IMEI = process.env.SIMULATED_IMEI || '9171234567';

// Ruta simulada en Bogotá (Carrera 15 desde Parque de la 93 hacia Calle 100)
const BOGOTA_ROUTE = [
  { lat: 4.6768, lng: -74.0482, speedKnots: 0.0, label: 'Parque de la 93 (Detenido)' },
  { lat: 4.6782, lng: -74.0468, speedKnots: 15.5, label: 'Carrera 15 # 94 (Acelerando)' },
  { lat: 4.6798, lng: -74.0452, speedKnots: 24.2, label: 'Carrera 15 # 96 (Velocidad crucero)' },
  { lat: 4.6815, lng: -74.0435, speedKnots: 28.0, label: 'Carrera 15 # 98 (En movimiento)' },
  { lat: 4.6835, lng: -74.0415, speedKnots: 20.1, label: 'Carrera 15 con Calle 100 (Semáforo)' },
  { lat: 4.6850, lng: -74.0400, speedKnots: 0.0, label: 'Chicó Norte (Detenido)' },
];

/**
 * Convierte grados decimales a formato NMEA H02 de SinoTrack
 * Ejemplo: lat 4.6768 -> 0440.6080,N | lng -74.0482 -> 07402.8920,W
 */
function toH02Coord(decimal, isLongitude) {
  const abs = Math.abs(decimal);
  const degrees = Math.floor(abs);
  const minutes = (abs - degrees) * 60;
  const minFixed = minutes.toFixed(4).padStart(7, '0');

  if (isLongitude) {
    const degFixed = degrees.toString().padStart(3, '0');
    const hemi = decimal < 0 ? 'W' : 'E';
    return `${degFixed}${minFixed},${hemi}`;
  } else {
    const degFixed = degrees.toString().padStart(2, '0');
    const hemi = decimal < 0 ? 'S' : 'N';
    return `${degFixed}${minFixed},${hemi}`;
  }
}

function buildSinoTrackFrame(imei, lat, lng, speedKnots) {
  const now = new Date();
  const timeUtc = now.toTimeString().split(' ')[0].replace(/:/g, ''); // HHMMSS
  const dateUtc = `${now.getDate().toString().padStart(2, '0')}${(now.getMonth() + 1)
    .toString()
    .padStart(2, '0')}${now.getFullYear().toString().slice(-2)}`; // DDMMYY

  const latNmea = toH02Coord(lat, false);
  const lngNmea = toH02Coord(lng, true);
  const speedStr = speedKnots.toFixed(1).padStart(5, '0');
  const courseStr = '045';

  // Trama estándar SinoTrack ST-905 H02
  return `*HQ,${imei},V1,${timeUtc},A,${latNmea},${lngNmea},${speedStr},${courseStr},${dateUtc},FFFFFBFF#`;
}

console.log('================================================================');
console.log('🛰️ SIMULADOR VIRTUAL SINOTRACK ST-905 (BOGOTÁ, COLOMBIA)');
console.log(`Conectando al micro-puente TCP en ${HOST}:${PORT}...`);
console.log(`IMEI Simulado: ${SIMULATED_IMEI}`);
console.log('================================================================');

const client = new net.Socket();

client.connect(PORT, HOST, () => {
  console.log('✅ [CONECTADO AL PUENTE TCP]');
  let stepIndex = 0;

  const intervalId = setInterval(() => {
    const point = BOGOTA_ROUTE[stepIndex];
    const frame = buildSinoTrackFrame(
      SIMULATED_IMEI,
      point.lat,
      point.lng,
      point.speedKnots
    );

    const kmh = (point.speedKnots * 1.852).toFixed(1);
    console.log(`\n📤 [ENVIANDO PAQUETE] Punto ${stepIndex + 1}/${BOGOTA_ROUTE.length}:`);
    console.log(`   📍 Coordenadas: (${point.lat}, ${point.lng}) - ${point.label}`);
    console.log(`   ⚡ Velocidad: ${kmh} km/h`);
    console.log(`   📡 Trama cruda H02: ${frame}`);

    client.write(frame);

    stepIndex = (stepIndex + 1) % BOGOTA_ROUTE.length;
  }, 3500);

  client.on('close', () => {
    clearInterval(intervalId);
    console.log('\n❌ [CONEXIÓN CERRADA] El puente TCP cerró el socket');
  });
});

client.on('error', (err) => {
  console.error('\n⚠️ [ERROR DE CONEXIÓN]:', err.message);
  console.log('Asegúrate de que server.js esté ejecutándose en otra terminal con: npm start');
});

