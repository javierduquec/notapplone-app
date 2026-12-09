import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Image,
  Animated,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertItem } from '@/types/radar';
import { InteractivePressable } from '@/components/ui/InteractivePressable';

interface EmergencyBroadcastModalProps {
  visible: boolean;
  alert: AlertItem | null;
  onDismiss: () => void;
  onViewOnMap?: (alert: AlertItem) => void;
}

export function EmergencyBroadcastModal({
  visible,
  alert,
  onDismiss,
  onViewOnMap,
}: EmergencyBroadcastModalProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Animaciones de parpadeo y pulso para la foto del objeto
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.4)).current;
  const ringScaleAnim = useRef(new Animated.Value(1)).current;
  const ringOpacityAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (!visible) return;

    // 1. Pulso de escala continuo sobre la fotografía (efecto respiración de emergencia)
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.97,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );

    // 2. Parpadeo de resplandor neón perimetral
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0.25,
          duration: 450,
          useNativeDriver: true,
        }),
      ])
    );

    // 3. Onda expansiva de radar detrás de la foto
    const ringLoop = Animated.loop(
      Animated.parallel([
        Animated.timing(ringScaleAnim, {
          toValue: 1.45,
          duration: 1400,
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacityAnim, {
          toValue: 0,
          duration: 1400,
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    glowLoop.start();
    ringLoop.start();

    return () => {
      pulseLoop.stop();
      glowLoop.stop();
      ringLoop.stop();
      pulseAnim.setValue(1);
      glowAnim.setValue(0.4);
      ringScaleAnim.setValue(1);
      ringOpacityAnim.setValue(0.8);
    };
  }, [visible, pulseAnim, glowAnim, ringScaleAnim, ringOpacityAnim]);

  if (!alert) return null;

  const handleOpenMap = () => {
    onDismiss();
    if (onViewOnMap) {
      onViewOnMap(alert);
    } else {
      router.push('/radar');
    }
  };

  const getCategoryIcon = () => {
    switch (alert.type) {
      case 'pet':
        return 'paw';
      case 'vehicle':
        return 'car-sport';
      case 'bicycle':
        return 'bicycle';
      default:
        return 'alert-circle';
    }
  };

  const getCategoryLabel = () => {
    switch (alert.type) {
      case 'pet':
        return 'Mascota Extraviada';
      case 'vehicle':
        return 'Vehículo Hurtado';
      case 'bicycle':
        return 'Bicicleta / Movilidad';
      default:
        return 'Objeto de Valor';
    }
  };

  const photoSize = Math.min(width * 0.58, 220);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <BlurView intensity={75} tint="dark" style={StyleSheet.absoluteFill} />

        <View
          style={[
            styles.container,
            {
              paddingTop: Math.max(insets.top, 24),
              paddingBottom: Math.max(insets.bottom, 24),
            },
          ]}>
          {/* BANNER DE EMERGENCIA SUPERIOR */}
          <View style={styles.topAlertPill}>
            <View style={styles.blinkingDot} />
            <Text style={styles.topAlertText}>🚨 ¡ALERTA VECINAL EN TU RADIO DE 1 KM!</Text>
          </View>

          {/* CONTENEDOR CENTRAL: FOTO PARPADEANDO Y CON ONDAS EXPANSIVAS */}
          <View style={styles.photoCenterArea}>
            {/* Anillo de onda expansiva */}
            <Animated.View
              style={[
                styles.radarWaveRing,
                {
                  width: photoSize + 30,
                  height: photoSize + 30,
                  borderRadius: (photoSize + 30) / 2,
                  transform: [{ scale: ringScaleAnim }],
                  opacity: ringOpacityAnim,
                },
              ]}
            />

            {/* Resplandor neón intermitente */}
            <Animated.View
              style={[
                styles.neonGlowFrame,
                {
                  width: photoSize + 12,
                  height: photoSize + 12,
                  borderRadius: 30,
                  opacity: glowAnim,
                },
              ]}
            />

            {/* Fotografía principal con animación de escala */}
            <Animated.View
              style={[
                styles.photoCard,
                {
                  width: photoSize,
                  height: photoSize,
                  transform: [{ scale: pulseAnim }],
                },
              ]}>
              {alert.photoUri ? (
                <Image
                  source={{ uri: alert.photoUri }}
                  style={styles.photoImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Ionicons name={getCategoryIcon()} size={64} color="#FF6500" />
                </View>
              )}

              {/* Badge semántico flotante sobre la foto */}
              <View style={styles.photoCategoryBadge}>
                <Ionicons name={getCategoryIcon()} size={13} color="#FFFFFF" />
                <Text style={styles.photoCategoryText}>{getCategoryLabel()}</Text>
              </View>
            </Animated.View>
          </View>

          {/* TARJETA SOFT BENTO CON INFORMACIÓN DEL OBJETO PERDIDO */}
          <View style={styles.infoBentoCard}>
            <View style={styles.timeTagRow}>
              <View style={styles.timeTagPill}>
                <Ionicons name="time-outline" size={13} color="#FF6500" />
                <Text style={styles.timeTagText}>{alert.timestamp || 'Ahora mismo'}</Text>
              </View>
              <View style={styles.distanceTagPill}>
                <Ionicons name="location" size={13} color="#0B192C" />
                <Text style={styles.distanceTagText}>Radio: {(alert.radiusMeters / 1000).toFixed(1)} km</Text>
              </View>
            </View>

            <Text style={styles.alertTitle} numberOfLines={2}>
              {alert.title}
            </Text>

            {alert.description ? (
              <Text style={styles.alertDesc} numberOfLines={3}>
                {alert.description}
              </Text>
            ) : null}

            {alert.address ? (
              <View style={styles.addressRow}>
                <Ionicons name="navigate-circle-outline" size={15} color="#64748B" />
                <Text style={styles.addressText} numberOfLines={1}>
                  {alert.address}
                </Text>
              </View>
            ) : null}
          </View>

          {/* BOTONES DE ACCIÓN RÁPIDA (PÍLDORAS) */}
          <View style={styles.actionsContainer}>
            <InteractivePressable
              style={styles.viewOnMapButton}
              onPress={handleOpenMap}
              activeScale={0.95}
              activeTranslateY={2}
              feedbackMode="spring"
              accessibilityLabel="Ver ubicación en el radar">
              <Ionicons name="map" size={18} color="#FFFFFF" />
              <Text style={styles.viewOnMapButtonText}>VER EN EL MAPA RADAR</Text>
            </InteractivePressable>

            <InteractivePressable
              style={styles.dismissButton}
              onPress={onDismiss}
              activeScale={0.96}
              accessibilityLabel="Ignorar alerta de emergencia">
              <Text style={styles.dismissButtonText}>Cerrar / Ignorar</Text>
            </InteractivePressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topAlertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 101, 0, 0.18)',
    borderWidth: 1.5,
    borderColor: '#FF6500',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    gap: 8,
    marginTop: 8,
  },
  blinkingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF6500',
  },
  topAlertText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  photoCenterArea: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 12,
  },
  radarWaveRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#FF6500',
  },
  neonGlowFrame: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 101, 0, 0.35)',
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 24,
    elevation: 8,
  },
  photoCard: {
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#0B192C',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 10,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E293B',
  },
  photoCategoryBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(11, 25, 44, 0.82)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  photoCategoryText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  infoBentoCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  timeTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  timeTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
  },
  timeTagText: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '800',
  },
  distanceTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
  },
  distanceTagText: {
    color: '#0B192C',
    fontSize: 10.5,
    fontWeight: '800',
  },
  alertTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  alertDesc: {
    color: '#475569',
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 8,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  addressText: {
    color: '#64748B',
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  actionsContainer: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
  viewOnMapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6500',
    paddingVertical: 15,
    borderRadius: 999,
    gap: 8,
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  viewOnMapButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  dismissButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  dismissButtonText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
});

