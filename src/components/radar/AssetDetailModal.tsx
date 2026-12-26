import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  Share,
  Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { AlertItem } from '@/types/radar';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';
import { AuthStore } from '@/services/auth-store';
import { ModerationStore } from '@/services/moderation-store';

interface AssetDetailModalProps {
  visible: boolean;
  alert: AlertItem | null;
  onClose: () => void;
  onCenterMap: () => void;
  distanceMeters: number | null;
  isInActiveAlert?: boolean;
  onEmitAlert?: () => void;
}

export function AssetDetailModal({
  visible,
  alert,
  onClose,
  onCenterMap,
  distanceMeters,
  isInActiveAlert = true,
  onEmitAlert,
}: AssetDetailModalProps) {
  const router = useRouter();
  const [selectedGalleryIndex, setSelectedGalleryIndex] = useState(0);

  if (!alert) return null;

  const currentUser = AuthStore.getCurrentUser();
  const isOwnerOfAlert = !!alert.ownerId && alert.ownerId === currentUser?.id;

  const handleReportOrBlock = () => {
    Alert.alert(
      '🚩 Seguridad y Moderación',
      'Selecciona qué acción deseas tomar respecto a esta publicación:',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: '🚩 Reportar contenido falso/ofensivo',
          onPress: async () => {
            await ModerationStore.reportContent({
              reporterId: currentUser?.id || 'anon',
              reportedUserId: alert.ownerId,
              targetType: 'alert',
              targetId: alert.id,
              reason: 'Contenido inapropiado, falso o abusivo',
            });
            Alert.alert(
              'Reporte Enviado',
              'Gracias por cuidar la comunidad. Nuestro equipo de moderación revisará esta publicación en menos de 24 horas.'
            );
          },
        },
        ...(alert.ownerId && !isOwnerOfAlert
          ? [
              {
                text: '🚫 Bloquear a este usuario',
                style: 'destructive' as const,
                onPress: () => {
                  Alert.alert(
                    'Bloquear usuario',
                    'Al bloquear a este usuario, dejarás de ver sus alertas y publicaciones inmediatamente.',
                    [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Sí, Bloquear',
                        style: 'destructive',
                        onPress: async () => {
                          await ModerationStore.blockUser(currentUser?.id || 'anon', alert.ownerId!);
                          await ModerationStore.reportContent({
                            reporterId: currentUser?.id || 'anon',
                            reportedUserId: alert.ownerId,
                            targetType: 'user',
                            targetId: alert.ownerId!,
                            reason: 'Usuario bloqueado por comportamiento abusivo',
                          });
                          onClose();
                          Alert.alert(
                            'Usuario Bloqueado',
                            'Ya no verás contenido publicado por este usuario.'
                          );
                        },
                      },
                    ]
                  );
                },
              },
            ]
          : []),
      ]
    );
  };

  const handleShare = async () => {
    try {
      await Share.share({
        title: `🚨 ALERTA: ${alert.title}`,
        message: `🚨 ALERTA COMUNITARIA: ${alert.title}\n\n📍 Extraviado cerca de: ${alert.address || 'Radio de 1 km'}\n🔍 Señas: ${alert.features || alert.description}\nSi tienes información o lo viste, abre NOTAPPLONE para reportar avistamiento verificado.`,
      });
    } catch {
      // Ignorar error al cancelar share
    }
  };

  const handleOpenLiveCamera = () => {
    onClose();
    router.push({
      pathname: '/camara',
      params: { alertId: alert.id, title: alert.title },
    });
  };

  const getCategoryMeta = (type: AlertItem['type']) => {
    switch (type) {
      case 'pet':
        return { emoji: '🐶', label: 'Mascota' };
      case 'vehicle':
        return { emoji: '🚗', label: 'Vehículo' };
      case 'bicycle':
        return { emoji: '🚲', label: 'Movilidad Ligera' };
      case 'business':
        return { emoji: '🏪', label: 'Comercio Local' };
      case 'person':
        return { emoji: '👤', label: 'Persona / Familiar' };
      case 'truck':
        return { emoji: '🚛', label: 'Camión Pesado' };
      default:
        return { emoji: '📍', label: 'Objeto' };
    }
  };

  const { emoji: typeEmoji, label: typeLabel } = getCategoryMeta(alert.type);

  const allPhotos: string[] = Array.isArray(alert.galleryPhotos) && alert.galleryPhotos.length > 0
    ? alert.galleryPhotos.filter(Boolean).slice(0, 4)
    : alert.photoUri
    ? [alert.photoUri]
    : [];
  const activePhotoUri = allPhotos[selectedGalleryIndex] || allPhotos[0] || alert.photoUri;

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
            {/* 1. FOTO PRINCIPAL Y GALERÍA DEL OBJETO O MASCOTA (HASTA 4 FOTOS) */}
            <View style={styles.imageContainer}>
              {activePhotoUri ? (
                <Image
                  source={{ uri: activePhotoUri }}
                  style={styles.heroImage}
                  contentFit="cover"
                  transition={250}
                />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Text style={styles.placeholderEmoji}>{typeEmoji}</Text>
                  <Text style={styles.placeholderText}>Sin fotografía adjunta</Text>
                </View>
              )}

              {/* Badges sobre la fotografía */}
              <View style={styles.imageBadgesRow}>
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryBadgeText}>
                    {typeEmoji} {typeLabel.toUpperCase()}
                  </Text>
                </View>
                {isInActiveAlert ? (
                  <View style={styles.urgencyBadge}>
                    <PulseBeacon color="#ffffff" size={6} glowSize={12} />
                    <Text style={styles.urgencyBadgeText}>EN BÚSQUEDA</Text>
                  </View>
                ) : (
                  <View style={[styles.urgencyBadge, { backgroundColor: '#16A34A' }]}>
                    <Text style={styles.urgencyBadgeText}>🛡️ PROTEGIDO</Text>
                  </View>
                )}
              </View>
            </View>

            {allPhotos.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.galleryStrip}>
                {allPhotos.map((uri, idx) => (
                  <InteractivePressable
                    key={`${uri}-${idx}`}
                    onPress={() => setSelectedGalleryIndex(idx)}
                    activeScale={0.94}
                    style={[
                      styles.galleryStripThumbWrap,
                      idx === selectedGalleryIndex && styles.galleryStripThumbActive,
                    ]}>
                    <Image source={{ uri }} style={styles.galleryStripThumbImg} contentFit="cover" />
                  </InteractivePressable>
                ))}
              </ScrollView>
            )}

            {/* 2. IDENTIFICACIÓN Y TÍTULO */}
            <View style={styles.titleSection}>
              <Text style={styles.titleText}>{alert.title}</Text>
              {alert.identifier && alert.identifier !== alert.title && (
                <Text style={styles.identifierText}>
                  Identificador / Placa: <Text style={{ color: '#38bdf8' }}>{alert.identifier}</Text>
                </Text>
              )}
              <Text style={styles.timestampText}>
                🕒 Reportado: {alert.timestamp} • Radio de alerta: {alert.radiusMeters} m
              </Text>
            </View>

            {/* 3. FICHA TÉCNICA RÁPIDA (Raza/Marca y Color) */}
            <View style={styles.specsRow}>
              <View style={styles.specBox}>
                <Text style={styles.specLabel}>
                  {alert.type === 'pet' ? 'RAZA' : 'MARCA / MODELO'}
                </Text>
                <Text style={styles.specValue}>{alert.brandOrBreed || 'No especificada'}</Text>
              </View>

              <View style={styles.specBox}>
                <Text style={styles.specLabel}>COLOR PRINCIPAL</Text>
                <Text style={styles.specValue}>{alert.color || 'No especificado'}</Text>
              </View>
            </View>

            {/* 4. SEÑAS PARTICULARES Y CARACTERÍSTICAS DISTINTIVAS (CRÍTICO) */}
            <View style={styles.featuresCard}>
              <View style={styles.featuresHeader}>
                <Text style={styles.featuresIcon}>🔍</Text>
                <Text style={styles.featuresTitle}>SEÑAS PARTICULARES Y DETALLES</Text>
              </View>
              <Text style={styles.featuresBody}>
                {alert.features || alert.description}
              </Text>
              {alert.distinctiveMarkPhotoUri ? (
                <View style={styles.markPhotoWrap}>
                  <Image
                    source={{ uri: alert.distinctiveMarkPhotoUri }}
                    style={styles.markPhotoImg}
                    contentFit="cover"
                    transition={200}
                  />
                  <Text style={styles.markPhotoCaption}>
                    📸 Foto de seña particular única (prueba de reconocimiento)
                  </Text>
                </View>
              ) : null}
            </View>

            {/* 5. GEOLOCALIZACIÓN Y DISTANCIA TÁCTICA (Solo si está en alerta activa) */}
            {isInActiveAlert && (
              <View style={styles.telemetryCard}>
                <Text style={styles.telemetryHeader}>📍 LUGAR DE EXTRAVÍO Y DISTANCIA</Text>
                
                <View style={styles.telemetryRow}>
                  <Text style={styles.telemetryKey}>Dirección:</Text>
                  <Text style={styles.telemetryVal}>{alert.address || 'Ubicación en el radar'}</Text>
                </View>

                {distanceMeters !== null && (
                  <View style={styles.telemetryRow}>
                    <Text style={styles.telemetryKey}>Distancia desde ti:</Text>
                    <Text style={[styles.telemetryVal, { color: '#38bdf8', fontWeight: '800' }]}>
                      📏 {distanceMeters < 1000 ? `${distanceMeters} metros` : `${(distanceMeters / 1000).toFixed(1)} km`}
                    </Text>
                  </View>
                )}

                <View style={styles.telemetryRow}>
                  <Text style={styles.telemetryKey}>Coordenadas GPS:</Text>
                  <Text style={styles.telemetryVal}>
                    {alert.latitude.toFixed(5)}, {alert.longitude.toFixed(5)}
                  </Text>
                </View>
              </View>
            )}

            {/* 6. DUEÑO Y CONTACTO DE EMERGENCIA */}
            <View style={styles.ownerCard}>
              <View style={styles.ownerHeader}>
                <View style={styles.avatar}>
                  <Text style={{ fontSize: 18 }}>👤</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ownerName}>{alert.reportedBy || 'Usuario Comunitario'}</Text>
                  <Text style={styles.ownerStatus}>✅ Cuenta Verificada en La Bóveda</Text>
                </View>
              </View>

              {alert.contactPhone && (
                <View style={styles.contactPhoneRow}>
                  <Text style={styles.contactPhoneLabel}>Línea de contacto directo:</Text>
                  <Text style={styles.contactPhoneText}>📞 {alert.contactPhone}</Text>
                </View>
              )}
            </View>

            {/* 7. BOTONES DE ACCIÓN INMEDIATA */}
            <View style={styles.actionsContainer}>
              {isInActiveAlert ? (
                /* Si el objeto SÍ está en alerta -> Botón para reportar avistamiento */
                <InteractivePressable
                  style={styles.btnPrimary}
                  onPress={handleOpenLiveCamera}
                  activeScale={0.95}
                  activeTranslateY={2.5}
                  feedbackMode="spring">
                  <Text style={styles.btnPrimaryIcon}>👁️</Text>
                  <View>
                    <Text style={styles.btnPrimaryTitle}>¡Lo vi! Reportar Avistamiento</Text>
                    <Text style={styles.btnPrimarySubtitle}>
                      Tomar foto certificada en vivo con GPS
                    </Text>
                  </View>
                </InteractivePressable>
              ) : onEmitAlert ? (
                /* Si el objeto NO está en alerta -> Reemplazar por Emitir Alerta rápida */
                <InteractivePressable
                  style={[styles.btnPrimary, { backgroundColor: '#FF6500', shadowColor: '#FF6500' }]}
                  onPress={() => {
                    onClose();
                    onEmitAlert();
                  }}
                  activeScale={0.95}
                  activeTranslateY={2.5}
                  feedbackMode="spring">
                  <Text style={styles.btnPrimaryIcon}>🚨</Text>
                  <View>
                    <Text style={styles.btnPrimaryTitle}>Emitir Alerta de Emergencia</Text>
                    <Text style={[styles.btnPrimarySubtitle, { color: '#FFF0E6' }]}>
                      Activar búsqueda en 1 km desde tu ubicación o mapa
                    </Text>
                  </View>
                </InteractivePressable>
              ) : null}

              {/* BOTÓN SECUNDARIO: "🎯 Centrar en el Mapa" */}
              <View style={styles.secondaryButtonsRow}>
                <InteractivePressable
                  style={styles.btnSecondary}
                  onPress={() => {
                    onClose();
                    onCenterMap();
                  }}
                  activeScale={0.95}
                  activeTranslateY={1.5}>
                  <Text style={styles.btnSecondaryText}>🎯 Centrar en Mapa</Text>
                </InteractivePressable>

                <InteractivePressable
                  style={[styles.btnSecondary, styles.btnShare]}
                  onPress={handleShare}
                  activeScale={0.95}
                  activeTranslateY={1.5}>
                  <Text style={styles.btnSecondaryText}>📢 Compartir</Text>
                </InteractivePressable>
              </View>

              {!isOwnerOfAlert && (
                <InteractivePressable
                  style={styles.btnReportUgc}
                  onPress={handleReportOrBlock}
                  activeScale={0.96}>
                  <Text style={styles.btnReportUgcText}>
                    🚩 Reportar contenido o bloquear usuario
                  </Text>
                </InteractivePressable>
              )}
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
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 16,
  },
  topHandleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  dragPill: {
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginLeft: 'auto',
    marginRight: 'auto',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  closeBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: 'bold',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 16,
  },
  imageContainer: {
    width: '100%',
    height: 240,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  placeholderEmoji: {
    fontSize: 56,
    marginBottom: 8,
  },
  placeholderText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
  imageBadgesRow: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  categoryBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryBadgeText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
  },
  urgencyBadge: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  urgencyBadgeText: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '800',
  },
  titleSection: {
    marginTop: 4,
  },
  titleText: {
    color: '#0B192C',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  identifierText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  timestampText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
  },
  specsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  specBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  specLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  specValue: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },
  featuresCard: {
    backgroundColor: '#FFF0E6',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  featuresHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  featuresIcon: {
    fontSize: 16,
  },
  featuresTitle: {
    color: '#FF6500',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  featuresBody: {
    color: '#0B192C',
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  telemetryCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  telemetryHeader: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  telemetryKey: {
    color: '#64748B',
    fontSize: 12,
  },
  telemetryVal: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  ownerCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ownerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ownerName: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '800',
  },
  ownerStatus: {
    color: '#16A34A',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  contactPhoneRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  contactPhoneLabel: {
    color: '#64748B',
    fontSize: 12,
  },
  contactPhoneText: {
    color: '#FF6500',
    fontSize: 13,
    fontWeight: '800',
  },
  actionsContainer: {
    gap: 12,
    marginTop: 4,
  },
  btnPrimary: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  btnPrimaryIcon: {
    fontSize: 24,
  },
  btnPrimaryTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  btnPrimarySubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    marginTop: 1,
  },
  secondaryButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnSecondary: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnShare: {
    backgroundColor: '#FFF0E6',
    borderColor: '#FFD7BE',
  },
  btnSecondaryText: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  btnReportUgc: {
    marginTop: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
  },
  btnReportUgcText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '800',
  },
  galleryStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
  },
  galleryStripThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#E2E8F0',
  },
  galleryStripThumbActive: {
    borderColor: '#FF6500',
  },
  galleryStripThumbImg: {
    width: '100%',
    height: '100%',
  },
  markPhotoWrap: {
    marginTop: 12,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  markPhotoImg: {
    width: '100%',
    height: 160,
  },
  markPhotoCaption: {
    color: '#9A3412',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFF7ED',
  },
});
