export type AssetCategory =
  | 'pet'          // 🐶 Mascotas
  | 'vehicle'      // 🚗 Vehículos ligeros (Carros, Motos)
  | 'bicycle'      // 🚲 Bicicletas y Movilidad Ligera (Bicicletas, e-bikes, monopatines)
  | 'business'     // 🏪 Comercios y Negocios locales (Alarma vecinal)
  | 'person'       // 👤 Personas / Parientes vulnerables
  | 'truck';       // 🚛 Camiones y Vehículos Pesados

export type MobilitySubtype = 'bicycle' | 'ebike' | 'scooter';
export type TruckSubtype = 'tractor' | 'box_truck' | 'dump_truck' | 'flatbed' | 'other';
export type PetSex = 'male' | 'female';
export type PetSize = 'small' | 'medium' | 'large' | 'giant';
export type PersonConsentBasis =
  | 'explicit_adult_consent'
  | 'parent_legal_guardian_minor'
  | 'legal_representative_vulnerable';

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'recovered';

export interface RegisteredAsset {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  type: AssetCategory;
  identifier: string; // Nombre o Placa principal
  color: string;
  brandOrBreed: string; // Raza o Marca/Modelo
  features: string; // Características únicas o señas particulares
  distinctiveMarkPhotoUri?: string; // Foto en vivo de la seña particular única
  photoUri: string; // Fotografía principal del objeto
  galleryPhotos?: string[]; // Hasta 4 fotografías en vivo para reconocimiento
  documentUri?: string; // Tarjeta de propiedad, cartilla, DNI o registro mercantil
  status: VerificationStatus;
  createdAt: string;
  adminNotes?: string;

  // Campos específicos de Mascotas (pet):
  petSex?: PetSex;
  petSize?: PetSize;

  // Campos específicos de Bicicletas y Movilidad (bicycle):
  mobilitySubtype?: MobilitySubtype;
  serialNumber?: string; // Serial grabado en el marco (crítico sin matrícula)

  // Campos específicos de Comercios (business):
  businessAddress?: string;
  businessType?: string; // Tienda, Farmacia, Restaurante, Joyería, etc.
  emergencyPhone?: string;

  // Campos específicos de Personas / Parientes (person):
  kinship?: string; // Parentesco (Hijo/a, Abuelo/a, Padre, etc.)
  age?: number;
  personGender?: 'male' | 'female' | 'other';
  nationalIdNumber?: string; // DNI / Cédula (DATO PRIVADO Y CONFIDENCIAL)
  medicalConditions?: string; // Condiciones médicas, alergias, Alzheimer
  personConsentBasis?: PersonConsentBasis; // Base legal de autorización (anti-stalkerware)
  personConsentAcceptedAt?: string; // Timestamp ISO de aceptación legal del registrante

  // Campos específicos de Camiones (truck):
  truckSubtype?: TruckSubtype;
  axleCount?: number; // Número de ejes (2, 3, 4, 5+)
  trailerPlate?: string; // Matrícula o placa del remolque

  // 📡 Módulo Opcional: Dispositivo GPS Físico (ej. SinoTrack ST-905 4G)
  hasGpsDevice?: boolean;
  gpsImei?: string; // ID / IMEI de 10 dígitos del SinoTrack
  gpsModel?: string; // ej. 'SinoTrack ST-905'
  gpsSpeedKmh?: number; // Velocidad satelital en km/h
  gpsBatteryLevel?: number; // Porcentaje de batería del GPS
  gpsLastLat?: number; // Última latitud satelital
  gpsLastLng?: number; // Última longitud satelital
  gpsLastReport?: string; // Fecha u hora del último reporte
  gpsIsConnected?: boolean; // Estado de conexión

  // 🛡️ Nivel 1 & 2: Certificación Forense & Anti-Fraude Local (Sin suscripciones externas)
  isLiveCaptured?: boolean; // Capturado físicamente con la cámara del dispositivo (anti-galería)
  capturedAtIso?: string; // Marca de tiempo ISO inmutable de captura
  captureCoordinates?: {
    latitude: number;
    longitude: number;
  };
  forensicHashSha256?: string; // Huella criptográfica SHA-256 de cadena de custodia
  documentScannedCode?: string; // Placa o código extraído en vivo del QR / PDF417
  documentVerificationStatus?: 'none' | 'verified_match' | 'mismatch' | 'manual_review';

  // 🎉 Registro de Recuperación por el Titular (Evidencia en Vivo)
  recoveredAtIso?: string;
  recoveryPhotoUri?: string;
  recoveryForensicHash?: string;
  recoveryNotes?: string;
}
