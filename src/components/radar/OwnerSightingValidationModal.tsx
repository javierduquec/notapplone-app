import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertItem, SightingItem } from '@/types/radar';
import { RadarStore } from '@/services/radar-store';
import { AuthStore } from '@/services/auth-store';
import { ModerationStore } from '@/services/moderation-store';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';

interface OwnerSightingValidationModalProps {
  visible: boolean;
  sighting: SightingItem | null;
  alert: AlertItem | null;
  onClose: () => void;
  onSightingConfirmed?: (relocatedAlert: AlertItem) => void;
}

export function OwnerSightingValidationModal({
  visible,
  sighting,
  alert,
  onClose,
  onSightingConfirmed,
}: OwnerSightingValidationModalProps) {
  if (!sighting || !alert) return null;

  const handleConfirm = () => {
    Alert.alert(
      '🎯 Confirmar Nuevo Punto de Partida',
      `¿Confirmas positivamente que la foto capturada corresponde a tu "${alert.title}"?\n\nEl centro del radar de búsqueda se trasladará inmediatamente a este punto (${sighting.address || 'Nueva ubicación'}) y se alertará a los vecinos del nuevo perímetro.`,
      [
        { text: 'Revisar de nuevo', style: 'cancel' },
        {
          text: '✅ Sí, Establecer Nuevo Punto',
          onPress: () => {
            const updatedAlert = RadarStore.confirmSighting(
              sighting.id,
              'Confirmado por el propietario en el panel de validación.'
            );
            if (updatedAlert && onSightingConfirmed) {
              onSightingConfirmed(updatedAlert);
            }
            onClose();
            Alert.alert(
              '🎯 Radar Reubicado con Éxito',
              `El radar ahora tiene como nuevo punto de partida las coordenadas del avistamiento.\n\nSe ha proyectado la trayectoria desde el lugar de la pérdida original.`
            );
          },
        },
      ]
    );
  };

  const handleReject = () => {
    Alert.alert(
      '❌ Descartar Imagen',
      '¿Deseas descartar este avistamiento? La imagen será eliminada de la red para evitar falsas alarmas y el radar permanecerá en su zona actual.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar Alerta',
          style: 'destructive',
          onPress: () => {
            RadarStore.rejectSighting(sighting.id, 'Descartado: la imagen no coincide.');
            onClose();
            Alert.alert('Alerta Descartada', 'El reporte no modificó el radio de búsqueda.');
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheetCard}>
          {/* Barra superior con botón cerrar */}
          <View style={styles.topHandleBar}>
            <View style={styles.dragPill} />
            <InteractivePressable onPress={onClose} style={styles.closeBtn} activeScale={0.88}>
              <Text style={styles.closeBtnText}>✕</Text>
            </InteractivePressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Header de Validación */}
            <View style={styles.headerRow}>
              <View style={styles.shieldBadge}>
                <PulseBeacon color="#38bdf8" size={6} glowSize={12} />
                <Text style={styles.shieldBadgeText}>VALIDACIÓN EXCLUSIVA DEL DUEÑO</Text>
              </View>
              <Text style={styles.mainTitle}>¿Es esta tu pertenencia?</Text>
              <Text style={styles.mainSubtitle}>
                Un vecino ha transmitido un avistamiento con cámara en vivo. Solo tú puedes autorizar si el radar debe trasladarse a este nuevo punto de partida.
              </Text>
            </View>

            {/* Banner Anti-Spoofing */}
            <View style={styles.antiSpoofingBanner}>
              <PulseBeacon color="#22c55e" size={7} glowSize={14} />
              <View style={styles.antiSpoofingTextCol}>
                <Text style={styles.antiSpoofingTitle}>Fotografía en Vivo Verificada (Anti-Spoofing)</Text>
                <Text style={styles.antiSpoofingSub}>
                  Capturada directamente del lente óptico con GPS certificado. Prohibida la galería para evitar imágenes falsas.
                </Text>
              </View>
            </View>

            {/* COMPARATIVA VISUAL: TU FOTO REGISTRADA VS FOTO TOMADA POR EL VECINO */}
            <Text style={styles.comparisonLabel}>COMPARATIVA DE RECONOCIMIENTO:</Text>
            <View style={styles.photosGrid}>
              {/* Foto Original Registrada */}
              <View style={styles.photoBox}>
                <View style={styles.photoTag}>
                  <Text style={styles.photoTagText}>1. TU FOTO REGISTRADA</Text>
                </View>
                {alert.photoUri ? (
                  <Image source={{ uri: alert.photoUri }} style={styles.photoImage} />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={styles.photoPlaceholderText}>Sin foto original</Text>
                  </View>
                )}
                <Text style={styles.photoMetaTitle} numberOfLines={1}>
                  {alert.identifier || alert.title}
                </Text>
                <Text style={styles.photoMetaSub}>{alert.brandOrBreed} • {alert.color}</Text>
              </View>

              {/* Foto en Vivo del Vecino */}
              <View style={[styles.photoBox, styles.photoBoxLive]}>
                <View style={[styles.photoTag, styles.photoTagLive]}>
                  <Text style={styles.photoTagLiveText}>2. VECINO EN VIVO</Text>
                </View>
                <Image source={{ uri: sighting.photoUri }} style={styles.photoImage} />
                <Text style={styles.photoMetaTitle} numberOfLines={1}>
                  Reportado por: {sighting.reportedBy}
                </Text>
                <Text style={styles.photoMetaSubLive}>🕒 {sighting.capturedAt}</Text>
              </View>
            </View>

            {/* FICHA TELEMÉTRICA DEL AVISTAMIENTO */}
            <View style={styles.telemetryCard}>
              <View style={styles.telemetryRow}>
                <Ionicons name="location" size={18} color="#ef4444" />
                <View style={styles.telemetryTextCol}>
                  <Text style={styles.telemetryKey}>NUEVA UBICACIÓN REPORTADA:</Text>
                  <Text style={styles.telemetryVal}>{sighting.address || 'Coordenadas en el mapa'}</Text>
                </View>
              </View>

              {sighting.distanceFromOriginMeters && (
                <View style={styles.distanceBadge}>
                  <Ionicons name="speedometer-outline" size={15} color="#38bdf8" />
                  <Text style={styles.distanceBadgeText}>
                    A {(sighting.distanceFromOriginMeters / 1000).toFixed(1)} km del lugar del robo original
                  </Text>
                </View>
              )}
            </View>

            {/* SEÑAS DEL OBJETO PARA CONFIRMAR */}
            <View style={styles.featuresCard}>
              <Text style={styles.featuresTitle}>🔍 TUS SEÑAS PARTICULARES REGISTRADAS:</Text>
              <Text style={styles.featuresBody}>{alert.features || alert.description}</Text>
            </View>

            {/* BOTONES DE DECISIÓN CRÍTICA */}
            <View style={styles.actionsContainer}>
              <InteractivePressable
                style={styles.confirmButton}
                onPress={handleConfirm}
                activeScale={0.95}
                activeTranslateY={2.5}
                feedbackMode="spring">
                <Ionicons name="checkmark-circle" size={20} color="#ffffff" />
                <View style={styles.btnTextCol}>
                  <Text style={styles.confirmButtonText}>¡Sí, es mi Pertenencia!</Text>
                  <Text style={styles.confirmButtonSub}>
                    Mover centro de búsqueda aquí y notificar a los vecinos
                  </Text>
                </View>
              </InteractivePressable>

              <InteractivePressable
                style={styles.rejectButton}
                onPress={handleReject}
                activeScale={0.96}
                activeTranslateY={1.5}>
                <Ionicons name="close-circle-outline" size={18} color="#f87171" />
                <Text style={styles.rejectButtonText}>No es mi pertenencia (Descartar Alerta)</Text>
              </InteractivePressable>

              <InteractivePressable
                style={[styles.rejectButton, { marginTop: 4 }]}
                onPress={() => {
                  Alert.alert(
                    '🚩 Reportar Avistamiento Abusivo',
                    '¿Deseas reportar esta fotografía como contenido inapropiado, spam o malintencionado y descartar el avistamiento?',
                    [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: '🚩 Reportar y Descartar',
                        style: 'destructive',
                        onPress: async () => {
                          const currentUser = AuthStore.getCurrentUser();
                          await ModerationStore.reportContent({
                            reporterId: currentUser?.id || 'anon',
                            targetType: 'sighting',
                            targetId: sighting.id,
                            reason: 'Avistamiento falso, ofensivo o spam',
                            details: `Reportado por: ${sighting.reportedBy || 'Desconocido'}`,
                          });
                          RadarStore.rejectSighting(
                            sighting.id,
                            'Reportado como contenido abusivo por el propietario.'
                          );
                          onClose();
                          Alert.alert(
                            'Reporte Enviado',
                            'El avistamiento fue descartado y enviado a moderación.'
                          );
                        },
                      },
                    ]
                  );
                }}
                activeScale={0.96}>
                <Ionicons name="flag-outline" size={16} color="#B91C1C" />
                <Text style={[styles.rejectButtonText, { color: '#B91C1C' }]}>
                  Reportar foto ofensiva o abuso
                </Text>
              </InteractivePressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    maxHeight: '92%',
    paddingBottom: 24,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 16,
  },
  topHandleBar: {
    alignItems: 'center',
    paddingVertical: 12,
    position: 'relative',
  },
  dragPill: {
    width: 44,
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
  },
  closeBtn: {
    position: 'absolute',
    right: 18,
    top: 8,
    backgroundColor: '#F1F5F9',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  closeBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
    gap: 14,
  },
  headerRow: {
    gap: 4,
  },
  shieldBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 5,
    marginBottom: 4,
  },
  shieldBadgeText: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  mainTitle: {
    color: '#0B192C',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  mainSubtitle: {
    color: '#64748B',
    fontSize: 12.5,
    lineHeight: 18,
  },
  antiSpoofingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 18,
    padding: 12,
    gap: 10,
  },
  antiSpoofingTextCol: {
    flex: 1,
  },
  antiSpoofingTitle: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '900',
  },
  antiSpoofingSub: {
    color: '#166534',
    fontSize: 10.5,
    marginTop: 1,
  },
  comparisonLabel: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  photosGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  photoBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    padding: 10,
    overflow: 'hidden',
  },
  photoBoxLive: {
    borderColor: '#FFD7BE',
    backgroundColor: '#FFF0E6',
  },
  photoTag: {
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  photoTagText: {
    color: '#64748B',
    fontSize: 9,
    fontWeight: '800',
  },
  photoTagLive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFD7BE',
  },
  photoTagLiveText: {
    color: '#FF6500',
    fontSize: 9,
    fontWeight: '900',
  },
  photoImage: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  photoPlaceholder: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlaceholderText: {
    color: '#64748B',
    fontSize: 10,
  },
  photoMetaTitle: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 6,
  },
  photoMetaSub: {
    color: '#64748B',
    fontSize: 10,
  },
  photoMetaSubLive: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '800',
  },
  telemetryCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    padding: 14,
    gap: 8,
  },
  telemetryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  telemetryTextCol: {
    flex: 1,
  },
  telemetryKey: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  telemetryVal: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 1,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
    alignSelf: 'flex-start',
  },
  distanceBadgeText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
  },
  featuresCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 20,
    padding: 14,
    gap: 4,
  },
  featuresTitle: {
    color: '#B45309',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  featuresBody: {
    color: '#78350F',
    fontSize: 12,
    lineHeight: 16,
  },
  actionsContainer: {
    gap: 10,
    marginTop: 6,
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16A34A',
    borderRadius: 999,
    paddingVertical: 15,
    paddingHorizontal: 20,
    gap: 12,
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  btnTextCol: {
    flex: 1,
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
  confirmButtonSub: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 10.5,
    marginTop: 1,
  },
  rejectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 999,
    paddingVertical: 13,
    gap: 6,
  },
  rejectButtonText: {
    color: '#DC2626',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
