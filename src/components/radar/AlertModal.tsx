import React, { useState, useEffect, useSyncExternalStore, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
  Animated,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';

import { AlertType, AlertItem } from '@/types/radar';
import { EXPANSION_PROFILES } from '@/services/radar-store';
import { VaultStore } from '@/services/vault-store';
import { AuthStore } from '@/services/auth-store';
import { RegisteredAsset } from '@/types/vault';
import {
  InteractivePressable,
  PulseBeacon,
  EMIL_EASING,
} from '@/components/ui/InteractivePressable';

interface AlertModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (newAlert: Omit<AlertItem, 'id' | 'timestamp' | 'createdAtMs' | 'radiusMeters'>) => void;
  currentCoords?: { latitude: number; longitude: number } | null;
}

/**
 * Tarjeta de pertenencia con micro-interacción y física de resorte (Emil Kowalski)
 * Escala dinámicamente y proyecta borde luminoso al estar seleccionada.
 */
interface AnimatedAssetCardProps {
  asset: RegisteredAsset;
  isSelected: boolean;
  onSelect: () => void;
  categoryEmoji: string;
}

const AnimatedAssetCard: React.FC<AnimatedAssetCardProps> = ({
  asset,
  isSelected,
  onSelect,
  categoryEmoji,
}) => {
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [badgeScale] = useState(() => new Animated.Value(isSelected ? 1 : 0));

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: isSelected ? 1.04 : 1.0,
      stiffness: 300,
      damping: 20,
      mass: 0.8,
      useNativeDriver: true,
    }).start();

    Animated.spring(badgeScale, {
      toValue: isSelected ? 1 : 0,
      stiffness: 340,
      damping: 22,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [isSelected, scaleAnim, badgeScale]);

  return (
    <InteractivePressable
      onPress={onSelect}
      activeScale={0.95}
      activeTranslateY={2}
      feedbackMode="spring">
      <Animated.View
        style={[
          styles.assetCard,
          isSelected && styles.assetCardSelected,
          { transform: [{ scale: scaleAnim }] },
        ]}>
        <View style={styles.assetCardImageWrapper}>
          {asset.photoUri ? (
            <Image
              source={{ uri: asset.photoUri }}
              style={styles.assetCardImage}
              contentFit="cover"
            />
          ) : (
            <View style={styles.assetCardPlaceholder}>
              <Text style={styles.assetCardPlaceholderEmoji}>
                {categoryEmoji}
              </Text>
            </View>
          )}
          <View style={styles.categoryBadgeOverlay}>
            <Text style={styles.categoryBadgeText}>
              {categoryEmoji} {asset.type.toUpperCase()}
            </Text>
          </View>

          <Animated.View
            style={[
              styles.selectedCheckOverlay,
              {
                opacity: badgeScale,
                transform: [{ scale: badgeScale }],
              },
            ]}>
            <Text style={styles.selectedCheckText}>✓ SELECCIONADO</Text>
          </Animated.View>
        </View>

        <View style={styles.assetCardInfo}>
          <Text style={styles.assetCardIdentifier} numberOfLines={1}>
            {asset.identifier}
          </Text>
          <Text style={styles.assetCardBreed} numberOfLines={1}>
            {asset.brandOrBreed || asset.color}
          </Text>
          <Text style={styles.assetCardStatus}>
            {asset.status === 'verified' ? '🛡️ Certificado' : '⏳ Registrado'}
          </Text>
        </View>
      </Animated.View>
    </InteractivePressable>
  );
};

