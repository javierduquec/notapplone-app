import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Animated,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlertItem } from '@/types/radar';
import { RadarStore } from '@/services/radar-store';
import { AuthStore, COMMUNITY_USERS } from '@/services/auth-store';
import { InteractivePressable, EMIL_EASING } from '@/components/ui/InteractivePressable';

export interface RateHelpersModalProps {
  visible: boolean;
  alert: AlertItem | null;
  onClose: () => void;
  onAlertClosedAndRated?: (alertId: string, ratedCount: number) => void;
}

interface HelperBase {
  userId: string;
  name: string;
  avatar: string;
  badge: string;
  photoUri?: string;
  sightingNote?: string;
}

const FEEDBACK_TAGS = [
  '📸 Foto decisiva',
  '⚡ Aviso oportuno',
  '🎯 Ubicación exacta',
  '🤝 Solidaridad vecinal',
  '🔍 Señas claras',
];

export const RateHelpersModal: React.FC<RateHelpersModalProps> = ({
  visible,
  alert,
  onClose,
  onAlertClosedAndRated,
}) => {
  const [backdropAnim] = useState(() => new Animated.Value(0));
  const [cardTranslateY] = useState(() => new Animated.Value(300));
  const [ratingsState, setRatingsState] = useState<Record<string, { stars: number; tag: string }>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Animaciones de entrada al hacerse visible
  useEffect(() => {
    if (visible && alert) {
      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 220,
          easing: EMIL_EASING.outExpo,
          useNativeDriver: true,
        }),
        Animated.spring(cardTranslateY, {
          toValue: 0,
          tension: 280,
          friction: 14,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      backdropAnim.setValue(0);
      cardTranslateY.setValue(300);
    }
  }, [visible, alert, backdropAnim, cardTranslateY]);

  // Lista base de vecinos colaboradores calculada puramente sin efectos secundarios
  const initialHelpers = useMemo((): HelperBase[] => {
    if (!alert) return [];

    const alertSightings = RadarStore.getSightingsForAlert(alert.id);
    const helperList: HelperBase[] = [];
    const seenUserNames = new Set<string>();

    alertSightings.forEach((sighting) => {
      const reporterName = sighting.reportedBy || 'Vecino Solidario';
      if (!seenUserNames.has(reporterName)) {
        seenUserNames.add(reporterName);

        const matchedUser = COMMUNITY_USERS.find(
          (u) =>
            u.name.toLowerCase().includes(reporterName.toLowerCase()) ||
            reporterName.toLowerCase().includes(u.name.toLowerCase())
        );

        helperList.push({
          userId: matchedUser ? matchedUser.id : 'usr-102',
          name: matchedUser ? matchedUser.name : reporterName,
          avatar: matchedUser ? matchedUser.avatar : '👩',
          badge: matchedUser ? matchedUser.badge : 'Aporte Ciudadano',
          photoUri: sighting.photoUri,
          sightingNote: sighting.address || 'Avistamiento reportado con cámara',
        });
      }
    });

    // Si no hubo avistamientos durante la prueba, se facilitan perfiles de vecinos clave para probar la calificación
    if (helperList.length === 0) {
      helperList.push({
        userId: 'usr-102',
        name: 'Valeria Gómez',
        avatar: '👩',
        badge: 'Vecina Solidaria (Reportó avistamiento)',
        photoUri:
          alert.photoUri ||
          'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=400&q=80',
        sightingNote: 'Avistamiento fotográfico verificado en Av. Principal',
      });
      helperList.push({
        userId: 'usr-103',
        name: 'Esteban Rocha',
        avatar: '🚴',
        badge: 'Ciclista Urbano (Patrulla en ciclorruta)',
      });
    }

    return helperList;
  }, [alert]);

  if (!visible || !alert) return null;

  const getSelectedStars = (userId: string) => {
    return ratingsState[userId]?.stars ?? 5;
  };

  const getSelectedTag = (userId: string) => {
    return ratingsState[userId]?.tag ?? '📸 Foto decisiva';
  };

  const handleSelectStars = (userId: string, stars: number) => {
    setRatingsState((prev) => ({
      ...prev,
      [userId]: {
        stars,
        tag: prev[userId]?.tag ?? '📸 Foto decisiva',
      },
    }));
  };

  const handleSelectTag = (userId: string, tag: string) => {
    setRatingsState((prev) => ({
      ...prev,
      [userId]: {
        stars: prev[userId]?.stars ?? 5,
        tag,
      },
    }));
  };

  const handleConfirmAndCloseAlert = () => {
    setIsSubmitting(true);

    // 1. Aplicar las calificaciones de estrellas a cada colaborador en AuthStore
    initialHelpers.forEach((helper) => {
      const stars = getSelectedStars(helper.userId);
      const tag = getSelectedTag(helper.userId);
      AuthStore.rateUser(helper.userId, stars, tag, alert.title);
    });

    // 2. Dar por finalizada / resuelta la alerta en el radar con éxito
    RadarStore.cancelAlert(alert.id, 'Recuperado con éxito y ayudas comunitarias calificadas');

    // 3. Callback al componente padre
    setTimeout(() => {
      setIsSubmitting(false);
      onAlertClosedAndRated?.(alert.id, initialHelpers.length);
      onClose();
    }, 250);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
        <Animated.View
          style={[
            styles.modalContainer,
            { transform: [{ translateY: cardTranslateY }] },
          ]}>
          {/* Cabecera festiva de resolución */}
          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Ionicons name="checkmark-circle" size={32} color="#10b981" />
            </View>
            <View style={styles.headerInfo}>
              <Text style={styles.preTitle}>¡ENHORABUENA! BIEN RECUPERADO</Text>
              <Text style={styles.title} numberOfLines={1}>
                {alert.title}
              </Text>
            </View>
            <InteractivePressable
              onPress={onClose}
              style={styles.closeBtn}
              activeScale={0.9}>
              <Ionicons name="close" size={20} color="#94a3b8" />
            </InteractivePressable>
          </View>

          <Text style={styles.leadText}>
            Tu alerta ha concluido exitosamente. Evalúa a los vecinos que aportaron
            fotografías e información clave para recompensar su ayuda con estrellas comunitarias:
          </Text>

          {/* Lista scrolleable de vecinos para calificar */}
          <ScrollView
            style={styles.scrollList}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            {initialHelpers.map((helper: HelperBase) => {
              const matchedUser = AuthStore.getUserById(helper.userId);
              const currentRating = matchedUser?.rating ?? 5.0;
              const selectedStars = getSelectedStars(helper.userId);
              const selectedTag = getSelectedTag(helper.userId);

              return (
                <View key={helper.userId} style={styles.helperCard}>
                  {/* Fila del vecino */}
                  <View style={styles.helperTopRow}>
                    <View style={styles.avatarBox}>
                      <Text style={styles.avatarEmoji}>{helper.avatar}</Text>
                    </View>
                    <View style={styles.helperIdentityCol}>
                      <Text style={styles.helperName}>{helper.name}</Text>
                      <Text style={styles.helperBadge}>{helper.badge}</Text>
                      <View style={styles.currentRatingRow}>
                        <Ionicons name="star" size={12} color="#f59e0b" />
                        <Text style={styles.currentRatingText}>
                          {currentRating.toFixed(1)} de reputación comunitaria
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Foto aportada si existe */}
                  {helper.photoUri && (
                    <View style={styles.photoProofContainer}>
                      <Image
                        source={{ uri: helper.photoUri }}
                        style={styles.sightingPhotoThumb}
                      />
                      <View style={styles.photoProofMeta}>
                        <View style={styles.verifiedChip}>
                          <Ionicons name="camera" size={11} color="#0284c7" />
                          <Text style={styles.verifiedChipText}>
                            FOTO EN VIVO VERIFICADA
                          </Text>
                        </View>
                        <Text style={styles.photoNoteText} numberOfLines={2}>
                          {helper.sightingNote || 'Avistamiento reportado con GPS'}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Selector interactivo de 5 estrellas */}
                  <View style={styles.starsSelectorBox}>
                    <Text style={styles.starsLabel}>
                      ¿Qué tan útil fue su aporte?
                    </Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((starVal) => {
                        const isFilled = starVal <= selectedStars;
                        return (
                          <InteractivePressable
                            key={starVal}
                            onPress={() => handleSelectStars(helper.userId, starVal)}
                            style={styles.starTouchTarget}
                            activeScale={0.82}
                            feedbackMode="spring">
                            <Ionicons
                              name={isFilled ? 'star' : 'star-outline'}
                              size={28}
                              color={isFilled ? '#f59e0b' : '#475569'}
                            />
                          </InteractivePressable>
                        );
                      })}
                      <Text style={styles.starNumberVal}>
                        {selectedStars} / 5
                      </Text>
                    </View>
                  </View>

                  {/* Etiquetas rápidas de reconocimiento */}
                  <View style={styles.tagsContainer}>
                    <Text style={styles.tagsLabel}>Destacar mérito cívico:</Text>
                    <View style={styles.tagsRow}>
                      {FEEDBACK_TAGS.map((tag) => {
                        const isSelected = selectedTag === tag;
                        return (
                          <InteractivePressable
                            key={tag}
                            onPress={() => handleSelectTag(helper.userId, tag)}
                            style={[
                              styles.tagChip,
                              isSelected && styles.tagChipSelected,
                            ]}
                            activeScale={0.94}>
                            <Text
                              style={[
                                styles.tagText,
                                isSelected && styles.tagTextSelected,
                              ]}>
                              {tag}
                            </Text>
                          </InteractivePressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          {/* Botón de Confirmación Principal */}
          <View style={styles.footer}>
            <InteractivePressable
              style={styles.btnConfirm}
              onPress={handleConfirmAndCloseAlert}
              disabled={isSubmitting}
              activeScale={0.96}
              activeTranslateY={2}
              feedbackMode="spring">
              <Ionicons name="ribbon" size={20} color="#ffffff" />
              <Text style={styles.btnConfirmText}>
                {isSubmitting
                  ? 'Guardando reputación...'
                  : 'Guardar Calificaciones y Cerrar Alerta'}
              </Text>
            </InteractivePressable>
            <InteractivePressable
              style={styles.btnSkip}
              onPress={() => {
                RadarStore.cancelAlert(alert.id, 'Cerrado sin calificar');
                onClose();
              }}
              activeScale={0.97}>
              <Text style={styles.btnSkipText}>Cerrar sin calificar por ahora</Text>
            </InteractivePressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    maxHeight: '90%',
    paddingTop: 18,
    paddingBottom: 28,
    paddingHorizontal: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
  },
  preTitle: {
    color: '#16A34A',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  title: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 1,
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
  leadText: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 14,
  },
  scrollList: {
    maxHeight: 400,
  },
  scrollContent: {
    gap: 14,
    paddingBottom: 8,
  },
  helperCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  helperTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FFD7BE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: {
    fontSize: 22,
  },
  helperIdentityCol: {
    flex: 1,
  },
  helperName: {
    color: '#0B192C',
    fontSize: 14.5,
    fontWeight: '900',
  },
  helperBadge: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 1,
  },
  currentRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  currentRatingText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
  photoProofContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 8,
    gap: 10,
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sightingPhotoThumb: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  photoProofMeta: {
    flex: 1,
  },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginBottom: 3,
  },
  verifiedChipText: {
    color: '#FF6500',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  photoNoteText: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 14,
  },
  starsSelectorBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  starsLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  starTouchTarget: {
    padding: 4,
  },
  starNumberVal: {
    color: '#FF6500',
    fontSize: 14,
    fontWeight: '900',
    marginLeft: 6,
  },
  tagsContainer: {
    marginTop: 2,
  },
  tagsLabel: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '700',
    marginBottom: 6,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tagChipSelected: {
    backgroundColor: '#FFF0E6',
    borderColor: '#FF6500',
  },
  tagText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  tagTextSelected: {
    color: '#FF6500',
    fontWeight: '800',
  },
  footer: {
    marginTop: 14,
    gap: 8,
  },
  btnConfirm: {
    backgroundColor: '#0B192C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 999,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  btnConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  btnSkip: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  btnSkipText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
});
