import React, { useState, useSyncExternalStore } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  PlanStore,
  formatCopPrice,
  getCategoryDisplayName,
} from '@/services/plan-store';
import { AuthStore } from '@/services/auth-store';
import { LEGAL_URLS } from '@/constants/legal';
import { AssetCategory } from '@/types/vault';

interface ProPaywallModalProps {
  visible: boolean;
  onClose: () => void;
  limitReason?: 'total_limit' | 'category_limit' | 'voluntary';
  blockedCategory?: AssetCategory;
  usedTotal?: number;
}

export function ProPaywallModal({
  visible,
  onClose,
  limitReason = 'voluntary',
  blockedCategory,
  usedTotal = 0,
}: ProPaywallModalProps) {
  const planConfig = useSyncExternalStore(PlanStore.subscribe, PlanStore.getConfig);
  const [selectedBilling, setSelectedBilling] = useState<'annual' | 'monthly'>('annual');
  const [isRestoring, setIsRestoring] = useState(false);

  const annualMonthlyEquivalent = Math.round(planConfig.proAnnualPriceCop / 12);
  const annualSavingsPct = Math.max(
    1,
    Math.round(
      (1 - planConfig.proAnnualPriceCop / (planConfig.proMonthlyPriceCop * 12)) * 100
    )
  );

  const storeLabel = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

  const getHeaderSubtitle = () => {
    if (limitReason === 'category_limit' && blockedCategory) {
      return `En el Plan Gratuito puedes proteger hasta ${planConfig.freeMaxPerCategory} registro en la categoría ${getCategoryDisplayName(
        blockedCategory
      )}. Con NOTAPPLONE Pro proteges todas tus pertenencias sin límites.`;
    }
    if (limitReason === 'total_limit') {
      return `Ya utilizaste tus ${usedTotal}/${planConfig.freeMaxTotalAssets} cupos gratuitos en la Bóveda. Actualiza a NOTAPPLONE Pro para proteger más mascotas, vehículos o familiares.`;
    }
    return `El Plan Gratuito incluye hasta ${planConfig.freeMaxTotalAssets} registros (${planConfig.freeMaxPerCategory} por categoría). Actualiza a NOTAPPLONE Pro para protección ilimitada.`;
  };

  const handleSubscribe = () => {
    const planLabel =
      selectedBilling === 'annual'
        ? `Plan Anual (${formatCopPrice(planConfig.proAnnualPriceCop)}/año)`
        : `Plan Mensual (${formatCopPrice(planConfig.proMonthlyPriceCop)}/mes)`;

    Alert.alert(
      'Suscripción NOTAPPLONE Pro',
      `Has seleccionado el ${planLabel}. El cobro seguro y renovación automática se procesará directamente a través de ${storeLabel} una vez publicada la versión oficial en la tienda.`,
      [{ text: 'Entendido' }]
    );
  };

  const handleRestorePurchases = async () => {
    setIsRestoring(true);
    try {
      await AuthStore.init();
      await PlanStore.syncFromSupabase(true);
      Alert.alert(
        'Verificación completada',
        'Hemos sincronizado el estado de tu cuenta y suscripción. Si ya cuentas con NOTAPPLONE Pro activo, tus cupos ilimitados quedarán habilitados al instante.'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}>
            {/* Encabezado */}
            <View style={styles.topRow}>
              <View style={styles.proPill}>
                <Ionicons name="sparkles" size={14} color="#FF6500" />
                <Text style={styles.proPillText}>NOTAPPLONE PRO</Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                accessibilityLabel="Cerrar ventana de plan Pro">
                <Ionicons name="close" size={20} color="#0B192C" />
              </TouchableOpacity>
            </View>

            <Text style={styles.title}>Protege todo lo que amas sin límites</Text>
            <Text style={styles.subtitle}>{getHeaderSubtitle()}</Text>

            {/* Beneficios */}
            <View style={styles.benefitsCard}>
              {[
                {
                  icon: 'infinite-outline' as const,
                  title: 'Bóveda sin límites de cupos',
                  desc: 'Registra múltiples mascotas, vehículos, bicicletas, comercios y familiares.',
                },
                {
                  icon: 'radio-outline' as const,
                  title: 'Alertas comunitarias ilimitadas',
                  desc: 'Activa el radar hiperlocal de 1 km y notificaciones push al instante.',
                },
                {
                  icon: 'hardware-chip-outline' as const,
                  title: 'Múltiples rastreadores GPS',
                  desc: 'Vincula todos tus dispositivos GPS SinoTrack en una sola cuenta.',
                },
                {
                  icon: 'shield-checkmark-outline' as const,
                  title: 'Respaldo forense y fotográfico',
                  desc: 'Hasta 4 fotos en vivo, seña particular y validación prioritaria.',
                },
              ].map((item) => (
                <View key={item.title} style={styles.benefitRow}>
                  <View style={styles.benefitIconBox}>
                    <Ionicons name={item.icon} size={18} color="#FF6500" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.benefitTitle}>{item.title}</Text>
                    <Text style={styles.benefitDesc}>{item.desc}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Selector Mensual / Anual */}
            <View style={styles.plansCol}>
              <TouchableOpacity
                style={[
                  styles.planOption,
                  selectedBilling === 'annual' && styles.planOptionActive,
                ]}
                onPress={() => setSelectedBilling('annual')}
                activeOpacity={0.85}>
                <View style={styles.planRadio}>
                  <Ionicons
                    name={
                      selectedBilling === 'annual'
                        ? 'radio-button-on'
                        : 'radio-button-off'
                    }
                    size={20}
                    color={selectedBilling === 'annual' ? '#FF6500' : '#94A3B8'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.planTitleRow}>
                    <Text style={styles.planName}>Plan Anual</Text>
                    <View style={styles.saveBadge}>
                      <Text style={styles.saveBadgeText}>AHORRA {annualSavingsPct}%</Text>
                    </View>
                  </View>
                  <Text style={styles.planDetail}>
                    Equivale a {formatCopPrice(annualMonthlyEquivalent)} / mes
                  </Text>
                </View>
                <View style={styles.planPriceCol}>
                  <Text style={styles.planPrice}>
                    {formatCopPrice(planConfig.proAnnualPriceCop)}
                  </Text>
                  <Text style={styles.planPeriod}>/ año</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.planOption,
                  selectedBilling === 'monthly' && styles.planOptionActive,
                ]}
                onPress={() => setSelectedBilling('monthly')}
                activeOpacity={0.85}>
                <View style={styles.planRadio}>
                  <Ionicons
                    name={
                      selectedBilling === 'monthly'
                        ? 'radio-button-on'
                        : 'radio-button-off'
                    }
                    size={20}
                    color={selectedBilling === 'monthly' ? '#FF6500' : '#94A3B8'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planName}>Plan Mensual</Text>
                  <Text style={styles.planDetail}>Cancela cuando quieras</Text>
                </View>
                <View style={styles.planPriceCol}>
                  <Text style={styles.planPrice}>
                    {formatCopPrice(planConfig.proMonthlyPriceCop)}
                  </Text>
                  <Text style={styles.planPeriod}>/ mes</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Botón Principal */}
            <TouchableOpacity
              style={styles.ctaButton}
              onPress={handleSubscribe}
              activeOpacity={0.88}>
              <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.ctaButtonText}>
                Activar NOTAPPLONE Pro (
                {selectedBilling === 'annual' ? 'Anual' : 'Mensual'})
              </Text>
            </TouchableOpacity>

            {/* Botón obligatorio de Restaurar Compras (Apple Guideline 3.1.1) */}
            <TouchableOpacity
              style={styles.restoreBtn}
              onPress={handleRestorePurchases}
              disabled={isRestoring}
              activeOpacity={0.75}>
              <Text style={styles.restoreBtnText}>
                {isRestoring ? 'Sincronizando suscripción...' : 'Restaurar compras'}
              </Text>
            </TouchableOpacity>

            {/* Nota legal de renovación automática + enlaces requeridos */}
            <Text style={styles.legalNote}>
              La suscripción se cobra a tu cuenta de {storeLabel} y se renueva automáticamente
              salvo que la canceles al menos 24 horas antes del final del periodo vigente.
            </Text>
            <View style={styles.legalLinksRow}>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.termsOfUse)}>
                <Text style={styles.legalLink}>Términos de Uso</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>•</Text>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.privacyPolicy)}>
                <Text style={styles.legalLink}>Política de Privacidad</Text>
              </TouchableOpacity>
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
    backgroundColor: 'rgba(11, 25, 44, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 28,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  proPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  proPillText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#0B192C',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  subtitle: {
    color: '#64748B',
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 16,
  },
  benefitsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
    marginBottom: 16,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  benefitIconBox: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitTitle: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  benefitDesc: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  plansCol: {
    gap: 10,
    marginBottom: 16,
  },
  planOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  planOptionActive: {
    borderColor: '#FF6500',
    backgroundColor: '#FFF9F5',
  },
  planRadio: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  planName: {
    color: '#0B192C',
    fontSize: 14.5,
    fontWeight: '900',
  },
  saveBadge: {
    backgroundColor: '#FF6500',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  saveBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  planDetail: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },
  planPriceCol: {
    alignItems: 'flex-end',
  },
  planPrice: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '900',
  },
  planPeriod: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  ctaButton: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 15,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 4,
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
  restoreBtn: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  restoreBtnText: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  legalNote: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 2,
  },
  legalLinksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  legalLink: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '700',
  },
  legalDot: {
    color: '#94A3B8',
    fontSize: 12,
  },
});
