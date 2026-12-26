import React, { useState, useEffect, useRef, useSyncExternalStore, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Keyboard,
  ActivityIndicator,
  Platform,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';

import { AlertModal } from '@/components/radar/AlertModal';
import { GoogleMapsDiagnosticModal } from '@/components/radar/GoogleMapsDiagnosticModal';
import { InteractiveRadarMap } from '@/components/radar/InteractiveRadarMap';
import { AssetDetailModal } from '@/components/radar/AssetDetailModal';
import { OwnerSightingValidationModal } from '@/components/radar/OwnerSightingValidationModal';
import { HamburgerMenuModal } from '@/components/navigation/HamburgerMenuModal';
import { RateHelpersModal } from '@/components/radar/RateHelpersModal';
import { RadarStore, EXPANSION_PROFILES } from '@/services/radar-store';
import { VaultStore } from '@/services/vault-store';
import { AuthStore } from '@/services/auth-store';
import { NotificationService } from '@/services/notification-service';
import { ModerationStore } from '@/services/moderation-store';
import { AlertItem, SightingItem, UserLocation } from '@/types/radar';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

const GOOGLE_MAPS_API_KEY = 'AIzaSyCPFwe67fvwBC6NJCuEG2dk9aQ6qocYUkk';

// Cálculo de distancia precisa en metros entre dos coordenadas (Fórmula Haversine)
function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Radio de la Tierra en metros
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export default function RadarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ focusAlertId?: string; mode?: string; pickLocation?: string; assetId?: string }>();

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);

  // Modo selección de ubicación para emitir alerta desde la Bóveda o reubicar alerta existente
  const [isPickLocationMode, setIsPickLocationMode] = useState(false);
  const [pickedLocation, setPickedLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [pickAssetId, setPickAssetId] = useState<string | null>(null);
  const [isRelocatingAlert, setIsRelocatingAlert] = useState(false);
  const [isEmittingAtPicked, setIsEmittingAtPicked] = useState(false);

  // Lista reactiva de alertas y avistamientos sincronizados en tiempo real (filtrando usuarios bloqueados)
  const rawActiveAlerts = useSyncExternalStore(RadarStore.subscribe, RadarStore.getAlerts);
  const blockedUserIds = useSyncExternalStore(
    ModerationStore.subscribe,
    ModerationStore.getBlockedUserIds
  );
  const activeAlerts = useMemo(
    () => rawActiveAlerts.filter((a) => !a.ownerId || !blockedUserIds.includes(a.ownerId)),
    [rawActiveAlerts, blockedUserIds]
  );
  const pendingSightings = useSyncExternalStore(RadarStore.subscribe, RadarStore.getPendingSightings);
  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);
  const [showLocationDisclosure, setShowLocationDisclosure] = useState(false);
  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(null);

  // Deriva reactivamente la alerta seleccionada sin provocar re-renders en cascada
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(
    () => params.focusAlertId || null
  );
  const [isAlertCardVisible, setIsAlertCardVisible] = useState(false);

  const selectedAlert = selectedAlertId
    ? activeAlerts.find((a) => a.id === selectedAlertId) || null
    : null;

  // Filtro estricto de propiedad: Sólo el dueño legítimo (o admin central) puede validar avistamientos
  const isCurrentUserOwner = useCallback(
    (alertItem?: AlertItem | null): boolean => {
      if (!alertItem) return false;
      return alertItem.ownerId === authState.user.id || authState.role === 'admin';
    },
    [authState.user.id, authState.role]
  );

  // Solo se muestran para validación los avistamientos de alertas de las que el usuario logueado es propietario
  const myPendingSightings = useMemo(() => {
    return pendingSightings.filter((s) => {
      const alert = activeAlerts.find((a) => a.id === s.alertId);
      return alert ? isCurrentUserOwner(alert) : false;
    });
  }, [pendingSightings, activeAlerts, isCurrentUserOwner]);

  // Avistamientos que este mismo usuario ha enviado para darle tranquilidad de que fueron transmitidos
  const myReportedPendingSightings = useMemo(() => {
    return pendingSightings.filter((s) => s.reportedBy?.includes(authState.user.name));
  }, [pendingSightings, authState.user.name]);

  // Avistamientos pendientes de esta alerta específica seleccionada
  const pendingSightingsForThisAlert = useMemo(() => {
    if (!selectedAlert) return [];
    return pendingSightings.filter(
      (s) => s.alertId === selectedAlert.id && s.status === 'pending_owner_validation'
    );
  }, [pendingSightings, selectedAlert]);

  const setSelectedAlert = (alert: AlertItem | null) => {
    if (alert) {
      setSelectedAlertId(alert.id);
      setIsAlertCardVisible(true);
    } else {
      setSelectedAlertId(null);
      setIsAlertCardVisible(false);
    }
  };

  const [isAlertModalVisible, setIsAlertModalVisible] = useState(false);
  const [isAssetDetailVisible, setIsAssetDetailVisible] = useState(false);
  const [isDiagnosticVisible, setIsDiagnosticVisible] = useState(false);
  const [isHamburgerMenuVisible, setIsHamburgerMenuVisible] = useState(false);
  const [useTileFallback, setUseTileFallback] = useState(false);
  const [mapCenterCoords, setMapCenterCoords] = useState<{
    latitude: number;
    longitude: number;
    zoom?: number;
    timestamp?: number;
  } | null>(() => {
    if (params.focusAlertId) {
      const target = activeAlerts.find((a) => a.id === params.focusAlertId);
      if (target) {
        return { latitude: target.latitude, longitude: target.longitude, zoom: 16, timestamp: Date.now() };
      }
    }
    return null;
  });

  const centerMapOnCoords = (lat: number, lon: number, zoom: number = 16) => {
    setMapCenterCoords({ latitude: lat, longitude: lon, zoom, timestamp: Date.now() });
  };

  // Referencia para registrar que la alerta enfocada ya fue procesada
  const handledFocusAlertIdRef = useRef<string | null>(params.focusAlertId || null);

  // Si se ingresa desde una notificación o modal de emergencia con focusAlertId, centrar y enfocar en el mapa de inmediato (sin tapar con ventana)
  useEffect(() => {
    if (params.focusAlertId && params.focusAlertId !== handledFocusAlertIdRef.current) {
      handledFocusAlertIdRef.current = params.focusAlertId;
      const target = activeAlerts.find((a) => a.id === params.focusAlertId);
      if (target) {
        requestAnimationFrame(() => {
          setSelectedAlertId(params.focusAlertId || null);
          setIsAlertCardVisible(false);
          centerMapOnCoords(target.latitude, target.longitude, 16);
        });
      }
    }
  }, [params.focusAlertId, activeAlerts]);

  // Buscador manual bajo demanda ($0 costo - solo busca al pulsar Ir)
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);

  const [selectedSightingToValidate, setSelectedSightingToValidate] = useState<SightingItem | null>(null);
  const [isValidationModalVisible, setIsValidationModalVisible] = useState(false);
  const [alertToRateAndClose, setAlertToRateAndClose] = useState<AlertItem | null>(null);

  // Recálculo periódico del radio dinámico expansivo cada 15 segundos
  useEffect(() => {
    const timer = setInterval(() => {
      RadarStore.recalculateRadii();
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Sincronizar última ubicación del celular para recibir notificaciones Push por cercanía
  useEffect(() => {
    if (userLocation?.latitude && userLocation?.longitude) {
      NotificationService.updateUserPushLocation(userLocation.latitude, userLocation.longitude);
    }
  }, [userLocation?.latitude, userLocation?.longitude]);

  // Detectar modo selección de ubicación
  useEffect(() => {
    if (params.pickLocation !== 'true' || !params.assetId) return;
    const timer = setTimeout(() => {
      setIsPickLocationMode(true);
      setPickAssetId(params.assetId as string);
      if (userLocation) {
        centerMapOnCoords(userLocation.latitude, userLocation.longitude, 16);
        setPickedLocation({ latitude: userLocation.latitude, longitude: userLocation.longitude });
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [params.pickLocation, params.assetId, userLocation]);

  // Inicia el seguimiento GPS una vez que el permiso fue otorgado
  const startLocationTracking = useCallback(async () => {
    try {
      setIsLoadingLocation(true);
      setHasPermission(true);

      const currentPos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const initialCoords: UserLocation = {
        latitude: currentPos.coords.latitude,
        longitude: currentPos.coords.longitude,
        accuracy: currentPos.coords.accuracy,
      };

      setUserLocation(initialCoords);
      centerMapOnCoords(initialCoords.latitude, initialCoords.longitude);

      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
      }
      locationSubscriptionRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          distanceInterval: 10,
        },
        (newPos) => {
          setUserLocation({
            latitude: newPos.coords.latitude,
            longitude: newPos.coords.longitude,
            accuracy: newPos.coords.accuracy,
          });
        }
      );
    } catch (error) {
      console.warn('Error al obtener ubicación:', error);
    } finally {
      setIsLoadingLocation(false);
    }
  }, []);

  const handleAcceptLocationDisclosure = async () => {
    setShowLocationDisclosure(false);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setHasPermission(false);
        setIsLoadingLocation(false);
        return;
      }
      await startLocationTracking();
    } catch {
      setHasPermission(false);
      setIsLoadingLocation(false);
    }
  };

  // Inicializar geolocalización respetando Divulgación Destacada (Google Play Location Policy)
  useEffect(() => {
    async function checkAndInitRadar() {
      try {
        const existing = await Location.getForegroundPermissionsAsync();
        if (existing.status === 'granted') {
          await startLocationTracking();
        } else {
          setIsLoadingLocation(false);
          setShowLocationDisclosure(true);
        }
      } catch {
        setIsLoadingLocation(false);
      }
    }

    checkAndInitRadar();

    return () => {
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
    };
  }, [startLocationTracking]);

  const handleCenterUser = () => {
    if (userLocation) {
      setIsAlertCardVisible(false); // Cierra la tarjeta flotante para despejar la vista y mostrar tu ubicación
      centerMapOnCoords(userLocation.latitude, userLocation.longitude, 16);
    } else {
      Alert.alert(
        'Buscando señal GPS',
        'Intentando sincronizar con los satélites de posicionamiento...'
      );
    }
  };

  const handleEmitAtPickedLocation = () => {
    if (!pickAssetId || !pickedLocation) return;
    setIsEmittingAtPicked(true);
    try {
      const asset = VaultStore.getAssets().find((a: any) => a.id === pickAssetId);
      if (!asset) {
        Alert.alert('Error', 'No se encontró la pertenencia.');
        return;
      }
      const profile = EXPANSION_PROFILES[asset.type as keyof typeof EXPANSION_PROFILES] || EXPANSION_PROFILES.vehicle;
      RadarStore.addAlert({
        type: asset.type,
        title: asset.identifier,
        identifier: asset.identifier,
        ownerId: asset.ownerId || authState.user.id,
        description: asset.features,
        latitude: pickedLocation.latitude,
        longitude: pickedLocation.longitude,
        baseRadiusMeters: profile.baseRadius,
        expansionIntervalMinutes: profile.intervalMin,
        metersPerExpansion: profile.metersPerStep,
        maxRadiusMeters: profile.maxRadius,
        originalLatitude: pickedLocation.latitude,
        originalLongitude: pickedLocation.longitude,
        urgency: 'critical',
        reportedBy: `${asset.ownerName} (Dueño Verificado)`,
        brandOrBreed: asset.brandOrBreed,
        color: asset.color,
        features: asset.features,
        photoUri: asset.photoUri,
        hasGpsDevice: asset.hasGpsDevice,
        gpsImei: asset.gpsImei,
        gpsModel: asset.gpsModel,
        gpsSpeedKmh: asset.gpsSpeedKmh,
        gpsBatteryLevel: asset.gpsBatteryLevel,
        gpsIsConnected: asset.gpsIsConnected,
      });
      Alert.alert('🚨 Alerta Transmitida', `Se activó el radar de búsqueda hiperlocal para "${asset.identifier}".`);
      setIsPickLocationMode(false);
      setPickAssetId(null);
      setPickedLocation(null);
      router.replace('/radar');
    } catch {
      Alert.alert('Error', 'No se pudo emitir la alerta. Intenta de nuevo.');
    } finally {
      setIsEmittingAtPicked(false);
    }
  };

  const handleCenterAlert = (alertItem: AlertItem) => {
    setIsAlertCardVisible(false);
    centerMapOnCoords(alertItem.latitude, alertItem.longitude, 16);
  };

  // OPTIMIZACIÓN COSTO CERO #1: Búsqueda manual de lugar bajo demanda ($0 costo API)
  const handleManualSearch = async () => {
    if (!searchQuery.trim()) return;
    Keyboard.dismiss();
    setIsSearchingLocation(true);

    try {
      const results = await Location.geocodeAsync(searchQuery.trim());
      if (results.length > 0) {
        const { latitude, longitude } = results[0];
        centerMapOnCoords(latitude, longitude);
        if (isPickLocationMode) {
          setPickedLocation({ latitude, longitude });
        }
      } else {
        Alert.alert(
          'Ubicación no encontrada',
          'Intenta agregar la ciudad o un punto de referencia más específico.'
        );
      }
    } catch {
      Alert.alert('Error', 'No se pudo buscar la ubicación ingresada.');
    } finally {
      setIsSearchingLocation(false);
    }
  };

  // OPTIMIZACIÓN COSTO CERO #2: Geocodificación Inversa Perezosa Nativa ($0 costo API)
  // Solo se traduce (lat, lng) a texto una sola vez al publicar la alerta usando el chip del SO
  const handleEmitNewAlert = async (
    newAlertData: Omit<AlertItem, 'id' | 'timestamp' | 'createdAtMs' | 'radiusMeters'>
  ) => {
    let resolvedAddress = 'Coordenadas registradas';

    try {
      const reverseResults = await Location.reverseGeocodeAsync({
        latitude: newAlertData.latitude,
        longitude: newAlertData.longitude,
      });

      if (reverseResults.length > 0) {
        const item = reverseResults[0];
        const parts = [item.street, item.streetNumber, item.district || item.subregion || item.city]
          .filter(Boolean);
        if (parts.length > 0) {
          resolvedAddress = parts.join(', ');
        }
      }
    } catch {
      // Fallback silencioso si no hay conexión para geocodificar
    }

    const createdAlert = RadarStore.addAlert({
      ...newAlertData,
      address: resolvedAddress,
      baseRadiusMeters: newAlertData.baseRadiusMeters || 1000,
      expansionIntervalMinutes: newAlertData.expansionIntervalMinutes || 5,
      metersPerExpansion: newAlertData.metersPerExpansion || 800,
      maxRadiusMeters: newAlertData.maxRadiusMeters || 20000,
      originalLatitude: newAlertData.latitude,
      originalLongitude: newAlertData.longitude,
      originalAddress: resolvedAddress,
    });

    setSelectedAlert(createdAlert);
    centerMapOnCoords(createdAlert.latitude, createdAlert.longitude);

    Alert.alert(
      '🚨 Alerta Registrada y Emitida',
      `Se ha fijado el lugar de extravío reportado por "${createdAlert.reportedBy}".\n\n📍 Dirección calculada ($0 costo): "${resolvedAddress}"\n\nRadio de búsqueda inicial: ${createdAlert.radiusMeters} metros (se expandirá con el tiempo para cubrir el movimiento).`
    );
  };

  // Calcular distancia entre usuario y la alerta seleccionada
  const distanceToSelectedAlert =
    userLocation && selectedAlert
      ? calculateDistanceMeters(
          userLocation.latitude,
          userLocation.longitude,
          selectedAlert.latitude,
          selectedAlert.longitude
        )
      : null;

  return (
    <View style={styles.container}>
      {/* 1. CONTENEDOR PADRE DEL MAPA CON FLEX: 1 */}
      <View style={styles.mapContainer}>
        <InteractiveRadarMap
          userLocation={userLocation}
          activeAlerts={activeAlerts}
          selectedAlert={selectedAlert}
          onSelectAlert={(alert) => {
            if (alert) {
              setSelectedAlert(alert);
              centerMapOnCoords(alert.latitude, alert.longitude);
            }
          }}
          onMapPress={(lat, lng) => {
            if (isRelocatingAlert && selectedAlert && isCurrentUserOwner(selectedAlert)) {
              RadarStore.updateAlertLocation(selectedAlert.id, lat, lng);
              setSelectedAlert({
                ...selectedAlert,
                latitude: lat,
                longitude: lng,
                originalLatitude: lat,
                originalLongitude: lng,
              });
              centerMapOnCoords(lat, lng);
              setIsRelocatingAlert(false);
              Alert.alert(
                '📍 Ubicación Actualizada',
                `Se movió el punto de búsqueda de "${selectedAlert.title}" al lugar que seleccionaste en el mapa.`
              );
            } else if (isPickLocationMode) {
              setPickedLocation({ latitude: lat, longitude: lng });
              centerMapOnCoords(lat, lng);
            }
          }}
          centerCoords={mapCenterCoords}
        />
      </View>

      {/* UI SUPERPUESTA (HUD) */}
      <SafeAreaView style={styles.hudOverlay} pointerEvents="box-none">
        {/* BARRA SUPERIOR DEL HUD: Estado del Radar y Métricas */}
        <View style={[styles.topBar, { paddingTop: Platform.OS === 'android' ? insets.top + 6 : 4 }]}>
          <View style={styles.topLeftControls}>
            <InteractivePressable
              style={styles.glassPillWrapper}
              onPress={() => router.replace('/dashboard')}
              activeScale={0.9}
              accessibilityLabel="Volver al panel principal">
              <BlurView intensity={65} tint="light" style={styles.topGlassPill}>
                <Ionicons name="arrow-back" size={16} color="#0B192C" />
                <Text style={styles.topGlassPillText}>Inicio</Text>
              </BlurView>
            </InteractivePressable>

            <View style={styles.glassPillWrapper}>
              <BlurView intensity={65} tint="light" style={styles.topGlassPill}>
                <PulseBeacon color="#FF6500" size={7} glowSize={12} />
                <Text style={styles.topGlassPillTextBold}>NOTAPPLONE • 1.0 km</Text>
              </BlurView>
            </View>
          </View>

          {/* Controles superiores identificados con texto claro */}
          <View style={styles.topRightControls}>
            <InteractivePressable
              style={styles.glassPillWrapper}
              onPress={handleCenterUser}
              activeScale={0.9}
              accessibilityLabel="Centrar en mi ubicación GPS">
              <BlurView intensity={65} tint="light" style={styles.topGlassPill}>
                <Ionicons name="locate" size={15} color="#0B192C" />
                <Text style={styles.topGlassPillText}>Mi GPS</Text>
              </BlurView>
            </InteractivePressable>

            <InteractivePressable
              style={styles.glassPillWrapper}
              onPress={() => setIsHamburgerMenuVisible(true)}
              activeScale={0.9}
              accessibilityLabel="Abrir menú de navegación">
              <BlurView intensity={65} tint="light" style={styles.topGlassPill}>
                <Ionicons name="menu" size={16} color="#0B192C" />
                <Text style={styles.topGlassPillText}>Menú</Text>
              </BlurView>
            </InteractivePressable>
          </View>
        </View>

        {/* BANNER TÁCTICO DE AVISTAMIENTOS EN VIVO: SÓLO APARECE AL DUEÑO DEL BIEN O ADMINISTRADOR */}
        {myPendingSightings.length > 0 && (
          <InteractivePressable
            style={styles.pendingSightingBanner}
            onPress={() => {
              const targetSighting = myPendingSightings[0];
              setSelectedSightingToValidate(targetSighting);
              const matchingAlert =
                activeAlerts.find((a) => a.id === targetSighting.alertId) || selectedAlert;
              if (matchingAlert) setSelectedAlert(matchingAlert);
              setIsValidationModalVisible(true);
            }}
            activeScale={0.97}
            activeTranslateY={2}
            feedbackMode="spring">
            <PulseBeacon color="#f59e0b" size={8} glowSize={16} />
            <View style={styles.sightingBannerTextCol}>
              <Text style={styles.sightingBannerTitle}>
                🔔 {myPendingSightings.length} AVISTAMIENTO EN VIVO RECIBIDO
              </Text>
              <Text style={styles.sightingBannerSub}>
                {myPendingSightings[0].reportedBy || 'Un vecino'} reportó foto en vivo con GPS. Toca para validar si es tu bien.
              </Text>
            </View>
            <View style={styles.sightingBannerActionBadge}>
              <Text style={styles.sightingBannerActionText}>Validar ➔</Text>
            </View>
          </InteractivePressable>
        )}

        {/* FEEDBACK PARA EL VECINO SOLIDARIO QUE TRANSMITIÓ UN REPORTE (P. EJ. VALERIA GÓMEZ) */}
        {myPendingSightings.length === 0 && myReportedPendingSightings.length > 0 && (
          <View style={styles.neighborReportedBanner}>
            <PulseBeacon color="#22c55e" size={8} glowSize={16} />
            <View style={styles.sightingBannerTextCol}>
              <Text style={styles.neighborReportedTitle}>
                ⏳ AVISTAMIENTO ENVIADO AL PROPIETARIO
              </Text>
              <Text style={styles.neighborReportedSub}>
                Tu foto con GPS fue enviada en vivo al propietario. Esperando su validación para actualizar el radar.
              </Text>
            </View>
            <View style={styles.neighborReportedBadge}>
              <Text style={styles.neighborReportedBadgeText}>Transmitido ✓</Text>
            </View>
          </View>
        )}

        {/* BARRA DE BÚSQUEDA MANUAL BAJO DEMANDA */}
        <View style={styles.searchBarWrapper}>
          <BlurView intensity={65} tint="light" style={styles.searchBarGlass}>
            <Ionicons name="search" size={17} color="#64748B" style={{ marginLeft: 6 }} />
            <TextInput
              style={styles.searchBarInput}
              placeholder="¿Buscar lugar o dirección? Ej: Calle 10..."
              placeholderTextColor="#64748B"
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleManualSearch}
              returnKeyType="search"
            />
            {isSearchingLocation ? (
              <ActivityIndicator size="small" color="#FF6500" style={styles.searchBarBtn} />
            ) : (
              <InteractivePressable
                style={styles.searchBarBtn}
                onPress={handleManualSearch}
                activeScale={0.92}>
                <Text style={styles.searchBarBtnText}>Buscar</Text>
              </InteractivePressable>
            )}
          </BlurView>
        </View>

        {/* ALERTA DE PERMISOS DENEGADOS (SI APLICA) */}
        {hasPermission === false && (
          <View style={styles.permissionWarning}>
            <Text style={styles.permissionText}>
              ⚠️ Permiso de ubicación no otorgado. Mostrando zona urbana de prueba.
            </Text>
          </View>
        )}

        {/* AVISO FLOTANTE DE MI UBICACIÓN CUANDO NO HAY ALERTAS ACTIVAS EN EL RADAR (CRISTAL ESMERILADO Y PILLS) */}
        {activeAlerts.length === 0 && (
          <View style={styles.myLocationWrapper}>
            <BlurView intensity={65} tint="light" style={styles.myLocationGlass}>
              <View style={styles.myLocationHeaderRow}>
                <View style={styles.myLocationPillRow}>
                  <PulseBeacon color="#16A34A" size={7} glowSize={14} />
                  <Text style={styles.myLocationBannerTitle}>📍 Mi Ubicación Segura</Text>
                </View>
                <View style={styles.gpsConnectedChip}>
                  <Text style={styles.gpsConnectedText}>🛰️ GPS Conectado</Text>
                </View>
              </View>

              {/* Pills amigables en vez de coordenadas crudas */}
              <View style={styles.friendlyChipsRow}>
                <View style={styles.friendlyChipSafe}>
                  <Ionicons name="shield-checkmark" size={12} color="#16A34A" />
                  <Text style={styles.friendlyChipSafeText}>Cuadrante Protegido</Text>
                </View>
                <View style={styles.friendlyChipRadius}>
                  <Ionicons name="radio" size={12} color="#FF6500" />
                  <Text style={styles.friendlyChipRadiusText}>NOTAPPLONE 1.0 km Activo</Text>
                </View>
              </View>

              <Text style={styles.myLocationStatusSub}>
                Sin alertas activas de robos o extravíos en tu cuadrante de 1 km.
              </Text>
            </BlurView>
          </View>
        )}

        {/* TARJETA INFORMATIVA FLOTANTE EN CRISTAL ESMERILADO (FROSTED GLASSMORPHISM) */}
        {selectedAlert && isAlertCardVisible && (
          <View style={styles.alertDetailWrapper}>
            <BlurView intensity={65} tint="light" style={styles.alertDetailGlass}>
              <View style={styles.alertDetailHeader}>
                <View style={styles.alertBadgeRow}>
                  <View
                    style={[
                      styles.criticalBadge,
                      selectedAlert.hasRelocatedBySighting && styles.relocatedCriticalBadge,
                    ]}>
                    <Text style={styles.criticalBadgeText}>
                      {selectedAlert.hasRelocatedBySighting
                        ? '🎯 NUEVO PUNTO'
                        : `🚨 BÚSQUEDA • ${(selectedAlert.radiusMeters / 1000).toFixed(1)} KM`}
                    </Text>
                  </View>
                  <View style={styles.timePill}>
                    <Text style={styles.timePillText}>{selectedAlert.timestamp}</Text>
                  </View>
                  {selectedAlert.hasGpsDevice && (
                    <View style={styles.gpsSatelliteLiveBadge}>
                      <PulseBeacon color="#16A34A" size={5} glowSize={10} />
                      <Text style={styles.gpsSatelliteLiveBadgeText}>
                        🛰️ {selectedAlert.gpsSpeedKmh || 0} km/h
                      </Text>
                    </View>
                  )}
                </View>
                <InteractivePressable
                  onPress={() => {
                    setSelectedAlert(null);
                    handledFocusAlertIdRef.current = params.focusAlertId || 'dismissed';
                  }}
                  hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                  style={styles.closeCardButton}
                  activeScale={0.88}
                  accessibilityLabel="Cerrar ventana de alerta">
                  <Text style={styles.closeCardText}>✕</Text>
                </InteractivePressable>
              </View>

              <Text style={styles.alertTitle}>{selectedAlert.title}</Text>
              <Text style={styles.alertDesc} numberOfLines={2}>
                {selectedAlert.description}
              </Text>

              {/* AVISO DESTACADO DE AVISTAMIENTO DENTRO DE LA TARJETA */}
              {pendingSightingsForThisAlert.length > 0 && isCurrentUserOwner(selectedAlert) && (
                <InteractivePressable
                  style={styles.cardValidationHighlight}
                  onPress={() => {
                    setSelectedSightingToValidate(pendingSightingsForThisAlert[0]);
                    setIsValidationModalVisible(true);
                  }}
                  activeScale={0.97}
                  activeTranslateY={2}
                  feedbackMode="spring">
                  <PulseBeacon color="#f59e0b" size={7} glowSize={14} />
                  <View style={styles.cardValidationTextCol}>
                    <Text style={styles.cardValidationHighlightTitle}>
                      🔔 {pendingSightingsForThisAlert.length} AVISTAMIENTO EN VIVO RECIBIDO
                    </Text>
                    <Text style={styles.cardValidationHighlightSub}>
                      {pendingSightingsForThisAlert[0].reportedBy || 'Un vecino'} reportó foto con GPS. Toca para validar.
                    </Text>
                  </View>
                  <View style={styles.cardValidationHighlightBadge}>
                    <Text style={styles.cardValidationHighlightBadgeText}>Validar Ahora ➔</Text>
                  </View>
                </InteractivePressable>
              )}

              {/* SECCIÓN DE RADIO DINÁMICO EXPANSIVO (SOLO PARA EL PROPIETARIO DE LA ALERTA) */}
              {isCurrentUserOwner(selectedAlert) && (
                <View style={styles.expansionSoftCard}>
                  <View style={styles.expansionPillsRow}>
                    <View style={styles.radiusPill}>
                      <Text style={styles.radiusPillText}>
                        📡 Radio: {(selectedAlert.radiusMeters / 1000).toFixed(1)} km
                      </Text>
                    </View>
                    {selectedAlert.expansionIntervalMinutes > 0 && (
                      <View style={styles.expansionStepPill}>
                        <Text style={styles.expansionStepPillText}>
                          ⚡ +{selectedAlert.metersPerExpansion}m / {selectedAlert.expansionIntervalMinutes}m
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.expansionSubtitle}>
                    {selectedAlert.expansionIntervalMinutes > 0
                      ? `El radio de auxilio se amplía +${selectedAlert.metersPerExpansion}m para avisar a más cuadrantes.`
                      : 'Radio fijo comunitario de auxilio vecinal.'}
                  </Text>

                  {/* Botones de acción táctica para el dueño */}
                  <View style={styles.expansionTestButtonsRow}>
                    <InteractivePressable
                      style={styles.testAdvanceBtn}
                      onPress={() => {
                        const updated = RadarStore.expandAlertRadius(selectedAlert.id, 150);
                        if (updated) {
                          setSelectedAlert(updated);
                          Alert.alert(
                            '📡 Área de Búsqueda Ampliada',
                            `Se amplió el radio de cobertura +150 metros (nuevo radio: ${(updated.radiusMeters / 1000).toFixed(2)} km) para avisar a más vecinos en el sector.`
                          );
                        }
                      }}
                      activeScale={0.93}
                      accessibilityLabel="Ampliar 150 metros el área de búsqueda">
                      <Ionicons name="radio-outline" size={14} color="#0B192C" />
                      <Text style={styles.testAdvanceBtnText}>📡 Ampliar +150m</Text>
                    </InteractivePressable>

                    {pendingSightingsForThisAlert.length > 0 && (
                      <InteractivePressable
                        style={[styles.testAdvanceBtn, styles.ownerValidateHighlightBtn]}
                        onPress={() => {
                          setSelectedSightingToValidate(pendingSightingsForThisAlert[0]);
                          setIsValidationModalVisible(true);
                        }}
                        activeScale={0.93}
                        accessibilityLabel="Validar avistamientos pendientes">
                        <Ionicons name="notifications" size={14} color="#FF6500" />
                        <Text style={[styles.testSightingBtnText, styles.ownerValidateHighlightText]}>
                          Validar ({pendingSightingsForThisAlert.length})
                        </Text>
                      </InteractivePressable>
                    )}
                  </View>
                </View>
              )}

              {/* ETIQUETA CLARA DE PROPIEDAD: DUEÑO VS VECINO */}
              <View style={isCurrentUserOwner(selectedAlert) ? styles.ownerBadgeBox : styles.neighborBadgeBox}>
                <Text style={isCurrentUserOwner(selectedAlert) ? styles.ownerBadgeText : styles.neighborBadgeText}>
                  {isCurrentUserOwner(selectedAlert)
                    ? '🛡️ Eres el Propietario de este bien (Autorizado para validar avistamientos)'
                    : `👁️ Vecino Solidario: Este bien pertenece a ${selectedAlert.reportedBy || 'Carlos Mendoza'}`}
                </Text>
              </View>

              {/* AVISO DE REUBICACIÓN SI HUBO AVISTAMIENTO CONFIRMADO */}
              {selectedAlert.hasRelocatedBySighting && (
                <View style={styles.relocatedNoticeBox}>
                  <Text style={styles.relocatedNoticeTitle}>
                    🎯 RADAR REUBICADO POR AVISTAMIENTO CONFIRMADO
                  </Text>
                  <Text style={styles.relocatedNoticeSub}>
                    Nuevo punto fijado a las {selectedAlert.relocatedAt}. Trayectoria desde el lugar de la pérdida marcada en el mapa.
                  </Text>
                </View>
              )}

              {/* Metadata del usuario que reportó y distancia */}
              <View style={styles.reporterInfoRow}>
                <View style={styles.reporterTag}>
                  <Text style={styles.reporterLabel}>Reportado por:</Text>
                  <Text style={styles.reporterName}>
                    👤 {selectedAlert.reportedBy || 'Usuario Comunitario'}
                  </Text>
                </View>

                {distanceToSelectedAlert !== null && (
                  <View style={styles.distanceTag}>
                    <Text style={styles.distanceLabel}>Distancia:</Text>
                    <Text style={styles.distanceValue}>
                      📏{' '}
                      {distanceToSelectedAlert < 1000
                        ? `${distanceToSelectedAlert} m`
                        : `${(distanceToSelectedAlert / 1000).toFixed(1)} km`}
                    </Text>
                  </View>
                )}
              </View>

              {/* Dirección de referencia guardada */}
              {selectedAlert.address && (
                <View style={styles.alertAddressBox}>
                  <Text style={styles.alertAddressLabel}>
                    {selectedAlert.hasRelocatedBySighting ? 'NUEVA UBICACIÓN CONFIRMADA' : 'DIRECCIÓN GUARDADA'}
                  </Text>
                  <Text style={styles.alertAddressText} numberOfLines={1}>
                    📍 {selectedAlert.address}
                  </Text>
                </View>
              )}

              {/* Botón para abrir la Ficha Completa del Objeto */}
              <InteractivePressable
                style={styles.cardDetailButton}
                onPress={() => setIsAssetDetailVisible(true)}
                activeScale={0.96}
                activeTranslateY={1.5}
                feedbackMode="spring">
                <Ionicons name="document-text" size={16} color="#FFFFFF" />
                <Text style={styles.cardDetailButtonText}>
                  Ver Ficha Completa, Foto y Señas
                </Text>
              </InteractivePressable>

              {/* BOTÓN PROPIETARIO / ADMIN: RECUPERADO Y CALIFICAR AYUDAS */}
              {(isCurrentUserOwner(selectedAlert) || authState.role === 'admin') && (
                <InteractivePressable
                  style={styles.resolveWithRatingBtn}
                  onPress={() => setAlertToRateAndClose(selectedAlert)}
                  activeScale={0.96}
                  activeTranslateY={1.5}
                  feedbackMode="spring">
                  <Ionicons name="ribbon" size={16} color="#FFFFFF" />
                  <Text style={styles.resolveWithRatingBtnText}>
                    Marcar Recuperado y Calificar Ayudas
                  </Text>
                </InteractivePressable>
              )}

              {/* BOTÓN EXCLUSIVO ADMIN: CANCELAR O RESOLVER ALERTA EN RADAR */}
              {authState.role === 'admin' && (
                <InteractivePressable
                  style={styles.adminCancelCardBtn}
                  onPress={() => {
                    Alert.alert(
                      '🛑 Cancelar Alerta en Radar (Modo Admin)',
                      `¿Deseas dar por finalizada la alerta de "${selectedAlert.title}" en el radar?`,
                      [
                        { text: 'Volver', style: 'cancel' },
                        {
                          text: '✅ Objeto Recuperado',
                          onPress: () => {
                            RadarStore.cancelAlert(selectedAlert.id, 'Recuperado con éxito');
                            setIsAlertCardVisible(false);
                            Alert.alert('Alerta Finalizada', `Se dio por resuelta la alerta de "${selectedAlert.title}".`);
                          },
                        },
                        {
                          text: '⚠️ Falsa Alarma',
                          style: 'destructive',
                          onPress: () => {
                            RadarStore.cancelAlert(selectedAlert.id, 'Falsa alarma');
                            setIsAlertCardVisible(false);
                            Alert.alert('Alerta Retirada', 'La alerta fue retirada del radar.');
                          },
                        },
                      ]
                    );
                  }}
                  activeScale={0.96}
                  activeTranslateY={1.5}>
                  <Text style={styles.adminCancelCardBtnText}>
                    🛑 Administrador: Cancelar / Resolver Alerta
                  </Text>
                </InteractivePressable>
              )}

              {/* Accesos rápidos de enfoque */}
              <View style={styles.cardActionsRow}>
                <InteractivePressable
                  style={styles.cardActionButton}
                  onPress={() => handleCenterAlert(selectedAlert)}
                  activeScale={0.94}
                  activeTranslateY={1.5}
                  accessibilityLabel="Ver lugar donde ocurrió el extravío en el mapa">
                  <Ionicons name="navigate-circle" size={16} color="#FF6500" />
                  <Text style={styles.cardActionText}>Lugar del Hecho</Text>
                </InteractivePressable>

                <InteractivePressable
                  style={[styles.cardActionButton, styles.cardActionSecondary]}
                  onPress={handleCenterUser}
                  activeScale={0.94}
                  activeTranslateY={1.5}
                  accessibilityLabel="Ir a mi ubicación actual en el mapa">
                  <Ionicons name="locate" size={16} color="#0B192C" />
                  <Text style={[styles.cardActionText, styles.cardActionTextSecondary]}>Mi Ubicación</Text>
                </InteractivePressable>
              </View>
            </BlurView>
          </View>
        )}

        {/* BOTÓN FLOTANTE PARA ABRIR TARJETA SI ESTÁ CERRADA */}
        {!isAlertCardVisible && selectedAlert && (
          <InteractivePressable
            style={styles.reopenAlertWrapper}
            onPress={() => setIsAlertCardVisible(true)}
            activeScale={0.95}
            activeTranslateY={2}
            feedbackMode="spring"
            accessibilityLabel="Abrir tarjeta de información">
            <BlurView intensity={65} tint="light" style={styles.reopenAlertGlass}>
              <PulseBeacon color="#FF6500" size={7} glowSize={14} />
              <Text style={styles.reopenAlertText} numberOfLines={1}>
                {selectedAlert.type === 'pet' ? '🐶' : '🚗'} {selectedAlert.title}
              </Text>
              <View style={styles.reopenAlertBadge}>
                <Text style={styles.reopenAlertBadgeText}>Abrir Tarjeta ➔</Text>
              </View>
            </BlurView>
          </InteractivePressable>
        )}

        {/* ESPACIADOR FLEXIBLE */}
        <View style={styles.spacer} pointerEvents="none" />

        {/* INDICADOR DE CARGA INICIAL */}
        {isLoadingLocation && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator size="small" color="#FF6500" />
            <Text style={styles.loadingText}>Sincronizando coordenadas satelitales...</Text>
          </View>
        )}

        {/* PANEL DE SELECCIÓN DE UBICACIÓN (MODO PICK LOCATION) */}
        {isPickLocationMode && (
          <View style={styles.pickLocationPanel}>
            <View style={styles.pickLocationHeader}>
              <Text style={styles.pickLocationTitle}>🗺️ Elegir Ubicación de la Alerta</Text>
              <Text style={styles.pickLocationSub}>
                Busca una dirección o mueve el mapa. Luego toca &quot;Emitir Aquí&quot;.
              </Text>
            </View>
            {pickedLocation && (
              <View style={styles.pickLocationCoords}>
                <Text style={styles.pickLocationCoordsText}>
                  📍 {pickedLocation.latitude.toFixed(4)}, {pickedLocation.longitude.toFixed(4)}
                </Text>
              </View>
            )}
            <View style={styles.pickLocationActions}>
              <InteractivePressable
                style={styles.pickLocationCancelBtn}
                onPress={() => {
                  setIsPickLocationMode(false);
                  setPickAssetId(null);
                  setPickedLocation(null);
                  router.back();
                }}
                activeScale={0.95}>
                <Text style={styles.pickLocationCancelText}>Cancelar</Text>
              </InteractivePressable>
              <InteractivePressable
                style={[styles.pickLocationConfirmBtn, (!pickedLocation || isEmittingAtPicked) && styles.pickLocationConfirmBtnDisabled]}
                onPress={handleEmitAtPickedLocation}
                disabled={!pickedLocation || isEmittingAtPicked}
                activeScale={0.95}>
                <Text style={styles.pickLocationConfirmText}>
                  {isEmittingAtPicked ? 'Transmitiendo...' : '🚨 Emitir Alerta Aquí'}
                </Text>
              </InteractivePressable>
            </View>
          </View>
        )}

        {/* BOTÓN FLOTANTE ÚNICO (FAB) TIPO CRISTAL: Solo "Vi algo - Reportar foto GPS" */}
        <View style={[styles.fabContainerWrapper, { bottom: Math.max(insets.bottom, 24) }]}>
          <BlurView intensity={65} tint="light" style={styles.fabGlassBar}>
            {selectedAlert && isCurrentUserOwner(selectedAlert) ? (
              <InteractivePressable
                style={[styles.fabButton, isRelocatingAlert ? styles.fabRed : styles.fabAmber]}
                onPress={() => {
                  if (isRelocatingAlert) {
                    setIsRelocatingAlert(false);
                  } else {
                    setIsAlertCardVisible(false);
                    setIsRelocatingAlert(true);
                    Alert.alert(
                      '📍 Cambiar Ubicación en el Mapa',
                      'Navega libremente por el mapa y toca el punto exacto donde se extravió o robó tu pertenencia para mover la alerta allí.'
                    );
                  }
                }}
                activeScale={0.94}
                activeTranslateY={2}
                feedbackMode="spring"
                accessibilityRole="button"
                accessibilityLabel="Cambiar la ubicación de la alerta en el mapa">
                <View style={styles.fabContent}>
                  <View style={styles.fabIconCircleBlue}>
                    <Ionicons
                      name={isRelocatingAlert ? 'close' : 'location'}
                      size={20}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={styles.fabTextWrapper}>
                    <Text style={styles.fabTitle}>
                      {isRelocatingAlert
                        ? 'Toca el mapa (o cancelar)'
                        : 'Emitir alerta en otra posición'}
                    </Text>
                    <Text style={styles.fabSubtitle}>
                      {isRelocatingAlert
                        ? 'Pulsa en el punto exacto donde se perdió'
                        : 'Navega y selecciona otro punto en el mapa'}
                    </Text>
                  </View>
                </View>
              </InteractivePressable>
            ) : (
              <InteractivePressable
                style={[styles.fabButton, styles.fabBlue]}
                onPress={() => {
                  if (selectedAlert) {
                    router.push({
                      pathname: '/camara',
                      params: { alertId: selectedAlert.id, title: selectedAlert.title },
                    });
                  } else {
                    router.push('/camara');
                  }
                }}
                activeScale={0.94}
                activeTranslateY={2}
                feedbackMode="spring"
                accessibilityRole="button"
                accessibilityLabel="Vi algo, abrir cámara en tiempo real">
                <View style={styles.fabContent}>
                  <View style={styles.fabIconCircleBlue}>
                    <Ionicons name="camera" size={20} color="#FFFFFF" />
                  </View>
                  <View style={styles.fabTextWrapper}>
                    <Text style={styles.fabTitle}>Vi algo</Text>
                    <Text style={styles.fabSubtitle}>Reportar foto GPS en tiempo real</Text>
                  </View>
                </View>
              </InteractivePressable>
            )}
          </BlurView>
        </View>
      </SafeAreaView>

      {/* MODAL PARA EMITIR NUEVA ALERTA */}
      <AlertModal
        visible={isAlertModalVisible}
        onClose={() => setIsAlertModalVisible(false)}
        onSubmit={handleEmitNewAlert}
        currentCoords={userLocation}
      />

      {/* MODAL DE DIAGNÓSTICO EN VIVO DE GOOGLE MAPS Y ERROR 403 */}
      <GoogleMapsDiagnosticModal
        visible={isDiagnosticVisible}
        onClose={() => setIsDiagnosticVisible(false)}
        apiKey={GOOGLE_MAPS_API_KEY}
        tileFallbackActive={useTileFallback}
        onToggleTileFallback={(active) => setUseTileFallback(active)}
      />

      {/* MODAL DE FICHA TÉCNICA Y SEÑAS PARTICULARES DEL OBJETO/MASCOTA */}
      <AssetDetailModal
        visible={isAssetDetailVisible}
        alert={selectedAlert}
        onClose={() => setIsAssetDetailVisible(false)}
        onCenterMap={() => {
          if (selectedAlert) {
            centerMapOnCoords(selectedAlert.latitude, selectedAlert.longitude);
          }
        }}
        distanceMeters={distanceToSelectedAlert}
      />

      {/* MODAL DE VALIDACIÓN PRIVADA DE AVISTAMIENTOS POR EL DUEÑO */}
      <OwnerSightingValidationModal
        visible={isValidationModalVisible}
        sighting={selectedSightingToValidate}
        alert={
          selectedSightingToValidate
            ? activeAlerts.find((a) => a.id === selectedSightingToValidate.alertId) || selectedAlert
            : selectedAlert
        }
        onClose={() => {
          setIsValidationModalVisible(false);
          setSelectedSightingToValidate(null);
        }}
        onSightingConfirmed={(relocatedAlert) => {
          setSelectedAlert(relocatedAlert);
          centerMapOnCoords(relocatedAlert.latitude, relocatedAlert.longitude);
        }}
      />

      {/* MENÚ HAMBURGUESA DESPLEGABLE */}
      <HamburgerMenuModal
        visible={isHamburgerMenuVisible}
        onClose={() => setIsHamburgerMenuVisible(false)}
        currentUser={authState.user}
        currentRole={authState.role}
        onOpenDiagnostics={() => setIsDiagnosticVisible(true)}
        onCenterUser={handleCenterUser}
        onChangeRole={() => {
          if (authState.role === 'admin') {
            router.push('/(admin)/dashboard' as any);
          } else {
            router.push('/completar-perfil' as any);
          }
        }}
      />

      {/* MODAL DE DIVULGACIÓN DESTACADA DE UBICACIÓN (GOOGLE PLAY LOCATION POLICY) */}
      <Modal
        visible={showLocationDisclosure}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowLocationDisclosure(false);
          setHasPermission(false);
        }}>
        <View style={styles.disclosureBackdrop}>
          <View style={styles.disclosureCard}>
            <View style={styles.disclosureIconCircle}>
              <Ionicons name="location" size={28} color="#FF6500" />
            </View>
            <Text style={styles.disclosureTitle}>Uso de tu Ubicación en NOTAPPLONE</Text>
            <Text style={styles.disclosureBody}>
              NOTAPPLONE recolecta datos de ubicación precisa para activar las funciones esenciales de seguridad vecinal:
            </Text>
            <View style={styles.disclosureBullets}>
              <Text style={styles.disclosureBullet}>
                • Centrar el mapa en tu posición y mostrarte alertas activas cercanas.
              </Text>
              <Text style={styles.disclosureBullet}>
                • Enviarte notificaciones de emergencia cuando se pierda una mascota o vehículo a menos de 1 km de tu sector.
              </Text>
              <Text style={styles.disclosureBullet}>
                • Adjuntar coordenadas reales a las fotos en vivo de avistamientos que decidas reportar.
              </Text>
            </View>
            <Text style={styles.disclosurePrivacyNote}>
              Tu ubicación nunca se vende a terceros ni se muestra públicamente a otros usuarios.
            </Text>
            <View style={styles.disclosureActions}>
              <InteractivePressable
                style={styles.disclosureBtnSecondary}
                onPress={() => {
                  setShowLocationDisclosure(false);
                  setHasPermission(false);
                }}
                activeScale={0.96}>
                <Text style={styles.disclosureBtnSecondaryText}>Ahora no</Text>
              </InteractivePressable>
              <InteractivePressable
                style={styles.disclosureBtnPrimary}
                onPress={handleAcceptLocationDisclosure}
                activeScale={0.96}
                feedbackMode="spring">
                <Text style={styles.disclosureBtnPrimaryText}>Continuar y Activar GPS</Text>
              </InteractivePressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE CALIFICACIÓN DE AYUDAS CIUDADANAS AL CERRAR ALERTA */}
      <RateHelpersModal
        visible={!!alertToRateAndClose}
        alert={alertToRateAndClose}
        onClose={() => setAlertToRateAndClose(null)}
        onAlertClosedAndRated={(alertId, ratedCount) => {
          setIsAlertCardVisible(false);
          Alert.alert(
            '🎉 Alerta Cerrada con Éxito',
            `Se han otorgado las calificaciones a los ${ratedCount} vecinos que te ayudaron. ¡Comunidad protegida!`
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#F8FAFC',
  },
  mapContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  hudOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  topLeftControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topRightControls: {
    flexDirection: 'row',
    gap: 8,
  },
  glassPillWrapper: {
    borderRadius: 999,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  topGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 11,
    overflow: 'hidden',
  },
  topGlassPillText: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
  },
  topGlassPillTextBold: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '900',
  },
  roleSwitcherRow: {
    marginHorizontal: 16,
    marginTop: 6,
  },
  roleSwitcherWrapper: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  roleSwitcherGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.76)',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    gap: 10,
    overflow: 'hidden',
  },
  roleSwitcherEmojiCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleSwitcherEmoji: {
    fontSize: 18,
  },
  roleSwitcherTextCol: {
    flex: 1,
  },
  roleSwitcherLabel: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  roleSwitcherLabelAdmin: {
    color: '#FF6500',
  },
  roleSwitcherSub: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  roleSwitchBadge: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  roleSwitchBadgeText: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '900',
  },
  resolveWithRatingBtn: {
    backgroundColor: '#16A34A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    paddingVertical: 12,
    marginTop: 8,
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  resolveWithRatingBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  adminCancelCardBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  adminCancelCardBtnText: {
    color: '#DC2626',
    fontSize: 11.5,
    fontWeight: '800',
  },
  debugPillBanner: {
    alignSelf: 'center',
    marginHorizontal: 16,
    marginTop: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  debugPillBannerActive: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  debugPillText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  pendingSightingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  pulseDotAmber: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F59E0B',
  },
  sightingBannerTextCol: {
    flex: 1,
  },
  sightingBannerTitle: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  sightingBannerSub: {
    color: '#78350F',
    fontSize: 11,
    marginTop: 1,
    lineHeight: 15,
  },
  sightingBannerActionBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sightingBannerActionText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  neighborReportedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  pulseDotGreen: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16A34A',
  },
  neighborReportedTitle: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  neighborReportedSub: {
    color: '#166534',
    fontSize: 11,
    marginTop: 1,
    lineHeight: 15,
  },
  neighborReportedBadge: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  neighborReportedBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  cardValidationHighlight: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    gap: 10,
  },
  cardValidationTextCol: {
    flex: 1,
  },
  cardValidationHighlightTitle: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  cardValidationHighlightSub: {
    color: '#78350F',
    fontSize: 10.5,
    marginTop: 1,
    lineHeight: 14,
  },
  cardValidationHighlightBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cardValidationHighlightBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
  },
  searchBarWrapper: {
    marginHorizontal: 16,
    marginTop: 6,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  searchBarGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  searchBarInput: {
    flex: 1,
    color: '#0B192C',
    fontSize: 13,
    paddingVertical: 6,
  },
  searchBarBtn: {
    backgroundColor: '#0B192C',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchBarBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  permissionWarning: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    marginHorizontal: 16,
    marginTop: 8,
    padding: 10,
    borderRadius: 16,
    alignItems: 'center',
  },
  permissionText: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  myLocationWrapper: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  myLocationGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.75)',
    borderRadius: 24,
    padding: 14,
    overflow: 'hidden',
  },
  myLocationHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  myLocationPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  myLocationBannerTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '900',
  },
  myLocationBannerSub: {
    color: '#64748B',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  myLocationStatusSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 6,
    lineHeight: 15,
  },
  gpsConnectedChip: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gpsConnectedText: {
    color: '#16A34A',
    fontSize: 10,
    fontWeight: '800',
  },
  friendlyChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  friendlyChipSafe: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  friendlyChipSafeText: {
    color: '#15803D',
    fontSize: 10.5,
    fontWeight: '700',
  },
  friendlyChipRadius: {
    backgroundColor: '#FFF0E6',
    borderColor: '#FFD7BE',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  friendlyChipRadiusText: {
    color: '#C2410C',
    fontSize: 10.5,
    fontWeight: '700',
  },
  friendlyChipText: {
    color: '#0B192C',
    fontSize: 10.5,
    fontWeight: '700',
  },
  alertDetailWrapper: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  alertDetailGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.75)',
    borderRadius: 24,
    padding: 16,
    overflow: 'hidden',
  },
  alertDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  alertBadgeRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  criticalBadge: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  relocatedCriticalBadge: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  criticalBadgeText: {
    color: '#DC2626',
    fontSize: 10.5,
    fontWeight: '900',
  },
  timePill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  timePillText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  gpsSatelliteLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  gpsSatelliteLiveBadgeText: {
    color: '#166534',
    fontSize: 10,
    fontWeight: '900',
  },
  closeCardButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  closeCardText: {
    color: '#0B192C',
    fontSize: 17,
    fontWeight: '900',
  },
  alertTitle: {
    color: '#0B192C',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 4,
    marginBottom: 4,
  },
  alertDesc: {
    color: '#475569',
    fontSize: 12.5,
    lineHeight: 17,
  },
  expansionSoftCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 12,
    marginTop: 10,
  },
  expansionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expansionTitle: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  expansionVal: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '900',
  },
  expansionSubtitle: {
    color: '#78350F',
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 2,
  },
  expansionPillsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  radiusPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  radiusPillText: {
    color: '#B45309',
    fontSize: 10,
    fontWeight: '800',
  },
  expansionStepPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  expansionStepText: {
    color: '#78350F',
    fontSize: 10,
    fontWeight: '700',
  },
  expansionStepPillText: {
    color: '#78350F',
    fontSize: 10,
    fontWeight: '700',
  },
  expansionTestButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  testAdvanceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  testAdvanceBtnText: {
    color: '#1D4ED8',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  testSightingBtn: {
    backgroundColor: '#FFF0E6',
    borderColor: '#FFD7BE',
  },
  testSightingBtnText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  ownerValidateHighlightBtn: {
    backgroundColor: '#FFF0E6',
    borderColor: '#FF6500',
    borderWidth: 1.5,
  },
  ownerValidateHighlightText: {
    color: '#FF6500',
    fontWeight: '900',
  },
  neighborReportBtn: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  neighborReportBtnText: {
    color: '#1D4ED8',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  ownerBadgeBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  ownerBadgeText: {
    color: '#1E40AF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  neighborBadgeBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  neighborBadgeText: {
    color: '#475569',
    fontSize: 10.5,
    fontWeight: '600',
  },
  relocatedNoticeBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  relocatedNoticeTitle: {
    color: '#16A34A',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  relocatedNoticeSub: {
    color: '#166534',
    fontSize: 10,
    marginTop: 2,
    lineHeight: 14,
  },
  reporterInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  reporterTag: {
    flex: 1,
  },
  reporterLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
  },
  reporterName: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  distanceTag: {
    alignItems: 'flex-end',
  },
  distanceLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
  },
  distanceValue: {
    color: '#FF6500',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 2,
  },
  alertAddressBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  alertAddressLabel: {
    color: '#64748B',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  alertAddressText: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  cardDetailButton: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  cardDetailButtonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  cardActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  cardActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  cardActionSecondary: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  cardActionText: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  cardActionTextSecondary: {
    color: '#0B192C',
  },
  reopenAlertWrapper: {
    marginHorizontal: 20,
    marginBottom: 8,
    borderRadius: 999,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  reopenAlertGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.75)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 8,
    overflow: 'hidden',
  },
  reopenAlertText: {
    flex: 1,
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
  },
  reopenAlertBadge: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  reopenAlertBadgeText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
  },
  spacer: {
    flex: 1,
  },
  loadingBanner: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 12,
    gap: 8,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  loadingText: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
  },
  fabContainerWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 32,
    overflow: 'hidden',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 10,
    zIndex: 999,
  },
  fabGlassBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 32,
    padding: 8,
    gap: 10,
    overflow: 'hidden',
  },
  fabButton: {
    flex: 1,
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  fabBlue: {
    backgroundColor: '#0B192C',
    shadowColor: '#0B192C',
  },
  fabAmber: {
    backgroundColor: '#FF6500',
    shadowColor: '#FF6500',
  },
  fabRed: {
    backgroundColor: '#DC2626',
    shadowColor: '#DC2626',
  },
  fabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fabIconCircleBlue: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabIconCircleAmber: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabIconCircleRed: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabTextWrapper: {
    flex: 1,
  },
  fabTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  fabSubtitle: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  pickLocationPanel: {
    position: 'absolute',
    bottom: 100,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  pickLocationHeader: {
    marginBottom: 12,
  },
  pickLocationTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0B192C',
    marginBottom: 4,
  },
  pickLocationSub: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  pickLocationCoords: {
    backgroundColor: '#FFF0E6',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
    alignItems: 'center',
  },
  pickLocationCoordsText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FF6500',
  },
  pickLocationActions: {
    flexDirection: 'row',
    gap: 10,
  },
  pickLocationCancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  pickLocationCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  pickLocationConfirmBtn: {
    flex: 2,
    backgroundColor: '#FF6500',
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  pickLocationConfirmBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  pickLocationConfirmText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disclosureBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  disclosureCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 22,
    gap: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  disclosureIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  disclosureTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  disclosureBody: {
    color: '#475569',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  disclosureBullets: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  disclosureBullet: {
    color: '#0B192C',
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  disclosurePrivacyNote: {
    color: '#64748B',
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 16,
  },
  disclosureActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  disclosureBtnSecondary: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclosureBtnSecondaryText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '800',
  },
  disclosureBtnPrimary: {
    flex: 2,
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclosureBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
});
