import React, { useState, useEffect, useSyncExternalStore, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  Dimensions,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

import { AuthStore } from '@/services/auth-store';
import { VaultStore } from '@/services/vault-store';
import { RadarStore } from '@/services/radar-store';
import { AlertItem, SightingItem } from '@/types/radar';
import { RegisteredAsset } from '@/types/vault';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';
import { RateHelpersModal } from '@/components/radar/RateHelpersModal';
import { AssetDetailModal } from '@/components/radar/AssetDetailModal';
import { OwnerSightingValidationModal } from '@/components/radar/OwnerSightingValidationModal';
import { EmitAlertLocationModal } from '@/components/vault/EmitAlertLocationModal';

const { width } = Dimensions.get('window');

export default function UserDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Suscripciones reactivas
  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);
  const activeAlerts = useSyncExternalStore(RadarStore.subscribe, RadarStore.getAlerts);
  const allSightings = useSyncExternalStore(RadarStore.subscribe, RadarStore.getSightings);
  const pendingSightings = useSyncExternalStore(RadarStore.subscribe, RadarStore.getPendingSightings);
  const allAssets = useSyncExternalStore(VaultStore.subscribe, VaultStore.getAssets);

  // Estados de modales
  const [selectedAssetForDetail, setSelectedAssetForDetail] = useState<RegisteredAsset | null>(null);
  const [assetToEmitAlert, setAssetToEmitAlert] = useState<RegisteredAsset | null>(null);
  const [alertToRateAndClose, setAlertToRateAndClose] = useState<AlertItem | null>(null);
  const [alertForCommunitySightings, setAlertForCommunitySightings] = useState<AlertItem | null>(null);
  const [sightingToValidate, setSightingToValidate] = useState<{
    sighting: SightingItem;
    alert: AlertItem;
  } | null>(null);
  const [showProfileDetails, setShowProfileDetails] = useState(false);
  const [isMapPressed, setIsMapPressed] = useState(false);

  const currentUser = authState.user;

  useEffect(() => {
    if (currentUser?.id) {
      VaultStore.syncFromSupabase(currentUser.id);
    }
  }, [currentUser?.id]);

  // Filtrar pertenencias registradas del usuario activo
  const myAssets = useMemo(() => {
    return allAssets.filter((a) => a.ownerId === currentUser.id);
  }, [allAssets, currentUser.id]);

  // Ficha adaptada para el AssetDetailModal
  const selectedAlertForModal = useMemo((): AlertItem | null => {
    if (!selectedAssetForDetail) return null;
    const normAssetId = (selectedAssetForDetail.identifier || '').trim().toLowerCase();
    const existing = activeAlerts.find((al) => {
      if (selectedAssetForDetail.gpsImei && al.gpsImei && selectedAssetForDetail.gpsImei === al.gpsImei) {
        return true;
      }
      const normTitle = (al.title || '').trim().toLowerCase();
      const normId = (al.identifier || '').trim().toLowerCase();
      return (
        (normTitle.length > 0 && normTitle === normAssetId) ||
        (normId.length > 0 && normId === normAssetId)
      );
    });
    if (existing) return existing;

    return {
      id: selectedAssetForDetail.id,
      type: selectedAssetForDetail.type,
      title: selectedAssetForDetail.identifier,
      description:
        selectedAssetForDetail.features || 'Pertenencia registrada en tu bóveda comunitaria.',
      latitude: 4.6768,
      longitude: -74.0482,
      radiusMeters: 1000,
      timestamp: selectedAssetForDetail.createdAt,
      createdAtMs: 0,
      urgency: 'high',
      ownerId: selectedAssetForDetail.ownerId,
      reportedBy: selectedAssetForDetail.ownerName,
      identifier: selectedAssetForDetail.identifier,
      brandOrBreed: selectedAssetForDetail.brandOrBreed,
      color: selectedAssetForDetail.color,
      features: selectedAssetForDetail.features,
      photoUri: selectedAssetForDetail.photoUri,
      documentUri: selectedAssetForDetail.documentUri,
      baseRadiusMeters: 1000,
      expansionIntervalMinutes: 5,
      metersPerExpansion: 800,
      maxRadiusMeters: 20000,
      originalLatitude: 4.6768,
      originalLongitude: -74.0482,
    };
  }, [selectedAssetForDetail, activeAlerts]);

  const handleOpenRadar = (targetAlertId?: string) => {
    if (targetAlertId) {
      router.push(`/radar?focusAlertId=${targetAlertId}` as any);
    } else {
      router.push('/radar?mode=myLocation' as any);
    }
  };

  const handleOpenRegisterAsset = () => {
    if (!AuthStore.isProfileCompleted()) {
      router.push({
        pathname: '/completar-perfil' as any,
        params: { returnTo: 'registrar-objeto' },
      });
    } else {
      router.push('/registrar-objeto');
    }
  };

  const handleOpenCameraSighting = (alertId?: string) => {
    if (alertId) {
      router.push(`/camara?alertId=${alertId}` as any);
    } else {
      router.push('/camara');
    }
  };

  const handleLogout = () => {
    Alert.alert('Cerrar Sesión', '¿Deseas salir a la pantalla de bienvenida?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: () => {
          AuthStore.logout();
          router.replace('/welcome' as any);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* ======================================================== */}
        {/* CABECERA SUPERIOR: BRANDING Y ESTADO DE SEGURIDAD        */}
        {/* ======================================================== */}
        <View style={styles.topBar}>
          <View style={styles.topBrandingCol}>
            <View style={styles.brandTitleRow}>
              <Image
                source={require('../../assets/images/logo.png')}
                style={styles.headerLogo}
                resizeMode="contain"
              />
              <Text style={styles.appTitle} numberOfLines={1}>
                NOTAPPLONE
              </Text>
            </View>

            <View style={styles.radarStatusPill}>
              {activeAlerts.length > 0 ? (
                <>
                  <PulseBeacon color="#FF6500" size={6} glowSize={12} />
                  <Text style={styles.radarStatusTextAlert}>
                    {activeAlerts.length} ALERTA{activeAlerts.length > 1 ? 'S' : ''} EN TU SECTOR
                  </Text>
                </>
              ) : (
                <>
                  <PulseBeacon color="#16A34A" size={6} glowSize={12} />
                  <Text style={styles.radarStatusTextSafe}>ZONA PROTEGIDA • 0 ALERTAS</Text>
                </>
              )}
            </View>
          </View>

          {/* Botones de acción rápida en cabecera */}
          <View style={styles.topActionsRow}>
            <InteractivePressable
              style={styles.headerMapBtn}
              onPress={() => handleOpenRadar()}
              activeScale={0.92}
              accessibilityLabel="Ver mi ubicación en el mapa">
              <Ionicons name="map" size={15} color="#FFFFFF" />
              <Text style={styles.headerMapBtnText}>Ver Mapa</Text>
            </InteractivePressable>

            <InteractivePressable
              style={styles.headerBtn}
              onPress={() => router.push('/welcome' as any)}
              activeScale={0.92}
              accessibilityLabel="Cambiar de vecino">
              <Ionicons name="swap-horizontal" size={17} color="#0B192C" />
            </InteractivePressable>

            <InteractivePressable
              style={styles.headerBtnLogout}
              onPress={handleLogout}
              activeScale={0.92}
              accessibilityLabel="Cerrar sesión">
              <Ionicons name="log-out-outline" size={17} color="#DC2626" />
            </InteractivePressable>
          </View>
        </View>

        {/* ======================================================== */}
        {/* TARJETA 1: PERFIL DEL USUARIO Y REPUTACIÓN EN ESTRELLAS  */}
        {/* ======================================================== */}
        <View style={styles.profileCard}>
          <View style={styles.profileMainRow}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatarCircle}>
                {currentUser.avatar && currentUser.avatar.startsWith('http') ? (
                  <Image source={{ uri: currentUser.avatar }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarEmoji}>{currentUser.avatar || '👤'}</Text>
                )}
              </View>
              <View style={styles.statusDotOnline} />
            </View>

            <View style={styles.profileInfoCol}>
              <View style={styles.nameAndBadgeRow}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {currentUser.name}
                </Text>
                <View style={styles.verifiedPill}>
                  <Ionicons name="shield-checkmark" size={12} color="#16A34A" />
                  <Text style={styles.verifiedPillText}>Verificado</Text>
                </View>
              </View>

              {/* Ubicación con enlace directo al mapa */}
              <InteractivePressable
                style={styles.profileLocationPressable}
                onPress={() => handleOpenRadar()}
                activeScale={0.95}>
                <Ionicons name="location" size={13} color="#FF6500" />
                <Text style={styles.profileLocationText} numberOfLines={1}>
                  {currentUser.location || 'Sector Urbano Central'}{' '}
                  <Text style={styles.tapToViewMapText}>• Ver en mapa ➔</Text>
                </Text>
              </InteractivePressable>

              {/* Calificación Comunitaria / Estrellas */}
              <View style={styles.starsSummaryRow}>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={star <= Math.round(currentUser.rating) ? 'star' : 'star-outline'}
                      size={13}
                      color="#FF6500"
                    />
                  ))}
                </View>
                <Text style={styles.ratingNumber}>
                  {currentUser.rating.toFixed(1)}
                </Text>
                <Text style={styles.ratingCountText}>
                  ({currentUser.ratingCount} evaluaciones)
                </Text>
              </View>
            </View>
          </View>

          {/* Insignias y Méritos Cívicos */}
          <View style={styles.badgesRow}>
            <View style={styles.badgeChip}>
              <Ionicons name="shield" size={12} color="#FF6500" />
              <Text style={styles.badgeChipText}>
                {currentUser.communityHelpsCount} ayudas comunitarias
              </Text>
            </View>

            {currentUser.badges?.slice(0, 2).map((b, i) => (
              <View key={i} style={styles.badgeChipSecondary}>
                <Text style={styles.badgeChipSecondaryText}>{b}</Text>
              </View>
            ))}

            <InteractivePressable
              style={styles.editProfileBtn}
              onPress={() => router.push('/completar-perfil' as any)}
              activeScale={0.94}>
              <Ionicons
                name={currentUser.profileCompleted ? 'shield-checkmark' : 'alert-circle'}
                size={12}
                color={currentUser.profileCompleted ? '#16A34A' : '#FF6500'}
              />
              <Text style={styles.editProfileBtnText}>
                {currentUser.profileCompleted ? 'Titular Validado' : 'Completar Perfil'}
              </Text>
            </InteractivePressable>
          </View>

          {/* Botón para alternar historial de calificaciones */}
          <InteractivePressable
            style={styles.toggleReviewsBtn}
            onPress={() => setShowProfileDetails(!showProfileDetails)}
            activeScale={0.96}>
            <Text style={styles.toggleReviewsText}>
              {showProfileDetails
                ? '▲ Ocultar reconocimientos recibidos'
                : '▼ Ver calificaciones y comentarios de vecinos (' +
                  (currentUser.reviews?.length || 0) +
                  ')'}
            </Text>
          </InteractivePressable>

          {showProfileDetails && (
            <View style={styles.reviewsContainer}>
              {currentUser.reviews && currentUser.reviews.length > 0 ? (
                currentUser.reviews.map((rev) => (
                  <View key={rev.id} style={styles.reviewItem}>
                    <View style={styles.reviewHeader}>
                      <Text style={styles.reviewFromText}>👤 {rev.fromUserName}</Text>
                      <View style={styles.reviewStars}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Ionicons
                            key={s}
                            name={s <= rev.stars ? 'star' : 'star-outline'}
                            size={11}
                            color="#FF6500"
                          />
                        ))}
                      </View>
                    </View>
                    <Text style={styles.reviewAlertTitle}>
                      Por ayuda en: «{rev.alertTitle}»
                    </Text>
                    {rev.feedbackTag && (
                      <View style={styles.reviewTagPill}>
                        <Text style={styles.reviewTagText}>{rev.feedbackTag}</Text>
                      </View>
                    )}
                  </View>
                ))
              ) : (
                <Text style={styles.emptyReviewsText}>
                  Aún no tienes calificaciones registradas. ¡Participa compartiendo
                  fotografías cuando veas una alerta en tu sector!
                </Text>
              )}
            </View>
          )}
        </View>

        {/* ======================================================== */}
        {/* BOTÓN PROMINENTE 1: VER MI UBICACIÓN EN EL MAPA          */}
        {/* ======================================================== */}
        <InteractivePressable
          style={styles.btnMyMapHero}
          onPress={() => handleOpenRadar()}
          activeScale={0.96}
          activeTranslateY={2}
          feedbackMode="spring">
          <View style={styles.btnMyMapHeroIconBox}>
            <Ionicons name="map" size={24} color="#FFFFFF" />
          </View>
          <View style={styles.btnMyMapHeroTextCol}>
            <View style={styles.mapHeroTitleRow}>
              <Text style={styles.btnMyMapHeroTitle}>
                📍 VER MI UBICACIÓN EN EL MAPA
              </Text>
              <View style={styles.livePulsePill}>
                <PulseBeacon color="#FF6500" size={5} glowSize={10} />
                <Text style={styles.livePulsePillText}>GPS EN VIVO</Text>
              </View>
            </View>
            <Text style={styles.btnMyMapHeroSub}>
              Abre el mapa interactivo NOTAPPLONE para ver tu posición satelital y el radio de 1.0 km.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#FF6500" />
        </InteractivePressable>

        {/* ======================================================== */}
        {/* BOTÓN PROMINENTE 2: REGISTRAR COSAS NUEVAS               */}
        {/* ======================================================== */}
        <InteractivePressable
          style={styles.btnRegisterNewHero}
          onPress={handleOpenRegisterAsset}
          activeScale={0.96}
          activeTranslateY={2}
          feedbackMode="spring">
          <View style={styles.btnRegisterHeroIconBox}>
            <Ionicons name="add-circle" size={26} color="#FF6500" />
          </View>
          <View style={styles.btnRegisterHeroTextCol}>
            <Text style={styles.btnRegisterHeroTitle}>
              + REGISTRAR NUEVA PERTENENCIA
            </Text>
            <Text style={styles.btnRegisterHeroSub}>
              Asegura mascotas, vehículos, bicicletas o bienes con fotos y
              documentos antes de cualquier emergencia.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#0B192C" />
        </InteractivePressable>

        {/* ======================================================== */}
        {/* SECCIÓN 2: MI BODEGA DE COSAS REGISTRADAS (LA BÓVEDA)    */}
        {/* ======================================================== */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleWithIcon}>
            <Ionicons name="file-tray-full" size={18} color="#0B192C" />
            <Text style={styles.sectionTitle}>MI BODEGA REGISTRADA</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{myAssets.length}</Text>
            </View>
          </View>

          <InteractivePressable
            onPress={() => router.push('/(tabs)/boveda')}
            activeScale={0.94}>
            <Text style={styles.sectionActionLink}>Ver Toda ➔</Text>
          </InteractivePressable>
        </View>

        {myAssets.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.assetsHorizontalScroll}>
            {myAssets.map((asset) => {
              const normAssetId = (asset.identifier || '').trim().toLowerCase();
              const isInActiveAlert = activeAlerts.some((al) => {
                if (asset.gpsImei && al.gpsImei && asset.gpsImei === al.gpsImei) return true;
                const normTitle = (al.title || '').trim().toLowerCase();
                const normId = (al.identifier || '').trim().toLowerCase();
                return (
                  (normTitle.length > 0 && normTitle === normAssetId) ||
                  (normId.length > 0 && normId === normAssetId)
                );
              });

              return (
                <InteractivePressable
                  key={asset.id}
                  style={[
                    styles.assetCardHorizontal,
                    isInActiveAlert && styles.assetCardInAlert,
                  ]}
                  onPress={() => setSelectedAssetForDetail(asset)}
                  activeScale={0.96}
                  activeTranslateY={2}
                  feedbackMode="spring">
                  <Image
                    source={{ uri: asset.photoUri }}
                    style={styles.assetPhotoThumb}
                  />

                  {/* Badge de estado en la foto */}
                  <View style={styles.assetStatusTag}>
                    {isInActiveAlert ? (
                      <View style={styles.alertTagRow}>
                        <PulseBeacon color="#DC2626" size={5} glowSize={10} />
                        <Text style={styles.alertTagText}>EN ALERTA</Text>
                      </View>
                    ) : asset.status === 'verified' ? (
                      <View style={styles.verifiedTagRow}>
                        <Ionicons name="shield-checkmark" size={10} color="#16A34A" />
                        <Text style={styles.verifiedTagText}>PROTEGIDO</Text>
                      </View>
                    ) : asset.status === 'recovered' ? (
                      <View style={styles.verifiedTagRow}>
                        <Ionicons name="ribbon" size={10} color="#047857" />
                        <Text style={[styles.verifiedTagText, { color: '#047857' }]}>RECUPERADO</Text>
                      </View>
                    ) : (
                      <View style={styles.pendingTagRow}>
                        <Ionicons name="time" size={10} color="#D97706" />
                        <Text style={styles.pendingTagText}>EN REVISIÓN</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.assetCardMeta}>
                    <Text style={styles.assetCardTitle} numberOfLines={1}>
                      {asset.identifier}
                    </Text>
                    <Text style={styles.assetCardSub} numberOfLines={1}>
                      {asset.brandOrBreed || asset.color}
                    </Text>

                    {/* Botón táctil dentro de la tarjeta */}
                    {isInActiveAlert ? (
                      <View style={styles.assetActionBtnAlert}>
                        <Text style={styles.assetActionBtnAlertText}>
                          🚨 Ver en Radar
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.assetActionBtnNormal}>
                        <Text style={styles.assetActionBtnNormalText}>
                          Ver Ficha ➔
                        </Text>
                      </View>
                    )}
                  </View>
                </InteractivePressable>
              );
            })}
          </ScrollView>
        ) : (
          <View style={styles.emptyVaultCard}>
            <Ionicons name="cube-outline" size={32} color="#64748B" />
            <Text style={styles.emptyVaultTitle}>Aún no tienes pertenencias registradas</Text>
            <Text style={styles.emptyVaultSub}>
              Agrega tu mascota, vehículo o bicicleta para poder emitir el auxilio de
              1.0 km al instante si se presenta una emergencia.
            </Text>
          </View>
        )}

        {/* ======================================================== */}
        {/* SECCIÓN 3: ALERTAS VIGENTES / NO ENCONTRADAS AÚN         */}
        {/* ======================================================== */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleWithIcon}>
            <Ionicons name="radio" size={18} color="#FF6500" />
            <Text style={styles.sectionTitle}>
              ALERTAS VIGENTES (NO ENCONTRADAS)
            </Text>
            <View style={styles.countBadgeAlert}>
              <Text style={styles.countBadgeAlertText}>{activeAlerts.length}</Text>
            </View>
          </View>
        </View>

        {/* Lista de Tarjetas de Alertas Activas */}
        {activeAlerts.length > 0 ? (
          <View style={styles.alertsListCol}>
            {activeAlerts.map((alertItem) => {
              const isOwner =
                (!!alertItem.ownerId && alertItem.ownerId === currentUser.id) ||
                authState.role === 'admin';
              const pendingForAlert = pendingSightings.filter(
                (s) => s.alertId === alertItem.id
              );
              const sightingsForAlert = allSightings.filter(
                (s) => s.alertId === alertItem.id
              );
              const totalSightingsCount = Math.max(
                sightingsForAlert.length,
                (alertItem.pendingSightingsCount || 0) + (alertItem.confirmedSightingsCount || 0)
              );

              return (
                <View key={alertItem.id} style={styles.alertCard}>
                  {/* Cabecera de la alerta */}
                  <View style={styles.alertCardHeader}>
                    <View style={styles.alertThumbWrap}>
                      {alertItem.photoUri ? (
                        <Image
                          source={{ uri: alertItem.photoUri }}
                          style={styles.alertPhotoThumb}
                        />
                      ) : (
                        <View style={styles.alertPlaceholderIcon}>
                          <Ionicons name="alert" size={24} color="#DC2626" />
                        </View>
                      )}
                      <View style={styles.urgencyDot}>
                        <PulseBeacon color="#DC2626" size={5} glowSize={10} />
                      </View>
                    </View>

                    <View style={styles.alertHeaderInfo}>
                      <View style={styles.alertTopPills}>
                        <View style={styles.urgencyPill}>
                          <Text style={styles.urgencyPillText}>
                            {alertItem.urgency === 'critical' ? '🚨 CRÍTICO' : 'ALTA'}
                          </Text>
                        </View>
                        <Text style={styles.alertTimestamp}>
                          ⏱️ {alertItem.timestamp}
                        </Text>
                      </View>

                      <Text style={styles.alertTitle} numberOfLines={1}>
                        {alertItem.title}
                      </Text>
                      <Text style={styles.alertLocationText} numberOfLines={1}>
                        📍 {alertItem.address || 'Radio de 1.0 km activo'}
                      </Text>
                    </View>
                  </View>

                  {/* Descripción */}
                  <Text style={styles.alertDesc} numberOfLines={2}>
                    {alertItem.description}
                  </Text>

                  {/* Botón interactivo de avistamientos de la comunidad (el dueño puede abrir las fotos y fijar nuevo punto) */}
                  {isOwner && sightingsForAlert.length > 0 ? (
                    <InteractivePressable
                      style={[
                        styles.pendingSightingActionBanner,
                        pendingForAlert.length === 0 && styles.reviewedSightingActionBanner,
                      ]}
                      onPress={() => {
                        if (sightingsForAlert.length === 1) {
                          setSightingToValidate({
                            sighting: sightingsForAlert[0],
                            alert: alertItem,
                          });
                        } else {
                          setAlertForCommunitySightings(alertItem);
                        }
                      }}
                      activeScale={0.97}
                      feedbackMode="spring">
                      <View
                        style={[
                          styles.pendingSightingIconWrap,
                          pendingForAlert.length === 0 && { backgroundColor: '#0B192C' },
                        ]}>
                        <Ionicons
                          name={pendingForAlert.length > 0 ? 'notifications' : 'images'}
                          size={15}
                          color="#FFFFFF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pendingSightingTitle}>
                          {pendingForAlert.length > 0
                            ? `${pendingForAlert.length} ${pendingForAlert.length === 1 ? 'avistamiento por verificar' : 'avistamientos por verificar'} (${totalSightingsCount} total)`
                            : `${totalSightingsCount} ${totalSightingsCount === 1 ? 'avistamiento registrado' : 'avistamientos registrados'} por la comunidad`}
                        </Text>
                        <Text style={styles.pendingSightingSub}>
                          Toca para ver las fotos y fijar un nuevo punto en el mapa
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color="#FF6500" />
                    </InteractivePressable>
                  ) : (
                    <View style={styles.sightingsCountRow}>
                      <Ionicons name="camera" size={13} color="#FF6500" />
                      <Text style={styles.sightingsCountText}>
                        {totalSightingsCount} avistamientos registrados por la comunidad
                      </Text>
                    </View>
                  )}

                  {/* Acciones de la Alerta */}
                  <View style={styles.alertActionsRow}>
                    {/* Botón 1: Abrir este punto en el Radar */}
                    <InteractivePressable
                      style={styles.alertBtnMap}
                      onPress={() => handleOpenRadar(alertItem.id)}
                      activeScale={0.95}
                      activeTranslateY={1}>
                      <Ionicons name="navigate" size={15} color="#0B192C" />
                      <Text style={styles.alertBtnMapText}>Ver en Mapa</Text>
                    </InteractivePressable>

                    {/* Botón 2: Reportar con Cámara SOLO si es otro usuario (vecino) */}
                    {!isOwner && (
                      <InteractivePressable
                        style={styles.alertBtnCamera}
                        onPress={() => handleOpenCameraSighting(alertItem.id)}
                        activeScale={0.95}
                        activeTranslateY={1}>
                        <Ionicons name="camera" size={15} color="#FFFFFF" />
                        <Text style={styles.alertBtnCameraText}>Reportar Foto</Text>
                      </InteractivePressable>
                    )}

                    {/* Botón 3: Si soy el dueño -> Cerrar y Calificar Ayudas */}
                    {isOwner && (
                      <InteractivePressable
                        style={styles.alertBtnResolve}
                        onPress={() => setAlertToRateAndClose(alertItem)}
                        activeScale={0.95}
                        activeTranslateY={1}
                        feedbackMode="spring">
                        <Ionicons name="ribbon" size={15} color="#FFFFFF" />
                        <Text style={styles.alertBtnResolveText}>
                          Recuperado
                        </Text>
                      </InteractivePressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyAlertsCard}>
            <Ionicons name="shield-checkmark" size={38} color="#16A34A" />
            <Text style={styles.emptyAlertsTitle}>
              Todo en orden en tu sector
            </Text>
            <Text style={styles.emptyAlertsSub}>
              No hay alertas activas de robos o extravíos en los últimos días. Puedes abrir el mapa satelital para ver tu ubicación en tiempo real.
            </Text>

            <InteractivePressable
              style={styles.emptyAlertsMapBtn}
              onPress={() => handleOpenRadar()}
              activeScale={0.96}
              activeTranslateY={2}
              feedbackMode="spring">
              <Ionicons name="location" size={18} color="#FFFFFF" />
              <Text style={styles.emptyAlertsMapBtnText}>
                📍 Ver Mi Ubicación en el Mapa ➔
              </Text>
            </InteractivePressable>
          </View>
        )}

        {/* Footer */}
        <View style={styles.dashboardFooter}>
          <Text style={styles.dashboardFooterText}>
            NOTAPPLONE • Red Solidaria de Seguridad Vecinal 1.0 km
          </Text>
        </View>
      </ScrollView>

      {/* ======================================================== */}
      {/* BARRA DE NAVEGACIÓN INFERIOR FLOTANTE TIPO CRISTAL       */}
      {/* ======================================================== */}
      <View style={[styles.bottomNavWrapper, { bottom: Math.max(insets.bottom, 20) }]}>
        <BlurView intensity={65} tint="light" style={styles.bottomNavGlass}>
          <InteractivePressable
            style={[styles.bottomNavItem, styles.bottomNavItemActive]}
            activeScale={0.92}>
            <Ionicons name="home" size={20} color="#0B192C" />
            <Text style={styles.bottomNavTextActive}>Inicio</Text>
          </InteractivePressable>

          <InteractivePressable
            style={[styles.bottomNavItem, isMapPressed && styles.bottomNavItemMapPressed]}
            onPress={() => handleOpenRadar()}
            onPressIn={() => setIsMapPressed(true)}
            onPressOut={() => setIsMapPressed(false)}
            activeScale={0.92}
            activeTranslateY={1}
            feedbackMode="spring"
            accessibilityLabel="Abrir Mapa GPS">
            <Ionicons
              name={isMapPressed ? 'map' : 'map-outline'}
              size={20}
              color={isMapPressed ? '#FF6500' : '#64748B'}
            />
            <Text
              style={[
                styles.bottomNavText,
                isMapPressed && styles.bottomNavTextMapPressed,
              ]}>
              Mapa GPS
            </Text>
          </InteractivePressable>

          <InteractivePressable
            style={styles.bottomNavItem}
            onPress={() => router.push('/(tabs)/boveda')}
            activeScale={0.92}>
            <Ionicons name="file-tray-full-outline" size={20} color="#64748B" />
            <Text style={styles.bottomNavText}>Mi Bóveda</Text>
          </InteractivePressable>

          <InteractivePressable
            style={styles.bottomNavItem}
            onPress={() => handleOpenCameraSighting()}
            activeScale={0.92}>
            <Ionicons name="camera-outline" size={20} color="#64748B" />
            <Text style={styles.bottomNavText}>Cámara</Text>
          </InteractivePressable>
        </BlurView>
      </View>

      {/* Modal para ver detalles del objeto de la bóveda */}
      <AssetDetailModal
        visible={!!selectedAssetForDetail}
        alert={selectedAlertForModal}
        isInActiveAlert={
          !!selectedAssetForDetail &&
          activeAlerts.some((al) => {
            if (
              selectedAssetForDetail.gpsImei &&
              al.gpsImei &&
              selectedAssetForDetail.gpsImei === al.gpsImei
            ) {
              return true;
            }
            const normAssetId = (selectedAssetForDetail.identifier || '').trim().toLowerCase();
            const normTitle = (al.title || '').trim().toLowerCase();
            const normId = (al.identifier || '').trim().toLowerCase();
            return (
              (normTitle.length > 0 && normTitle === normAssetId) ||
              (normId.length > 0 && normId === normAssetId)
            );
          })
        }
        onEmitAlert={() => {
          if (selectedAssetForDetail) {
            setAssetToEmitAlert(selectedAssetForDetail);
          }
        }}
        onClose={() => setSelectedAssetForDetail(null)}
        onCenterMap={() => {
          setSelectedAssetForDetail(null);
          handleOpenRadar();
        }}
        distanceMeters={null}
      />

      {/* Modal de Selección de Ubicación (Mi GPS / Mapa / SinoTrack) desde Ficha Rápida */}
      <EmitAlertLocationModal
        visible={!!assetToEmitAlert}
        asset={assetToEmitAlert}
        ownerId={currentUser.id}
        onClose={() => setAssetToEmitAlert(null)}
        onAlertEmitted={() => handleOpenRadar()}
      />

      {/* Modal para Calificar Ayudas Ciudadanas al cerrar la alerta */}
      <RateHelpersModal
        visible={!!alertToRateAndClose}
        alert={alertToRateAndClose}
        onClose={() => setAlertToRateAndClose(null)}
        onAlertClosedAndRated={(alertId, ratedCount) => {
          Alert.alert(
            '🎉 Alerta Cerrada con Éxito',
            `Se han otorgado las calificaciones y estrellas a los ${ratedCount} vecinos que te ayudaron. ¡Gracias por fortalecer la comunidad!`
          );
        }}
      />

      {/* Modal de Galería de Avistamientos Comunitarios para elegir foto y fijar punto */}
      <Modal
        visible={!!alertForCommunitySightings}
        transparent
        animationType="slide"
        onRequestClose={() => setAlertForCommunitySightings(null)}>
        <View style={styles.communityModalBackdrop}>
          <View style={styles.communityModalCard}>
            <View style={styles.communityModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.communityModalTitle}>
                  📸 Avistamientos de la Comunidad
                </Text>
                <Text style={styles.communityModalSub} numberOfLines={1}>
                  {alertForCommunitySightings?.title} • Toca una foto para verificar y reubicar el mapa
                </Text>
              </View>
              <InteractivePressable
                style={styles.communityModalCloseBtn}
                onPress={() => setAlertForCommunitySightings(null)}
                activeScale={0.9}>
                <Ionicons name="close" size={20} color="#0B192C" />
              </InteractivePressable>
            </View>

            <ScrollView
              style={styles.communityModalScroll}
              contentContainerStyle={{ gap: 12, paddingBottom: 12 }}
              showsVerticalScrollIndicator={false}>
              {alertForCommunitySightings &&
                allSightings
                  .filter((s) => s.alertId === alertForCommunitySightings.id)
                  .map((sItem) => {
                    const isPending = sItem.status === 'pending_owner_validation';
                    const isConfirmed = sItem.status === 'confirmed_by_owner';
                    return (
                      <InteractivePressable
                        key={sItem.id}
                        style={styles.communitySightingRow}
                        activeScale={0.97}
                        onPress={() => {
                          const targetAlert = alertForCommunitySightings;
                          setAlertForCommunitySightings(null);
                          setSightingToValidate({
                            sighting: sItem,
                            alert: targetAlert,
                          });
                        }}>
                        <Image
                          source={{ uri: sItem.photoUri }}
                          style={styles.communitySightingThumb}
                        />
                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={styles.communitySightingTopRow}>
                            <Text style={styles.communitySightingReporter} numberOfLines={1}>
                              {sItem.reportedBy || 'Vecino solidario'}
                            </Text>
                            <View
                              style={[
                                styles.communityStatusPill,
                                isPending
                                  ? styles.communityStatusPending
                                  : isConfirmed
                                    ? styles.communityStatusConfirmed
                                    : styles.communityStatusRejected,
                              ]}>
                              <Text
                                style={[
                                  styles.communityStatusPillText,
                                  isPending
                                    ? { color: '#C2410C' }
                                    : isConfirmed
                                      ? { color: '#15803D' }
                                      : { color: '#64748B' },
                                ]}>
                                {isPending
                                  ? 'Por verificar'
                                  : isConfirmed
                                    ? 'Confirmado'
                                    : 'Descartado'}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.communitySightingMeta} numberOfLines={1}>
                            📍 {sItem.address || `${sItem.latitude.toFixed(4)}, ${sItem.longitude.toFixed(4)}`}
                          </Text>
                          <Text style={styles.communitySightingCta}>
                            Ver foto y fijar como nuevo punto ➔
                          </Text>
                        </View>
                      </InteractivePressable>
                    );
                  })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal para que el dueño valide un avistamiento y reubique la alerta en el mapa */}
      <OwnerSightingValidationModal
        visible={!!sightingToValidate}
        sighting={sightingToValidate?.sighting || null}
        alert={sightingToValidate?.alert || null}
        onClose={() => setSightingToValidate(null)}
        onSightingConfirmed={(relocatedAlert) => {
          setSightingToValidate(null);
          handleOpenRadar(relocatedAlert.id);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 110,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    marginTop: 4,
  },
  topBrandingCol: {
    flex: 1,
    marginRight: 10,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 3,
  },
  headerLogo: {
    width: 24,
    height: 24,
  },
  appTitle: {
    color: '#0B192C',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  radarStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  radarStatusTextAlert: {
    color: '#DC2626',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  radarStatusTextSafe: {
    color: '#16A34A',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0B192C',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 2,
  },
  headerMapBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  headerBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  headerBtnLogout: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 18,
    marginBottom: 14,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  profileMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFF0E6',
    borderWidth: 1.5,
    borderColor: '#FFD7BE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: {
    fontSize: 26,
  },
  avatarImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  statusDotOnline: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#16A34A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  profileInfoCol: {
    flex: 1,
  },
  nameAndBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  profileName: {
    color: '#0B192C',
    fontSize: 16,
    fontWeight: '900',
    flex: 1,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  verifiedPillText: {
    color: '#16A34A',
    fontSize: 9.5,
    fontWeight: '800',
  },
  profileLocationPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    paddingVertical: 2,
  },
  profileLocationText: {
    color: '#64748B',
    fontSize: 11.5,
    flex: 1,
  },
  tapToViewMapText: {
    color: '#FF6500',
    fontWeight: '700',
  },
  starsSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  starRow: {
    flexDirection: 'row',
    gap: 1,
  },
  ratingNumber: {
    color: '#FF6500',
    fontSize: 12.5,
    fontWeight: '900',
  },
  ratingCountText: {
    color: '#64748B',
    fontSize: 11,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  badgeChipText: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '800',
  },
  badgeChipSecondary: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  badgeChipSecondaryText: {
    color: '#0B192C',
    fontSize: 10.5,
    fontWeight: '700',
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  editProfileBtnText: {
    color: '#0B192C',
    fontSize: 10.5,
    fontWeight: '800',
  },
  toggleReviewsBtn: {
    paddingTop: 10,
    alignItems: 'center',
  },
  toggleReviewsText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
  reviewsContainer: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reviewItem: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 6,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewFromText: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '800',
  },
  reviewStars: {
    flexDirection: 'row',
    gap: 1,
  },
  reviewAlertTitle: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  reviewTagPill: {
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  reviewTagText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '800',
  },
  emptyReviewsText: {
    color: '#64748B',
    fontSize: 11,
    textAlign: 'center',
    paddingVertical: 6,
  },
  btnMyMapHero: {
    backgroundColor: '#0B192C',
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  btnMyMapHeroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnMyMapHeroTextCol: {
    flex: 1,
  },
  mapHeroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnMyMapHeroTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  livePulsePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  livePulsePillText: {
    color: '#FF6500',
    fontSize: 8.5,
    fontWeight: '900',
  },
  btnMyMapHeroSub: {
    color: '#CBD5E1',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  btnRegisterNewHero: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  btnRegisterHeroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRegisterHeroTextCol: {
    flex: 1,
  },
  btnRegisterHeroTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  btnRegisterHeroSub: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionTitleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  countBadge: {
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  countBadgeText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '900',
  },
  countBadgeAlert: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  countBadgeAlertText: {
    color: '#DC2626',
    fontSize: 10,
    fontWeight: '900',
  },
  sectionActionLink: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '800',
  },
  assetsHorizontalScroll: {
    gap: 12,
    paddingBottom: 6,
    marginBottom: 16,
  },
  assetCardHorizontal: {
    width: width * 0.58,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  assetCardInAlert: {
    borderColor: '#FECACA',
    backgroundColor: '#FFF5F5',
  },
  assetPhotoThumb: {
    width: '100%',
    height: 110,
    backgroundColor: '#F1F5F9',
  },
  assetStatusTag: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  alertTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  alertTagText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
  },
  verifiedTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  verifiedTagText: {
    color: '#16A34A',
    fontSize: 8.5,
    fontWeight: '900',
  },
  pendingTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pendingTagText: {
    color: '#D97706',
    fontSize: 8.5,
    fontWeight: '900',
  },
  assetCardMeta: {
    padding: 12,
  },
  assetCardTitle: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  assetCardSub: {
    color: '#64748B',
    fontSize: 10.5,
    marginTop: 2,
    marginBottom: 8,
  },
  assetActionBtnNormal: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
  },
  assetActionBtnNormalText: {
    color: '#0B192C',
    fontSize: 10.5,
    fontWeight: '800',
  },
  assetActionBtnAlert: {
    backgroundColor: '#DC2626',
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
  },
  assetActionBtnAlertText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
  },
  emptyVaultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 18,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  emptyVaultTitle: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 8,
  },
  emptyVaultSub: {
    color: '#64748B',
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  btnTestBroadcastHero: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#FF6500',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    shadowColor: '#FF6500',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  testBroadcastIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBroadcastTextCol: {
    flex: 1,
  },
  testBroadcastTitle: {
    color: '#FF6500',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  testBroadcastSub: {
    color: '#64748B',
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 2,
  },
  alertsListCol: {
    gap: 12,
    marginBottom: 20,
  },
  pendingSightingActionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FF6500',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  reviewedSightingActionBanner: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  communityModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.55)',
    justifyContent: 'flex-end',
  },
  communityModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '78%',
  },
  communityModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  communityModalTitle: {
    color: '#0B192C',
    fontSize: 16,
    fontWeight: '900',
  },
  communityModalSub: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  communityModalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  communityModalScroll: {
    maxHeight: 420,
  },
  communitySightingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    padding: 12,
  },
  communitySightingThumb: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
  },
  communitySightingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  communitySightingReporter: {
    flex: 1,
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  communityStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  communityStatusPending: {
    backgroundColor: '#FFF0E6',
  },
  communityStatusConfirmed: {
    backgroundColor: '#DCFCE7',
  },
  communityStatusRejected: {
    backgroundColor: '#F1F5F9',
  },
  communityStatusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  communitySightingMeta: {
    color: '#64748B',
    fontSize: 11.5,
  },
  communitySightingCta: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  pendingSightingIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FF6500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingSightingTitle: {
    color: '#9A3412',
    fontSize: 12,
    fontWeight: '900',
  },
  pendingSightingSub: {
    color: '#C2410C',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  alertCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    padding: 14,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  alertCardHeader: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  alertThumbWrap: {
    position: 'relative',
  },
  alertPhotoThumb: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  alertPlaceholderIcon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  urgencyDot: {
    position: 'absolute',
    top: -4,
    right: -4,
  },
  alertHeaderInfo: {
    flex: 1,
  },
  alertTopPills: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  urgencyPill: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  urgencyPillText: {
    color: '#DC2626',
    fontSize: 9,
    fontWeight: '900',
  },
  alertTimestamp: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
  },
  alertTitle: {
    color: '#0B192C',
    fontSize: 14.5,
    fontWeight: '800',
    marginTop: 2,
  },
  alertLocationText: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 1,
  },
  alertDesc: {
    color: '#475569',
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 8,
  },
  sightingsCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sightingsCountText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '700',
  },
  alertActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertBtnMap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 10,
    borderRadius: 999,
  },
  alertBtnMapText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
  },
  alertBtnCamera: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0B192C',
    paddingVertical: 10,
    borderRadius: 999,
  },
  alertBtnCameraText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  alertBtnResolve: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#16A34A',
    paddingVertical: 10,
    borderRadius: 999,
  },
  alertBtnResolveText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  emptyAlertsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  emptyAlertsTitle: {
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 8,
  },
  emptyAlertsSub: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 4,
  },
  emptyAlertsMapBtn: {
    backgroundColor: '#0B192C',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 22,
    borderRadius: 999,
    marginTop: 16,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  emptyAlertsMapBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  resetAlertsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
    marginTop: 12,
  },
  resetAlertsBtnText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
  dashboardFooter: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 20,
  },
  dashboardFooterText: {
    color: '#94A3B8',
    fontSize: 10.5,
    textAlign: 'center',
  },
  bottomNavWrapper: {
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
  bottomNavGlass: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 8,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  bottomNavItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  bottomNavItemActive: {
    opacity: 1,
  },
  bottomNavText: {
    color: '#64748B',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 3,
  },
  bottomNavTextActive: {
    color: '#0B192C',
    fontSize: 9.5,
    fontWeight: '900',
    marginTop: 3,
  },
  bottomNavItemMapPressed: {
    backgroundColor: '#FFF0E6',
    borderRadius: 16,
  },
  bottomNavTextMapPressed: {
    color: '#FF6500',
    fontWeight: '900',
  },
});