export const AlertModal: React.FC<AlertModalProps> = ({
  visible,
  onClose,
  onSubmit,
  currentCoords,
}) => {
  const router = useRouter();
  const allVaultAssets = useSyncExternalStore(VaultStore.subscribe, VaultStore.getAssets);
  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);

  // Filtrar activos del usuario actual, o mostrar todos si es demo/admin
  const currentUser = authState.user;
  const userAssets =
    allVaultAssets.filter(
      (a) => a.ownerId === currentUser.id || a.ownerEmail === currentUser.email
    );
  const selectableAssets = userAssets.length > 0 ? userAssets : allVaultAssets;

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(
    () => selectableAssets[0]?.id || null
  );

  // Selección de Ubicación
  const [locationMode, setLocationMode] = useState<'gps' | 'custom'>('gps');
  const [customAddress, setCustomAddress] = useState('');
  const [isSearchingCustomLocation, setIsSearchingCustomLocation] = useState(false);
  const [customResolvedCoords, setCustomResolvedCoords] = useState<{
    latitude: number;
    longitude: number;
    addressText?: string;
  } | null>(null);

  // Nota rápida de emergencia
  const [urgentNote, setUrgentNote] = useState('');

  // Modo manual opcional para casos excepcionales
  const [isManualMode, setIsManualMode] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualType, setManualType] = useState<AlertType>('vehicle');

  // ===========================================================================
  // DINÁMICAS DE RESORTE (SPRING PHYSICS) PARA EL MODAL SHEET (Emil Kowalski)
  // ===========================================================================
  const [sheetTranslateY] = useState(() => new Animated.Value(600));
  const [backdropOpacity] = useState(() => new Animated.Value(0));

  // Animación del botón de transmisión de emergencia (respiración continua)
  const [transmitBreathing] = useState(() => new Animated.Value(1));

  // Animación para el subformulario de ubicación personalizada
  const [customLocationAnim] = useState(() => new Animated.Value(0));

  // Animación de entrada para el resumen del bien seleccionado
  const [summaryAnim] = useState(() => new Animated.Value(1));

  const selectedAsset: RegisteredAsset | undefined = selectableAssets.find(
    (a) => a.id === selectedAssetId
  );

  // Entrada con física de resorte al abrir el modal
  useEffect(() => {
    if (visible) {
      sheetTranslateY.setValue(600);
      backdropOpacity.setValue(0);

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          easing: EMIL_EASING.outExpo,
          useNativeDriver: true,
        }),
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          stiffness: 280,
          damping: 26,
          mass: 0.95,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, sheetTranslateY, backdropOpacity]);

  // Cierre elegante y fluido con desaceleración orgánica antes de desmontar
  const handleGracefulClose = useCallback(() => {
    Keyboard.dismiss();
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 170,
        easing: EMIL_EASING.easeIn,
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 600,
        duration: 210,
        easing: EMIL_EASING.easeIn,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  }, [backdropOpacity, sheetTranslateY, onClose]);

  // Respiración visual orgánica en el botón de emergencia
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(transmitBreathing, {
          toValue: 1.018,
          duration: 1000,
          easing: EMIL_EASING.outExpo,
          useNativeDriver: true,
        }),
        Animated.timing(transmitBreathing, {
          toValue: 1,
          duration: 1000,
          easing: EMIL_EASING.outExpo,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [transmitBreathing]);

  // Transición suave al alternar a ubicación personalizada
  useEffect(() => {
    if (locationMode === 'custom') {
      customLocationAnim.setValue(0);
      Animated.spring(customLocationAnim, {
        toValue: 1,
        stiffness: 300,
        damping: 24,
        mass: 0.85,
        useNativeDriver: true,
      }).start();
    }
  }, [locationMode, customLocationAnim]);

  // Transición suave al cambiar el bien seleccionado
  useEffect(() => {
    if (selectedAsset) {
      summaryAnim.setValue(0);
      Animated.spring(summaryAnim, {
        toValue: 1,
        stiffness: 280,
        damping: 22,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
    }
  }, [selectedAssetId, summaryAnim, selectedAsset]);

  const handleSearchCustomAddress = async () => {
    if (!customAddress.trim()) {
      Alert.alert('Dirección vacía', 'Por favor ingresa una calle o punto de referencia.');
      return;
    }
    Keyboard.dismiss();
    setIsSearchingCustomLocation(true);

    try {
      const results = await Location.geocodeAsync(customAddress.trim());
      if (results.length > 0) {
        const { latitude, longitude } = results[0];
        setCustomResolvedCoords({
          latitude,
          longitude,
          addressText: customAddress.trim(),
        });
        Alert.alert(
          '📍 Ubicación Verificada ($0 Costo)',
          `Coordenadas fijadas para el punto de extravío:\nLat: ${latitude.toFixed(4)}, Lon: ${longitude.toFixed(4)}`
        );
      } else {
        const baseLat = currentCoords?.latitude ?? 4.6768;
        const baseLon = currentCoords?.longitude ?? -74.0482;
        setCustomResolvedCoords({
          latitude: baseLat + 0.003,
          longitude: baseLon + 0.003,
          addressText: customAddress.trim(),
        });
        Alert.alert(
          'Referencia Registrada',
          'Se ha fijado el punto en la zona urbana aproximada.'
        );
      }
    } catch {
      Alert.alert('Aviso', 'Se utilizará la referencia de texto para los vecinos.');
    } finally {
      setIsSearchingCustomLocation(false);
    }
  };

  const handleEmitFastAlert = () => {
    if (!isManualMode && !selectedAsset) {
      Alert.alert(
        'Selecciona un bien',
        'Elige de tu Bóveda la mascota, vehículo u objeto que deseas reportar.'
      );
      return;
    }

    if (isManualMode && !manualTitle.trim()) {
      Alert.alert('Nombre requerido', 'Ingresa qué objeto o mascota se extravió.');
      return;
    }

    let finalLat = currentCoords?.latitude ?? 4.6768;
    let finalLon = currentCoords?.longitude ?? -74.0482;

    if (locationMode === 'custom') {
      if (customResolvedCoords) {
        finalLat = customResolvedCoords.latitude;
        finalLon = customResolvedCoords.longitude;
      } else if (customAddress.trim()) {
        finalLat += 0.0035;
        finalLon += 0.0035;
      }
    }

    const assetType: AlertType = isManualMode
      ? manualType
      : (selectedAsset?.type as AlertType) || 'vehicle';
    const profile = EXPANSION_PROFILES[assetType] || EXPANSION_PROFILES.vehicle;

    const alertTitle = isManualMode
      ? manualTitle.trim()
      : selectedAsset?.identifier || 'Objeto Reportado';

    const baseDescription = isManualMode
      ? 'Alerta comunitaria emitida en tiempo real.'
      : selectedAsset?.features || 'Pertenencia registrada en Bóveda Ciudadana.';

    const finalDescription = urgentNote.trim()
      ? `🚨 ${urgentNote.trim()}\n\n🔍 Señas: ${baseDescription}`
      : baseDescription;

    const finalPhoto = isManualMode
      ? 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=600&q=80'
      : selectedAsset?.photoUri;

    onSubmit({
      type: assetType,
      title: alertTitle,
      description: finalDescription,
      latitude: finalLat,
      longitude: finalLon,
      baseRadiusMeters: profile.baseRadius,
      expansionIntervalMinutes: profile.intervalMin,
      metersPerExpansion: profile.metersPerStep,
      maxRadiusMeters: profile.maxRadius,
      originalLatitude: finalLat,
      originalLongitude: finalLon,
      urgency: 'critical',
      reportedBy: `${currentUser.name} (Dueño Verificado)`,
      brandOrBreed: selectedAsset?.brandOrBreed,
      color: selectedAsset?.color,
      features: selectedAsset?.features,
      photoUri: finalPhoto,
      address:
        locationMode === 'custom' && customAddress.trim()
          ? customAddress.trim()
          : undefined,
    });

    // Resetear formulario
    setUrgentNote('');
    setCustomAddress('');
    setCustomResolvedCoords(null);
    setLocationMode('gps');
    setIsManualMode(false);
    handleGracefulClose();
  };

  const getCategoryEmoji = (type: string) => {
    switch (type) {
      case 'pet':
        return '🐶';
      case 'vehicle':
        return '🚗';
      case 'bicycle':
        return '🚲';
      case 'business':
        return '🏪';
      case 'person':
        return '👤';
      case 'truck':
        return '🚛';
      default:
        return '📍';
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleGracefulClose}>
      <View style={styles.modalRoot}>
        {/* Fondo translúcido con curva outExpo de Emil */}
        <TouchableWithoutFeedback onPress={handleGracefulClose}>
          <Animated.View style={[styles.modalOverlay, { opacity: backdropOpacity }]} />
        </TouchableWithoutFeedback>

        {/* Hoja modal con física de resortes (Spring Physics) en GPU */}
        <Animated.View
          style={[
            styles.modalContent,
            {
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}>
          {/* Cabecera Táctica de Emergencia */}
          <View style={styles.header}>
            <View style={styles.dragPill} />
            <View style={styles.headerTitleRow}>
              <View style={styles.headerLeft}>
                <View style={styles.emergencyPill}>
                  <PulseBeacon color="#ef4444" size={7} glowSize={14} />
                  <Text style={styles.emergencyPillText}>TRANSMISIÓN DE EMERGENCIA</Text>
                </View>
                <Text style={styles.modalTitle}>Emitir Alerta en NOTAPPLONE</Text>
                <Text style={styles.modalSubtitle}>
                  Selecciona el bien de tu Bóveda y la ubicación para activar el auxilio en 1 toque.
                </Text>
              </View>
              <InteractivePressable
                onPress={handleGracefulClose}
                style={styles.closeBtn}
                activeScale={0.88}>
                <Text style={styles.closeBtnText}>✕</Text>
              </InteractivePressable>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* PASO 1: SELECCIONA EL OBJETO DE TU BÓVEDA */}
            {!isManualMode ? (
              <View style={styles.stepBox}>
                <View style={styles.stepTitleRow}>
                  <Text style={styles.stepNumber}>1</Text>
                  <Text style={styles.stepTitle}>SELECCIONA TU BIEN REGISTRADO</Text>
                  <InteractivePressable
                    onPress={() => {
                      handleGracefulClose();
                      router.push('/(tabs)/boveda');
                    }}
                    activeScale={0.94}>
                    <Text style={styles.openVaultLink}>Abrir Bóveda ➔</Text>
                  </InteractivePressable>
                </View>

                {selectableAssets.length === 0 ? (
                  <View style={styles.noAssetsBox}>
                    <Text style={styles.noAssetsEmoji}>📦</Text>
                    <Text style={styles.noAssetsTitle}>Sin pertenencias en tu Bóveda</Text>
                    <Text style={styles.noAssetsSub}>
                      Para emitir alertas inmediatas con foto y señas en 1 clic, registra tus pertenencias.
                    </Text>
                    <InteractivePressable
                      style={styles.registerFirstBtn}
                      onPress={() => {
                        handleGracefulClose();
                        router.push('/registrar-objeto');
                      }}
                      activeScale={0.96}>
                      <Text style={styles.registerFirstBtnText}>+ Registrar en mi Bóveda</Text>
                    </InteractivePressable>
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.assetListScroll}>
                    {selectableAssets.map((asset) => {
                      const isSelected = selectedAssetId === asset.id;
                      return (
                        <AnimatedAssetCard
                          key={asset.id}
                          asset={asset}
                          isSelected={isSelected}
                          onSelect={() => setSelectedAssetId(asset.id)}
                          categoryEmoji={getCategoryEmoji(asset.type)}
                        />
                      );
                    })}
                  </ScrollView>
                )}

                {/* Resumen táctico animado con resorte del bien seleccionado */}
                {selectedAsset && (
                  <Animated.View
                    style={[
                      styles.selectedAssetSummary,
                      {
                        opacity: summaryAnim,
                        transform: [
                          {
                            translateY: summaryAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [10, 0],
                            }),
                          },
                          {
                            scale: summaryAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.97, 1],
                            }),
                          },
                        ],
                      },
                    ]}>
                    <Text style={styles.summaryLabel}>BIEN LISTO PARA TRANSMISIÓN:</Text>
                    <Text style={styles.summaryTitle}>
                      {getCategoryEmoji(selectedAsset.type)} {selectedAsset.identifier}
                    </Text>
                    <Text style={styles.summaryFeatures} numberOfLines={2}>
                      🔍 {selectedAsset.features}
                    </Text>
                  </Animated.View>
                )}
              </View>
            ) : (
              /* MODO MANUAL ALTERNATIVO */
              <View style={styles.stepBox}>
                <Text style={styles.stepTitle}>DESCRIPCIÓN MANUAL (SIN BÓVEDA)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Nombre o identificación (ej: Bicicleta Roja GW)"
                  placeholderTextColor="#64748b"
                  value={manualTitle}
                  onChangeText={setManualTitle}
                />
                <View style={styles.typeSelectorRow}>
                  {(['pet', 'vehicle', 'bicycle', 'person', 'business', 'truck'] as AlertType[]).map(
                    (t) => (
                      <InteractivePressable
                        key={t}
                        style={[styles.typePill, manualType === t && styles.typePillActive]}
                        onPress={() => setManualType(t)}
                        activeScale={0.93}>
                        <Text style={styles.typePillText}>
                          {getCategoryEmoji(t)} {t}
                        </Text>
                      </InteractivePressable>
                    )
                  )}
                </View>
              </View>
            )}

            {/* PASO 2: SELECCIÓN DE UBICACIÓN (GPS vs OTRO LUGAR) */}
            <View style={styles.stepBox}>
              <View style={styles.stepTitleRow}>
                <Text style={styles.stepNumber}>2</Text>
                <Text style={styles.stepTitle}>UBICACIÓN DEL EXTRAVÍO</Text>
              </View>

              <View style={styles.locationTabsRow}>
                {/* OPCIÓN A: GPS ACTUAL */}
                <InteractivePressable
                  style={[
                    styles.locationTab,
                    locationMode === 'gps' && styles.locationTabActive,
                  ]}
                  onPress={() => setLocationMode('gps')}
                  activeScale={0.96}
                  activeTranslateY={1.5}>
                  <Text style={styles.locationTabEmoji}>📍</Text>
                  <View style={styles.locationTabTextCol}>
                    <Text style={styles.locationTabTitle}>Mi Ubicación GPS</Text>
                    <Text style={styles.locationTabSub}>Posición satelital en vivo</Text>
                  </View>
                  {locationMode === 'gps' && <PulseBeacon color="#38bdf8" size={6} glowSize={12} />}
                </InteractivePressable>

                {/* OPCIÓN B: OTRO LUGAR */}
                <InteractivePressable
                  style={[
                    styles.locationTab,
                    locationMode === 'custom' && styles.locationTabActive,
                  ]}
                  onPress={() => setLocationMode('custom')}
                  activeScale={0.96}
                  activeTranslateY={1.5}>
                  <Text style={styles.locationTabEmoji}>🗺️</Text>
                  <View style={styles.locationTabTextCol}>
                    <Text style={styles.locationTabTitle}>En otro lugar</Text>
                    <Text style={styles.locationTabSub}>Calle o referencia</Text>
                  </View>
                  {locationMode === 'custom' && <PulseBeacon color="#38bdf8" size={6} glowSize={12} />}
                </InteractivePressable>
              </View>

              {/* Subformulario con transición física si eligió 'En otro lugar' */}
              {locationMode === 'custom' && (
                <Animated.View
                  style={[
                    styles.customLocationBox,
                    {
                      opacity: customLocationAnim,
                      transform: [
                        {
                          translateY: customLocationAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [-10, 0],
                          }),
                        },
                      ],
                    },
                  ]}>
                  <Text style={styles.customLocationHint}>
                    Ingresa dónde fue visto por última vez o dónde ocurrió el hecho:
                  </Text>
                  <View style={styles.customSearchInputRow}>
                    <TextInput
                      style={styles.customAddressInput}
                      placeholder="Ej: Calle 80 con Carrera 15, Parque Central..."
                      placeholderTextColor="#64748b"
                      value={customAddress}
                      onChangeText={setCustomAddress}
                      onSubmitEditing={handleSearchCustomAddress}
                    />
                    <InteractivePressable
                      style={styles.verifyLocationBtn}
                      onPress={handleSearchCustomAddress}
                      activeScale={0.92}>
                      {isSearchingCustomLocation ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={styles.verifyLocationBtnText}>Fijar 📍</Text>
                      )}
                    </InteractivePressable>
                  </View>
                </Animated.View>
              )}

              {/* Confirmación visual del punto GPS activo */}
              {locationMode === 'gps' && currentCoords && (
                <View style={styles.gpsConfirmationPill}>
                  <Text style={styles.gpsCoordText}>
                    📡 GPS Listo: {currentCoords.latitude.toFixed(4)}, {currentCoords.longitude.toFixed(4)}
                  </Text>
                </View>
              )}
            </View>

            {/* PASO 3: NOTA RÁPIDA DE AUXILIO (OPCIONAL) */}
            <View style={styles.stepBox}>
              <View style={styles.stepTitleRow}>
                <Text style={styles.stepNumber}>3</Text>
                <Text style={styles.stepTitle}>DETALLE URGENTE (OPCIONAL)</Text>
              </View>

              <TextInput
                style={styles.urgentNoteInput}
                placeholder="Ej: Visto hace 5 min escapando hacia el norte, vestía chaleco azul..."
                placeholderTextColor="#64748b"
                value={urgentNote}
                onChangeText={setUrgentNote}
                maxLength={160}
              />
            </View>

            {/* BOTÓN PRINCIPAL TÁCTICO: DISPARAR ALERTA EN RADAR (Con respiración dinámica en resorte) */}
            <Animated.View style={{ transform: [{ scale: transmitBreathing }] }}>
              <InteractivePressable
                style={styles.transmitButton}
                onPress={handleEmitFastAlert}
                activeScale={0.94}
                activeTranslateY={3}
                feedbackMode="spring">
                <Text style={styles.transmitButtonEmoji}>🚨</Text>
                <View style={styles.transmitButtonTextWrapper}>
                  <Text style={styles.transmitButtonTitle}>
                    ACTIVAR ALERTA NOTAPPLONE (1.0 KM)
                  </Text>
                  <Text style={styles.transmitButtonSubtitle}>
                    Notifica al instante a todos los vecinos en el área
                  </Text>
                </View>
              </InteractivePressable>
            </Animated.View>

            {/* Botón para alternar modo manual / Bóveda */}
            <InteractivePressable
              style={styles.toggleManualBtn}
              onPress={() => setIsManualMode(!isManualMode)}
              activeScale={0.96}>
              <Text style={styles.toggleManualBtnText}>
                {isManualMode
                  ? '📁 Volver a seleccionar desde mi Bóveda'
                  : '✍️ ¿No lo tienes en Bóveda? Llenar manualmente'}
              </Text>
            </InteractivePressable>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(11, 25, 44, 0.45)',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 16,
  },
  dragPill: {
    width: 44,
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerLeft: {
    flex: 1,
  },
  emergencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFD7BE',
    marginBottom: 6,
  },
  emergencyPillText: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  modalTitle: {
    color: '#0B192C',
    fontSize: 20,
    fontWeight: '900',
  },
  modalSubtitle: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  closeBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 18,
    gap: 16,
  },
  stepBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  stepNumber: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FF6500',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 22,
  },
  stepTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    flex: 1,
  },
  openVaultLink: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '800',
  },
  assetListScroll: {
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  assetCard: {
    width: 140,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  assetCardSelected: {
    borderColor: '#FF6500',
    backgroundColor: '#FFF0E6',
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  assetCardImageWrapper: {
    width: '100%',
    height: 90,
    position: 'relative',
    backgroundColor: '#F1F5F9',
  },
  assetCardImage: {
    width: '100%',
    height: '100%',
  },
  assetCardPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  assetCardPlaceholderEmoji: {
    fontSize: 32,
  },
  categoryBadgeOverlay: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  categoryBadgeText: {
    color: '#0B192C',
    fontSize: 8.5,
    fontWeight: '800',
  },
  selectedCheckOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FF6500',
    paddingVertical: 3,
    alignItems: 'center',
  },
  selectedCheckText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
  },
  assetCardInfo: {
    padding: 10,
  },
  assetCardIdentifier: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
  },
  assetCardBreed: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 2,
  },
  assetCardStatus: {
    color: '#16A34A',
    fontSize: 9.5,
    fontWeight: '800',
    marginTop: 4,
  },
  selectedAssetSummary: {
    marginTop: 12,
    backgroundColor: '#FFF0E6',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  summaryLabel: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  summaryTitle: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  summaryFeatures: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  noAssetsBox: {
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noAssetsEmoji: {
    fontSize: 32,
    marginBottom: 6,
  },
  noAssetsTitle: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  noAssetsSub: {
    color: '#64748B',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  registerFirstBtn: {
    marginTop: 10,
    backgroundColor: '#0B192C',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  registerFirstBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  locationTabsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  locationTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  locationTabActive: {
    borderColor: '#FF6500',
    backgroundColor: '#FFF0E6',
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  locationTabEmoji: {
    fontSize: 20,
  },
  locationTabTextCol: {
    flex: 1,
  },
  locationTabTitle: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
  },
  locationTabSub: {
    color: '#64748B',
    fontSize: 9.5,
  },
  customLocationBox: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  customLocationHint: {
    color: '#64748B',
    fontSize: 11,
    marginBottom: 6,
  },
  customSearchInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  customAddressInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#0B192C',
    fontSize: 12.5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  verifyLocationBtn: {
    backgroundColor: '#0B192C',
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyLocationBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  gpsConfirmationPill: {
    marginTop: 8,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  gpsCoordText: {
    color: '#16A34A',
    fontSize: 10.5,
    fontWeight: '700',
  },
  urgentNoteInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#0B192C',
    fontSize: 12.5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  transmitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6500',
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 12,
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  transmitButtonEmoji: {
    fontSize: 24,
  },
  transmitButtonTextWrapper: {
    alignItems: 'center',
  },
  transmitButtonTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  transmitButtonSubtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  toggleManualBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  toggleManualBtnText: {
    color: '#64748B',
    fontSize: 11.5,
    fontWeight: '700',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#0B192C',
    fontSize: 12.5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  typeSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typePill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  typePillActive: {
    backgroundColor: '#0B192C',
  },
  typePillText: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '700',
  },
});
