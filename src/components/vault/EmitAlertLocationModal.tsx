import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Platform,
} from 'react-native';
import MapView, { Marker, MapPressEvent, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

import { RegisteredAsset } from '@/types/vault';
import { RadarStore, EXPANSION_PROFILES } from '@/services/radar-store';
import { InteractivePressable } from '@/components/ui/InteractivePressable';

interface EmitAlertLocationModalProps {
  visible: boolean;
  asset: RegisteredAsset | null;
  ownerId: string;
  onClose: () => void;
  onAlertEmitted: () => void;
}

export function EmitAlertLocationModal({
  visible,
  asset,
  ownerId,
  onClose,
  onAlertEmitted,
}: EmitAlertLocationModalProps) {
  const [step, setStep] = useState<'choose' | 'map_picker'>('choose');
  const [isLocating, setIsLocating] = useState(false);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCoords, setSelectedCoords] = useState<{ latitude: number; longitude: number } | null>(
    null
  );
  const [mapRegion, setMapRegion] = useState<Region>({
    latitude: 4.7049,
    longitude: -74.1155,
    latitudeDelta: 0.015,
    longitudeDelta: 0.015,
  });

  const handleCloseModal = () => {
    setStep('choose');
    setSearchQuery('');
    setSelectedCoords(null);
    setIsLocating(false);
    onClose();
  };

  if (!asset) return null;

  const hasValidSinoTrackCoords = Boolean(
    asset.hasGpsDevice &&
      typeof asset.gpsLastLat === 'number' &&
      typeof asset.gpsLastLng === 'number' &&
      asset.gpsLastLat !== 0 &&
      asset.gpsLastLng !== 0
  );

  const emitAlertAt = (
    latitude: number,
    longitude: number,
    addressLabel: string
  ) => {
    const profile = EXPANSION_PROFILES[asset.type] || EXPANSION_PROFILES.vehicle;
    RadarStore.addAlert({
      type: asset.type,
      title: asset.identifier,
      identifier: asset.identifier,
      ownerId: asset.ownerId || ownerId,
      description: asset.features,
      latitude,
      longitude,
      address: addressLabel,
      originalAddress: addressLabel,
      baseRadiusMeters: profile.baseRadius,
      expansionIntervalMinutes: profile.intervalMin,
      metersPerExpansion: profile.metersPerStep,
      maxRadiusMeters: profile.maxRadius,
      originalLatitude: latitude,
      originalLongitude: longitude,
      urgency: 'critical',
      reportedBy: `${asset.ownerName} (Dueño Verificado)`,
      brandOrBreed: asset.brandOrBreed,
      color: asset.color,
      features: asset.features,
      distinctiveMarkPhotoUri: asset.distinctiveMarkPhotoUri,
      photoUri: asset.photoUri,
      galleryPhotos: asset.galleryPhotos,
      hasGpsDevice: asset.hasGpsDevice,
      gpsImei: asset.gpsImei,
      gpsModel: asset.gpsModel,
      gpsSpeedKmh: asset.gpsSpeedKmh,
      gpsBatteryLevel: asset.gpsBatteryLevel,
      gpsIsConnected: asset.gpsIsConnected,
    });

    handleCloseModal();
    Alert.alert(
      '🚨 Alerta Transmitida',
      `Se activó el radar de búsqueda hiperlocal para "${asset.identifier}" en ${addressLabel}.`
    );
    onAlertEmitted();
  };

  const getPhoneCurrentPosition = async (): Promise<{ latitude: number; longitude: number } | null> => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permiso de Ubicación Requerido',
        'Activa el permiso de GPS en tu celular para emitir la alerta desde tu ubicación actual, o elige el punto manualmente en el mapa.'
      );
      return null;
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    };
  };

  const handleUseCurrentPhoneLocation = async () => {
    setIsLocating(true);
    try {
      const coords = await getPhoneCurrentPosition();
      if (!coords) return;

      let label = `Ubicación actual (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
      try {
        const rev = await Location.reverseGeocodeAsync(coords);
        if (rev && rev[0]) {
          const r = rev[0];
          const street = [r.street, r.streetNumber].filter(Boolean).join(' ');
          const district = r.district || r.subregion || r.city;
          const composed = [street, district].filter(Boolean).join(', ');
          if (composed) label = composed;
        }
      } catch {
        // Usar coordenadas como etiqueta si falla geocodificación inversa
      }

      emitAlertAt(coords.latitude, coords.longitude, label);
    } catch {
      Alert.alert(
        'No se pudo obtener el GPS',
        'Verifica que la ubicación del celular esté encendida o selecciona el punto en el mapa.'
      );
    } finally {
      setIsLocating(false);
    }
  };

  const handleOpenMapPicker = async () => {
    setIsLocating(true);
    try {
      const coords = await getPhoneCurrentPosition();
      if (coords) {
        setMapRegion({
          latitude: coords.latitude,
          longitude: coords.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        });
        setSelectedCoords(coords);
      }
    } catch {
      // Abrir mapa en vista por defecto si no responde GPS
    } finally {
      setIsLocating(false);
      setStep('map_picker');
    }
  };

  const handleSearchAddress = async () => {
    const query = searchQuery.trim();
    if (!query) return;
    setIsSearchingAddress(true);
    try {
      const results = await Location.geocodeAsync(query);
      if (results && results.length > 0) {
        const { latitude, longitude } = results[0];
        setMapRegion({
          latitude,
          longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
        setSelectedCoords({ latitude, longitude });
      } else {
        Alert.alert(
          'Dirección no encontrada',
          'No encontramos esa dirección. Intenta añadir la ciudad (ej. "Calle 80, Bogotá") o toca directamente en el mapa.'
        );
      }
    } catch {
      Alert.alert('Error al buscar', 'Toca directamente el punto exacto en el mapa.');
    } finally {
      setIsSearchingAddress(false);
    }
  };

  const handleMapPress = (e: MapPressEvent) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setSelectedCoords({ latitude, longitude });
  };

  const handleConfirmMapPoint = () => {
    if (!selectedCoords) {
      Alert.alert('Selecciona un punto', 'Toca en el mapa el lugar exacto donde ocurrió el extravío o robo.');
      return;
    }
    const label = searchQuery.trim()
      ? searchQuery.trim()
      : `Punto seleccionado en mapa (${selectedCoords.latitude.toFixed(4)}, ${selectedCoords.longitude.toFixed(4)})`;
    emitAlertAt(selectedCoords.latitude, selectedCoords.longitude, label);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleCloseModal}>
      <View style={styles.backdrop}>
        <View style={step === 'map_picker' ? styles.sheetCardFull : styles.sheetCard}>
          {/* Cabecera */}
          <View style={styles.headerRow}>
            {step === 'map_picker' ? (
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => setStep('choose')}
                activeOpacity={0.7}>
                <Ionicons name="arrow-back" size={20} color="#0B192C" />
              </TouchableOpacity>
            ) : (
              <View style={styles.alertBadgePill}>
                <Ionicons name="megaphone" size={14} color="#FF6500" />
                <Text style={styles.alertBadgeText}>EMITIR ALERTA 1 KM</Text>
              </View>
            )}

            <TouchableOpacity style={styles.iconBtn} onPress={handleCloseModal} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {step === 'choose' ? (
            <View style={styles.chooseContainer}>
              <Text style={styles.title}>¿Dónde ocurrió la emergencia?</Text>
              <Text style={styles.subtitle}>
                Elige el punto inicial para activar el radar de búsqueda de{' '}
                <Text style={{ fontWeight: '800', color: '#0B192C' }}>{asset.identifier}</Text>.
              </Text>

              {isLocating ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="large" color="#FF6500" />
                  <Text style={styles.loadingText}>Obteniendo ubicación exacta de tu celular...</Text>
                </View>
              ) : (
                <View style={styles.optionsCol}>
                  {hasValidSinoTrackCoords && (
                    <InteractivePressable
                      style={[styles.optionCard, styles.optionCardGps]}
                      onPress={() =>
                        emitAlertAt(
                          asset.gpsLastLat as number,
                          asset.gpsLastLng as number,
                          `Señal Satelital SinoTrack (${asset.gpsImei})`
                        )
                      }
                      activeScale={0.97}>
                      <View style={[styles.optionIconWrap, { backgroundColor: '#DCFCE7' }]}>
                        <Ionicons name="hardware-chip" size={22} color="#16A34A" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.optionTitle}>Usar GPS Físico SinoTrack 4G</Text>
                        <Text style={styles.optionSub}>
                          Reportar desde la última posición satelital del rastreador (ID {asset.gpsImei})
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#16A34A" />
                    </InteractivePressable>
                  )}

                  {/* Opción 1: Ubicación actual del celular */}
                  <InteractivePressable
                    style={[styles.optionCard, styles.optionCardPrimary]}
                    onPress={handleUseCurrentPhoneLocation}
                    activeScale={0.97}>
                    <View style={[styles.optionIconWrap, { backgroundColor: '#FFF0E6' }]}>
                      <Ionicons name="locate" size={22} color="#FF6500" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionTitle}>Desde mi ubicación actual</Text>
                      <Text style={styles.optionSub}>
                        Usar el GPS de este celular donde me encuentro ahora mismo
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#FF6500" />
                  </InteractivePressable>

                  {/* Opción 2: Elegir en el mapa */}
                  <InteractivePressable
                    style={styles.optionCard}
                    onPress={handleOpenMapPicker}
                    activeScale={0.97}>
                    <View style={[styles.optionIconWrap, { backgroundColor: '#EFF6FF' }]}>
                      <Ionicons name="map" size={22} color="#0B192C" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionTitle}>Buscar ubicación en el mapa</Text>
                      <Text style={styles.optionSub}>
                        Elegir manualmente la calle o barrio donde ocurrió el robo o extravío
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#64748B" />
                  </InteractivePressable>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.mapPickerContainer}>
              <Text style={styles.mapHelperTitle}>Toca en el mapa el lugar exacto del extravío</Text>

              {/* Buscador de dirección */}
              <View style={styles.searchRow}>
                <Ionicons name="search" size={18} color="#64748B" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Ej: Parque Simón Bolívar, Bogotá"
                  placeholderTextColor="#94A3B8"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onSubmitEditing={handleSearchAddress}
                  returnKeyType="search"
                />
                <TouchableOpacity
                  style={styles.searchBtn}
                  onPress={handleSearchAddress}
                  disabled={isSearchingAddress}>
                  {isSearchingAddress ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.searchBtnText}>Buscar</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.mapBox}>
                <MapView
                  style={StyleSheet.absoluteFill}
                  region={mapRegion}
                  onRegionChangeComplete={setMapRegion}
                  onPress={handleMapPress}
                  showsUserLocation>
                  {selectedCoords && (
                    <Marker
                      coordinate={selectedCoords}
                      title={asset.identifier}
                      description="Punto inicial de la alerta"
                      pinColor="#FF6500"
                    />
                  )}
                </MapView>
              </View>

              <InteractivePressable
                style={styles.confirmMapBtn}
                onPress={handleConfirmMapPoint}
                activeScale={0.97}>
                <Ionicons name="megaphone" size={18} color="#FFFFFF" />
                <Text style={styles.confirmMapBtnText}>Confirmar y Emitir Alerta Aquí</Text>
              </InteractivePressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.5)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 24,
  },
  sheetCardFull: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 20,
    height: '86%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  alertBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  alertBadgeText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chooseContainer: {
    gap: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0B192C',
  },
  subtitle: {
    fontSize: 13.5,
    color: '#64748B',
    lineHeight: 19,
    marginBottom: 6,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 12,
  },
  loadingText: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '600',
  },
  optionsCol: {
    gap: 12,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  optionCardPrimary: {
    borderColor: '#FFD7BE',
  },
  optionCardGps: {
    borderColor: '#BBF7D0',
  },
  optionIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    color: '#0B192C',
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  optionSub: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 16,
  },
  mapPickerContainer: {
    flex: 1,
    gap: 12,
  },
  mapHelperTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0B192C',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0B192C',
    paddingVertical: 4,
  },
  searchBtn: {
    backgroundColor: '#0B192C',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  mapBox: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  confirmMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FF6500',
    borderRadius: 999,
    paddingVertical: 15,
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  confirmMapBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
});
