export type AlertType = 'pet' | 'vehicle' | 'bicycle' | 'business' | 'person' | 'truck';

export type AlertUrgency = 'critical' | 'high' | 'medium';

export type SightingStatus = 'pending_owner_validation' | 'confirmed_by_owner' | 'rejected_by_owner';

export type AlertStatus = 'active' | 'resolved' | 'cancelled';

export interface SightingItem {
  id: string;
  alertId: string;
  photoUri: string;
  latitude: number;
  longitude: number;
  capturedAt: string;
  capturedTimestamp: number;
  reportedBy: string;
  isVerifiedLiveCamera: true;
  status: SightingStatus;
  address?: string;
  distanceFromOriginMeters?: number;
  ownerFeedback?: string;
  validatedAt?: string;
}

export interface AlertItem {
  id: string;
  type: AlertType;
  title: string;
  description: string;
  latitude: number; // Coordenada actual del centro de búsqueda
  longitude: number;
  radiusMeters: number; // Radio actual de búsqueda hiperlocal
  timestamp: string;
  createdAtMs: number; // Timestamp Unix para cálculo de tiempo transcurrido
  urgency: AlertUrgency;
  reportedBy?: string;
  ownerId?: string; // ID del dueño autorizado a validar avistamientos
  address?: string;

  // Ficha detallada del objeto / mascota
  identifier?: string;
  brandOrBreed?: string;
  color?: string;
  features?: string;
  distinctiveMarkPhotoUri?: string; // Foto de la seña particular única
  photoUri?: string;
  galleryPhotos?: string[]; // Hasta 4 fotos de reconocimiento
  documentUri?: string;
  contactPhone?: string;

  // Parámetros de Expansión Dinámica por Tiempo
  baseRadiusMeters: number; // Radio inicial (ej. 1000m)
  expansionIntervalMinutes: number; // Cada cuántos minutos se expande (ej. 5 min)
  metersPerExpansion: number; // Metros añadidos por intervalo (ej. +800m para vehículo)
  maxRadiusMeters: number; // Límite máximo de radio (ej. 15000m)

  // Origen vs Nuevo Punto de Partida
  originalLatitude: number; // Lugar original del robo o extravío
  originalLongitude: number;
  originalAddress?: string;

  // Seguimiento de Avistamientos y Reubicación
  hasRelocatedBySighting?: boolean;
  relocatedAt?: string;
  relocationSightingId?: string;
  pendingSightingsCount?: number;
  confirmedSightingsCount?: number;

  // 📡 Módulo Opcional: Dispositivo GPS Físico (ej. SinoTrack ST-905 4G)
  hasGpsDevice?: boolean;
  gpsImei?: string;
  gpsModel?: string;
  gpsSpeedKmh?: number;
  gpsBatteryLevel?: number;
  gpsIsConnected?: boolean;
  gpsLastReport?: string;

  // Estado de la alerta para notificación inmediata de resolución
  status?: AlertStatus;
}

export interface UserLocation {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
}

export interface SightingSubmission {
  photoUri: string;
  photoBase64?: string;
  latitude: number;
  longitude: number;
  capturedAt: string;
  isVerifiedLiveCamera: true; // Protección anti-spoofing garantizada
}
