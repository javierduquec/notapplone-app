import React, { useState, useEffect, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  Alert,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { VaultStore } from '@/services/vault-store';
import { RadarStore } from '@/services/radar-store';
import { AuthStore } from '@/services/auth-store';
import { PlanStore, isUserPro } from '@/services/plan-store';
import { AssetCategory, RegisteredAsset } from '@/types/vault';
import { InteractivePressable } from '@/components/ui/InteractivePressable';
import { GpsLinkModal } from '@/components/vault/GpsLinkModal';
import { LiveAssetCameraModal, LiveAssetCaptureResult } from '@/components/vault/LiveAssetCameraModal';
import { EmitAlertLocationModal } from '@/components/vault/EmitAlertLocationModal';
import { ProPaywallModal } from '@/components/subscription/ProPaywallModal';
import { uploadAssetPhotoToCloud } from '@/lib/storage';

type FilterCategory = 'all' | AssetCategory;

export default function BovedaScreen() {
  const router = useRouter();
  const allAssets = useSyncExternalStore(VaultStore.subscribe, VaultStore.getAssets);
  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);
  const activeAlerts = useSyncExternalStore(RadarStore.subscribe, RadarStore.getAlerts);
  const planConfig = useSyncExternalStore(PlanStore.subscribe, PlanStore.getConfig);
  const isPro = isUserPro(authState.user);

  const [selectedFilter, setSelectedFilter] = useState<FilterCategory>('all');
  const [selectedAssetForGps, setSelectedAssetForGps] = useState<RegisteredAsset | null>(null);
  const [assetToRecover, setAssetToRecover] = useState<RegisteredAsset | null>(null);
  const [assetToEmitAlert, setAssetToEmitAlert] = useState<RegisteredAsset | null>(null);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallReason, setPaywallReason] = useState<'total_limit' | 'voluntary'>('voluntary');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshVault = async () => {
    setIsRefreshing(true);
    try {
      if (authState.user?.id) {
        await VaultStore.syncFromSupabase(authState.user.id);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  // Sincronizar bóveda personal y configuración de plan desde Supabase al abrir
  useEffect(() => {
    PlanStore.syncFromSupabase();
    if (authState.user?.id) {
      VaultStore.syncFromSupabase(authState.user.id);
    }
  }, [authState.user?.id]);

  // Filtrar estrictamente por dueño (cuentas reales ven su propia bóveda vacía al inicio)
  const assets = React.useMemo(
    () => VaultStore.getAssetsForUser(authState.user.id, authState.role),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allAssets, authState.user.id, authState.role]
  );

  const filteredAssets =
    selectedFilter === 'all'
      ? assets
      : assets.filter((item) => item.type === selectedFilter);

  const handleCaptureRecoveryPhoto = async (result: LiveAssetCaptureResult) => {
    if (!assetToRecover) return;

    const target = assetToRecover;
    setAssetToRecover(null);

    const cloudRecoveryUri = await uploadAssetPhotoToCloud(
      result.photoUri,
      'recoveries',
      authState.user.id
    );

    VaultStore.markAsRecovered(target.id, {
      recoveryPhotoUri: cloudRecoveryUri,
      recoveryForensicHash: result.sha256Hash,
      recoveryNotes: `Recuperado por ${authState.user.name} el ${new Date(
        result.capturedAtIso
      ).toLocaleDateString()}`,
    });

    // Cerrar cualquier alerta activa en el Radar asociada a este bien o IMEI
    const matchingAlerts = activeAlerts.filter(
      (a) =>
        (target.gpsImei && a.gpsImei === target.gpsImei) ||
        a.title === target.identifier
    );
    for (const al of matchingAlerts) {
      RadarStore.resolveAlert(al.id, 'Recuperado por el titular con foto en vivo.');
    }

    Alert.alert(
      '🎉 ¡Pertenencia Marcada como Recuperada!',
      `Se ha guardado el registro de recuperación de "${target.identifier}" con tu fotografía en vivo y sello forense. La alerta comunitaria fue cerrada.`
    );
  };

  const getStatusBadge = (status: RegisteredAsset['status']) => {
    switch (status) {
      case 'verified':
        return {
          label: 'PROTEGIDO',
          color: '#16A34A',
          bg: '#F0FDF4',
          border: '#BBF7D0',
          icon: 'shield-checkmark',
        };
      case 'pending':
        return {
          label: 'EN REVISIÓN',
          color: '#D97706',
          bg: '#FEF3C7',
          border: '#FDE68A',
          icon: 'time',
        };
      case 'rejected':
        return {
          label: 'RECHAZADO',
          color: '#DC2626',
          bg: '#FEF2F2',
          border: '#FECACA',
          icon: 'alert-circle',
        };
      case 'recovered':
        return {
          label: 'RECUPERADO',
          color: '#047857',
          bg: '#ECFDF5',
          border: '#6EE7B7',
          icon: 'ribbon',
        };
    }
  };

  const getCategoryMeta = (type: RegisteredAsset['type']) => {
    switch (type) {
      case 'pet':
        return { emoji: '🐶', label: 'MASCOTA' };
      case 'vehicle':
        return { emoji: '🚗', label: 'VEHÍCULO' };
      case 'bicycle':
        return { emoji: '🚲', label: 'MOVILIDAD' };
      case 'business':
        return { emoji: '🏪', label: 'COMERCIO' };
      case 'person':
        return { emoji: '👤', label: 'PARIENTE' };
      case 'truck':
        return { emoji: '🚛', label: 'CAMIÓN' };
    }
  };

  const filterTabs: { id: FilterCategory; label: string; emoji: string }[] = [
    { id: 'all', label: `Todos (${assets.length})`, emoji: '📦' },
    { id: 'pet', label: 'Mascotas', emoji: '🐶' },
    { id: 'vehicle', label: 'Vehículos', emoji: '🚗' },
    { id: 'bicycle', label: 'Movilidad', emoji: '🚲' },
    { id: 'business', label: 'Comercios', emoji: '🏪' },
    { id: 'person', label: 'Personas', emoji: '👤' },
    { id: 'truck', label: 'Camiones', emoji: '🚛' },
  ];

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <InteractivePressable
            style={styles.radarButton}
            onPress={() => router.push('/radar')}
            activeScale={0.92}
            accessibilityLabel="Ir al mapa del radar">
            <Ionicons name="map" size={14} color="#FFFFFF" />
            <Text style={styles.radarButtonText}>Radar Satelital</Text>
          </InteractivePressable>

          <View style={styles.headerRightActions}>
            <InteractivePressable
              style={styles.headerPillBtn}
              onPress={() => router.push('/')}
              activeScale={0.92}
              accessibilityLabel="Volver al inicio">
              <Ionicons name="home-outline" size={14} color="#0B192C" />
              <Text style={styles.headerPillText}>Inicio</Text>
            </InteractivePressable>

            <InteractivePressable
              style={styles.headerPillBtn}
              onPress={() => router.push('/completar-perfil' as any)}
              activeScale={0.92}
              accessibilityLabel="Ver perfil y datos del titular">
              <Ionicons name="person-outline" size={14} color="#0B192C" />
              <Text style={styles.headerPillText}>Perfil</Text>
            </InteractivePressable>

            <InteractivePressable
              style={styles.headerPillBtn}
              onPress={handleRefreshVault}
              activeScale={0.92}
              accessibilityLabel="Actualizar datos y GPS de la bóveda">
              <Ionicons name="refresh" size={14} color="#FF6500" />
              <Text style={styles.headerPillText}>Actualizar</Text>
            </InteractivePressable>
          </View>
        </View>

        <Text style={styles.title}>Bóveda de Bienes</Text>
        <Text style={styles.subtitle}>
          Pertenencias, mascotas y parientes protegidos con respaldo documental y radar de 1 km.
        </Text>

        {/* Barra de Estado de Plan Gratuito / Pro */}
        <TouchableOpacity
          style={[styles.planStatusBar, isPro && styles.planStatusBarPro]}
          onPress={() => {
            if (!isPro) {
              setPaywallReason('voluntary');
              setPaywallVisible(true);
            }
          }}
          activeOpacity={isPro ? 1 : 0.85}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.planStatusTitle, isPro && { color: '#047857' }]}>
              {isPro
                ? '⭐ NOTAPPLONE Pro • Cupos ilimitados'
                : `Plan Gratuito • ${assets.length}/${planConfig.freeMaxTotalAssets} cupos usados`}
            </Text>
            <Text style={styles.planStatusSub}>
              {isPro
                ? 'Protección ilimitada activa en tu cuenta.'
                : `Máx. ${planConfig.freeMaxPerCategory} por categoría diferente.`}
            </Text>
          </View>
          {!isPro && (
            <View style={styles.planProPill}>
              <Ionicons name="sparkles" size={11} color="#FFFFFF" />
              <Text style={styles.planProPillText}>Ser Pro</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Botón Bento Principal: Registrar Nuevo Objeto */}
        <InteractivePressable
          style={styles.addAssetButton}
          onPress={() => {
            if (!AuthStore.isProfileCompleted()) {
              router.push({
                pathname: '/completar-perfil' as any,
                params: { returnTo: 'registrar-objeto' },
              });
              return;
            }
            const eligibility = PlanStore.evaluateRegistrationEligibility(authState.user, assets);
            if (!eligibility.allowed) {
              setPaywallReason('total_limit');
              setPaywallVisible(true);
              return;
            }
            router.push('/registrar-objeto');
          }}
          activeScale={0.97}
          activeTranslateY={2}
          feedbackMode="spring"
          accessibilityLabel="Registrar nuevo objeto o pariente">
          <View style={styles.addAssetIconCircle}>
            <Ionicons name="add" size={24} color="#FF6500" />
          </View>
          <View style={styles.addAssetTextCol}>
            <Text style={styles.addAssetButtonTitle}>Registrar Nuevo Objeto / Pariente</Text>
            <Text style={styles.addAssetButtonSub}>
              Mascota, vehículo, bicicleta, comercio, pariente o camión
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </InteractivePressable>

        {/* Barra de Filtros por Categoría */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}>
          {filterTabs.map((tab) => {
            const isActive = selectedFilter === tab.id;
            return (
              <InteractivePressable
                key={tab.id}
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => setSelectedFilter(tab.id)}
                activeScale={0.92}>
                <Text style={styles.filterChipEmoji}>{tab.emoji}</Text>
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                  {tab.label}
                </Text>
              </InteractivePressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Lista de Objetos en Bento Grid */}
      <FlatList
        data={filteredAssets}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={isRefreshing}
        onRefresh={handleRefreshVault}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyEmojiCircle}>
              <Text style={styles.emptyEmoji}>🔐</Text>
            </View>
            <Text style={styles.emptyTitle}>No hay registros en esta categoría</Text>
            <Text style={styles.emptySubtitle}>
              Pulsa &quot;Registrar Nuevo Objeto&quot; para añadir mascotas, vehículos, comercios o parientes protegidos.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const normItemId = (item.identifier || '').trim().toLowerCase();
          const isInActiveAlert = activeAlerts.some((a) => {
            if (item.gpsImei && a.gpsImei && item.gpsImei === a.gpsImei) return true;
            const normTitle = (a.title || '').trim().toLowerCase();
            const normId = (a.identifier || '').trim().toLowerCase();
            return (
              (normTitle.length > 0 && normTitle === normItemId) ||
              (normId.length > 0 && normId === normItemId)
            );
          });
          const badge = isInActiveAlert
            ? {
                label: 'EN ALERTA',
                color: '#DC2626',
                bg: '#FEF2F2',
                border: '#FECACA',
                icon: 'alert-circle',
              }
            : getStatusBadge(item.status);
          const meta = getCategoryMeta(item.type);

          return (
            <View style={styles.assetCard}>
              {/* Header de la tarjeta Bento */}
              <View style={styles.cardHeader}>
                <View style={styles.typeBadge}>
                  <Text style={styles.typeEmoji}>{meta.emoji}</Text>
                  <Text style={styles.typeLabel}>{meta.label}</Text>
                </View>

                <View style={styles.cardHeaderRight}>
                  <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                    <Ionicons name={badge.icon as any} size={12} color={badge.color} style={{ marginRight: 4 }} />
                    <Text style={[styles.statusBadgeText, { color: badge.color }]}>
                      {badge.label}
                    </Text>
                  </View>

                  <InteractivePressable
                    style={styles.btnDeleteAsset}
                    activeScale={0.9}
                    accessibilityLabel={`Eliminar ${item.identifier} de la bóveda`}
                    onPress={() => {
                      Alert.alert(
                        '⚠️ ¿Eliminar de La Bóveda?',
                        `¿Estás seguro de que deseas borrar "${item.identifier}" de tu bóveda?\n\nSe perderán todos los datos, fotografías y registros asociados, y tendrás que registrar uno de nuevo.`,
                        [
                          { text: 'Cancelar', style: 'cancel' },
                          {
                            text: 'Sí, Eliminar',
                            style: 'destructive',
                            onPress: () => {
                              // Si el objeto tenía una alerta activa, cerrarla también en el radar
                              const matchingAlert = activeAlerts.find((a) => {
                                if (item.gpsImei && a.gpsImei && item.gpsImei === a.gpsImei) return true;
                                const normTitle = (a.title || '').trim().toLowerCase();
                                const normId = (a.identifier || '').trim().toLowerCase();
                                return (
                                  (normTitle.length > 0 && normTitle === normItemId) ||
                                  (normId.length > 0 && normId === normItemId)
                                );
                              });
                              if (matchingAlert) {
                                RadarStore.resolveAlert(matchingAlert.id);
                              }
                              VaultStore.deleteAsset(item.id);
                            },
                          },
                        ]
                      );
                    }}>
                    <Ionicons name="trash-outline" size={15} color="#DC2626" />
                  </InteractivePressable>
                </View>
              </View>

              {/* Cuerpo de la tarjeta Bento */}
              <View style={styles.cardBody}>
                <Image source={{ uri: item.photoUri }} style={styles.assetThumb} />

                <View style={styles.assetDetails}>
                  <Text style={styles.assetIdentifier} numberOfLines={1}>
                    {item.identifier}
                  </Text>
                  <Text style={styles.assetSub}>
                    {item.brandOrBreed} • {item.color}
                  </Text>

                  {/* Metadatos Específicos por Categoría en Pills Bento */}
                  <View style={styles.metaChipsContainer}>
                    {/* Persona: DNI Confidencial + Parentesco + Edad */}
                    {item.type === 'person' && (
                      <>
                        <View style={styles.privateDniChip}>
                          <Text style={styles.privateDniChipText}>
                            🔒 DNI: {item.nationalIdNumber ? `${item.nationalIdNumber.substring(0, 3)}****` : 'Protegido'}
                          </Text>
                        </View>
                        {item.age && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText}>👤 {item.age} años</Text>
                          </View>
                        )}
                        {item.medicalConditions && (
                          <View style={styles.medicalAlertTag}>
                            <Text style={styles.medicalAlertTagText} numberOfLines={1}>
                              🩺 {item.medicalConditions}
                            </Text>
                          </View>
                        )}
                      </>
                    )}

                    {/* Comercio: Alarma + Dirección + Teléfono */}
                    {item.type === 'business' && (
                      <>
                        {item.businessAddress && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText} numberOfLines={1}>
                              📍 {item.businessAddress}
                            </Text>
                          </View>
                        )}
                        {item.emergencyPhone && (
                          <View style={styles.emergencyTag}>
                            <Text style={styles.emergencyTagText} numberOfLines={1}>
                              📞 SOS: {item.emergencyPhone}
                            </Text>
                          </View>
                        )}
                      </>
                    )}

                    {/* Bicicleta: Tipo + Serial de marco */}
                    {item.type === 'bicycle' && (
                      <>
                        {item.serialNumber && (
                          <View style={styles.serialChip}>
                            <Text style={styles.serialChipText}>
                              🔢 Serial: {item.serialNumber}
                            </Text>
                          </View>
                        )}
                        {item.mobilitySubtype && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText}>
                              {item.mobilitySubtype === 'scooter'
                                ? '🛴 Monopatín'
                                : item.mobilitySubtype === 'ebike'
                                ? '⚡ E-Bike'
                                : '🚲 Bici'}
                            </Text>
                          </View>
                        )}
                      </>
                    )}

                    {/* Camión: Ejes + Remolque */}
                    {item.type === 'truck' && (
                      <>
                        {item.axleCount && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText}>🚛 {item.axleCount} Ejes</Text>
                          </View>
                        )}
                        {item.trailerPlate && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText}>📦 {item.trailerPlate}</Text>
                          </View>
                        )}
                      </>
                    )}

                    {/* Mascota: Sexo + Tamaño */}
                    {item.type === 'pet' && (
                      <>
                        {item.petSex && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText}>
                              {item.petSex === 'male' ? '♂️ Macho' : '♀️ Hembra'}
                            </Text>
                          </View>
                        )}
                        {item.petSize && (
                          <View style={styles.assetSpecTag}>
                            <Text style={styles.assetSpecTagText}>📏 {item.petSize}</Text>
                          </View>
                        )}
                      </>
                    )}
                  </View>

                  {item.features ? (
                    <Text style={styles.assetFeatures} numberOfLines={2}>
                      {item.features}
                    </Text>
                  ) : null}

                  {/* 📡 Sección GPS SinoTrack ST-905 (Opcional) */}
                  {item.hasGpsDevice ? (
                    <View style={styles.gpsActiveCardSection}>
                      <View style={styles.gpsLiveIndicatorDot} />
                      <View style={styles.gpsActiveTextCol}>
                        <Text style={styles.gpsActiveTitle}>
                          📡 SinoTrack 4G • ID {item.gpsImei}
                        </Text>
                        <Text style={styles.gpsActiveTelemetry}>
                          ⚡ {item.gpsSpeedKmh || 0} km/h • 🔋 {item.gpsBatteryLevel || 100}% • {item.gpsLastReport || 'En espera de señal'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.btnGpsSettings}
                        onPress={() => setSelectedAssetForGps(item)}>
                        <Text style={styles.btnGpsSettingsText}>Ajustes</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.btnConnectGpsPrompt}
                      onPress={() => setSelectedAssetForGps(item)}
                      activeOpacity={0.8}>
                      <Ionicons name="hardware-chip-outline" size={13} color="#FF6500" />
                      <Text style={styles.btnConnectGpsPromptText}>
                        📡 Vincular GPS SinoTrack (Opcional)
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Footer de la tarjeta con verificación documental y botón de alerta / recuperación */}
              {item.status === 'recovered' && item.recoveredAtIso && (
                <View style={styles.recoveryRecordBanner}>
                  {item.recoveryPhotoUri ? (
                    <Image source={{ uri: item.recoveryPhotoUri }} style={styles.recoveryThumb} />
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recoveryRecordTitle}>🎉 Recuperado por el Titular</Text>
                    <Text style={styles.recoveryRecordDate}>
                      Registrado el {new Date(item.recoveredAtIso).toLocaleDateString()} •{' '}
                      {new Date(item.recoveredAtIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              )}

              <View style={styles.cardFooter}>
                <View style={styles.docIndicatorRow}>
                  <Ionicons
                    name={
                      item.documentVerificationStatus === 'verified_match' ||
                      item.status === 'verified' ||
                      item.status === 'recovered'
                        ? 'checkmark-circle'
                        : 'document-text-outline'
                    }
                    size={15}
                    color={
                      item.documentVerificationStatus === 'verified_match' ||
                      item.status === 'verified' ||
                      item.status === 'recovered'
                        ? '#16A34A'
                        : '#64748B'
                    }
                  />
                  <Text style={styles.docCheck}>Doc:</Text>
                  <Text style={styles.docCheckStatus}>
                    {item.documentVerificationStatus === 'verified_match'
                      ? 'Validado QR'
                      : item.status === 'verified' || item.status === 'recovered'
                      ? 'Oficial'
                      : 'En revisión'}
                  </Text>
                </View>

                <View style={styles.footerActionsRow}>
                  {isInActiveAlert ? (
                    <InteractivePressable
                      style={styles.recoveredQuickBtn}
                      onPress={() => {
                        Alert.alert(
                          '🎉 Confirmar Recuperación',
                          `¿Ya recuperaste "${item.identifier}"?\n\nToma una fotografía en vivo como evidencia para guardar el registro oficial de recuperación y cerrar la alerta en toda la red y en la Central.`,
                          [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                              text: 'Tomar Foto en Vivo',
                              onPress: () => setAssetToRecover(item),
                            },
                          ]
                        );
                      }}
                      activeScale={0.94}
                      accessibilityLabel="Marcar pertenencia como recuperada con foto en vivo">
                      <Ionicons name="checkmark-done-circle" size={14} color="#047857" />
                      <Text style={styles.recoveredQuickText}>¡Ya la recuperé!</Text>
                    </InteractivePressable>
                  ) : (
                    <InteractivePressable
                      style={styles.emitAlertQuick}
                      onPress={() => setAssetToEmitAlert(item)}
                      activeScale={0.94}
                      activeTranslateY={1.5}
                      feedbackMode="spring"
                      accessibilityLabel="Emitir alerta en el radar de 1 km">
                      <Ionicons name="megaphone" size={13} color="#FF6500" />
                      <Text style={styles.emitAlertQuickText}>Emitir Alerta</Text>
                    </InteractivePressable>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />

      {/* Modal de Vinculación y Configuración SMS para SinoTrack 4G */}
      <GpsLinkModal
        visible={!!selectedAssetForGps}
        asset={selectedAssetForGps}
        onClose={() => setSelectedAssetForGps(null)}
      />

      {/* Modal de Cámara en Vivo para Evidencia de Recuperación */}
      <LiveAssetCameraModal
        visible={!!assetToRecover}
        mode="recovery_photo"
        expectedIdentifier={assetToRecover?.identifier || 'RECUPERADO'}
        assetType={assetToRecover?.type || 'pet'}
        onCaptureAssetPhoto={handleCaptureRecoveryPhoto}
        onCaptureDocument={() => {}}
        onClose={() => setAssetToRecover(null)}
      />

      {/* Modal de Selección de Ubicación (Mi GPS / Mapa / SinoTrack) al Emitir Alerta */}
      <EmitAlertLocationModal
        visible={!!assetToEmitAlert}
        asset={assetToEmitAlert}
        ownerId={authState.user.id}
        onClose={() => setAssetToEmitAlert(null)}
        onAlertEmitted={() => router.push('/radar')}
      />

      {/* Modal de Suscripción NOTAPPLONE Pro */}
      <ProPaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        limitReason={paywallReason}
        usedTotal={assets.length}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC', // Soft Cloud Alabaster de AGENTS.md
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 6,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  radarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0B192C',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 3,
  },
  radarButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  headerPillText: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '700',
  },
  vaultBadge: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  vaultBadgeText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  title: {
    color: '#0B192C', // Deep Cobalt Navy
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  subtitle: {
    color: '#64748B', // Cool Slate
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
    marginBottom: 12,
  },
  planStatusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  planStatusBarPro: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  planStatusTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
  },
  planStatusSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 1,
  },
  planProPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF6500',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  planProPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  addAssetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B192C',
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 4,
    marginBottom: 14,
  },
  addAssetIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addAssetTextCol: {
    flex: 1,
  },
  addAssetButtonTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
  addAssetButtonSub: {
    color: '#94A3B8',
    fontSize: 10.5,
    marginTop: 1,
  },
  filterScroll: {
    gap: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  filterChipActive: {
    backgroundColor: '#0B192C',
    borderColor: '#0B192C',
    shadowOpacity: 0.12,
  },
  filterChipEmoji: {
    fontSize: 13,
  },
  filterChipText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 2,
  },
  emptyEmojiCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyEmoji: {
    fontSize: 32,
  },
  emptyTitle: {
    color: '#0B192C',
    fontSize: 16.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: '#64748B',
    fontSize: 12.5,
    textAlign: 'center',
    maxWidth: 290,
    lineHeight: 17,
  },
  assetCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnDeleteAsset: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 5,
  },
  typeEmoji: {
    fontSize: 13,
  },
  typeLabel: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  cardBody: {
    flexDirection: 'row',
    gap: 14,
  },
  assetThumb: {
    width: 88,
    height: 88,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  assetDetails: {
    flex: 1,
    justifyContent: 'center',
  },
  assetIdentifier: {
    color: '#0B192C',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  assetSub: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  metaChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  privateDniChip: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  privateDniChipText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '800',
  },
  serialChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  serialChipText: {
    color: '#0B192C',
    fontSize: 10,
    fontWeight: '800',
  },
  assetSpecTag: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  assetSpecTagText: {
    color: '#0B192C',
    fontSize: 10,
    fontWeight: '700',
  },
  medicalAlertTag: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  medicalAlertTagText: {
    color: '#D97706',
    fontSize: 10,
    fontWeight: '800',
  },
  emergencyTag: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  emergencyTagText: {
    color: '#DC2626',
    fontSize: 10,
    fontWeight: '800',
  },
  assetFeatures: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 6,
    lineHeight: 16,
  },
  cardFooter: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  docIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  docCheck: {
    color: '#64748B',
    fontSize: 11,
  },
  docCheckStatus: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
  },
  liveCapturedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 6,
    gap: 3,
  },
  liveCapturedPillText: {
    color: '#059669',
    fontSize: 9.5,
    fontWeight: '800',
  },
  emitAlertQuick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF0E6',
    borderWidth: 1.5,
    borderColor: '#FF6500',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  emitAlertQuickText: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '900',
  },
  gpsActiveCardSection: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 10,
    gap: 8,
  },
  gpsLiveIndicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16A34A',
  },
  gpsActiveTextCol: {
    flex: 1,
  },
  gpsActiveTitle: {
    color: '#166534',
    fontSize: 11,
    fontWeight: '800',
  },
  gpsActiveTelemetry: {
    color: '#15803D',
    fontSize: 10,
    marginTop: 1,
  },
  btnGpsSettings: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  btnGpsSettingsText: {
    color: '#166534',
    fontSize: 10,
    fontWeight: '800',
  },
  btnConnectGpsPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  btnConnectGpsPromptText: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '800',
  },
  footerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  recoveredQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  recoveredQuickText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '800',
  },
  recoveryRecordBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    padding: 10,
    marginTop: 10,
  },
  recoveryThumb: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#D1FAE5',
  },
  recoveryRecordTitle: {
    color: '#065F46',
    fontSize: 12,
    fontWeight: '800',
  },
  recoveryRecordDate: {
    color: '#047857',
    fontSize: 10.5,
    marginTop: 2,
  },
});
