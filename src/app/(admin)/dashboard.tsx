import React, { useState, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { VaultStore } from '@/services/vault-store';
import { RadarStore } from '@/services/radar-store';
import { AuthStore, UserProfile } from '@/services/auth-store';
import { RegisteredAsset } from '@/types/vault';
import { AlertItem } from '@/types/radar';

type AdminTab = 'validation' | 'users' | 'alerts';

export default function AdminDashboardScreen() {
  const router = useRouter();

  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);
  const assets = useSyncExternalStore(VaultStore.subscribe, VaultStore.getAssets);
  const activeAlerts = useSyncExternalStore(RadarStore.subscribe, RadarStore.getAlerts);

  const [activeTab, setActiveTab] = useState<AdminTab>('validation');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedUserProfile, setSelectedUserProfile] = useState<UserProfile | null>(null);

  const isAdmin = authState.role === 'admin' && authState.user?.role === 'admin';
  const pendingAssets = assets.filter((a) => a.status === 'pending');
  const allUsers = AuthStore.getAllUsers();

  // Guardia estricta: ningún ciudadano puede ver el panel administrador
  if (!isAdmin) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ fontSize: 36, marginBottom: 12 }}>🔒</Text>
        <Text style={{ fontSize: 18, fontWeight: '900', color: '#0B192C', textAlign: 'center' }}>
          Acceso Restringido
        </Text>
        <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 8, marginBottom: 20 }}>
          Esta pantalla es exclusiva para administradores autorizados de NOTAPPLONE.
        </Text>
        <TouchableOpacity
          style={{ backgroundColor: '#0B192C', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999 }}
          onPress={() => router.replace('/dashboard')}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>Volver al Inicio</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const handleApprove = (asset: RegisteredAsset) => {
    Alert.alert(
      'Confirmar Certificación',
      `¿Confirmas que el documento legal presentado acredita fehacientemente la propiedad de "${asset.identifier}" a nombre de ${asset.ownerName}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: '✅ Certificar Objeto',
          onPress: () => {
            VaultStore.updateAssetStatus(asset.id, 'verified');
            Alert.alert('Éxito', `"${asset.identifier}" ha sido certificado.`);
          },
        },
      ]
    );
  };

  const handleReject = (asset: RegisteredAsset) => {
    Alert.alert(
      'Rechazar Validación',
      `¿Deseas marcar el documento de "${asset.identifier}" como no coincidente o inválido?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: '❌ Rechazar Documento',
          style: 'destructive',
          onPress: () => {
            VaultStore.updateAssetStatus(asset.id, 'rejected', 'Documentación no coincide con el objeto reportado');
            Alert.alert('Registro Rechazado', 'Se ha notificado al usuario.');
          },
        },
      ]
    );
  };

  const handleCancelAlert = (alertItem: AlertItem) => {
    Alert.alert(
      '🛑 Cancelar Alerta en NOTAPPLONE',
      `¿Deseas dar por finalizada la alerta de "${alertItem.title}" en NOTAPPLONE? Los vecinos dejarán de verla activa.`,
      [
        { text: 'Volver', style: 'cancel' },
        {
          text: '✅ Objeto Recuperado',
          onPress: () => {
            RadarStore.cancelAlert(alertItem.id, 'Recuperado con éxito');
            Alert.alert('Alerta Finalizada', `Se dio por resuelta la alerta de "${alertItem.title}".`);
          },
        },
        {
          text: '⚠️ Falsa Alarma / Error',
          style: 'destructive',
          onPress: () => {
            RadarStore.cancelAlert(alertItem.id, 'Descartada por Moderación');
            Alert.alert('Alerta Cancelada', 'La alerta fue retirada de NOTAPPLONE.');
          },
        },
      ]
    );
  };

  // Si no es admin
  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.deniedCard}>
          <Text style={styles.deniedEmoji}>🔒</Text>
          <Text style={styles.deniedTitle}>ACCESO RESTRINGIDO A MODERADORES</Text>
          <Text style={styles.deniedSubtitle}>
            Actualmente estás en modo Ciudadano ({authState.user.name}). Para entrar a la Central de Control y Cancelación de Alertas, cambia a Modo Administrador.
          </Text>

          <TouchableOpacity
            style={styles.simulateAdminButton}
            onPress={() => AuthStore.switchRole('admin')}
            activeOpacity={0.8}>
            <Text style={styles.simulateAdminText}>🛡️ Cambiar a Modo Administrador</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.returnButton}
            onPress={() => router.replace('/')}
            activeOpacity={0.7}>
            <Text style={styles.returnButtonText}>Volver a NOTAPPLONE</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Cabecera Admin */}
        <View style={styles.adminHeader}>
          <View style={styles.adminBadgeRow}>
            <View style={styles.adminBadge}>
              <Text style={styles.adminBadgeText}>🛡️ CENTRAL DE MANDO • MODERACIÓN</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                style={styles.switchRoleButton}
                onPress={() => router.push('/')}
                activeOpacity={0.7}>
                <Text style={styles.switchRoleText}>🏠 Inicio</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.switchRoleButton}
                onPress={() => {
                  AuthStore.switchRole('citizen');
                  router.replace('/radar');
                }}
                activeOpacity={0.7}>
                <Text style={styles.switchRoleText}>👤 Modo Ciudadano</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.adminTitle}>Supervisión y Control</Text>
          <Text style={styles.adminSubtitle}>
            Sesión: <Text style={styles.boldWhite}>{authState.user.name}</Text>
          </Text>

          {/* Métricas del Sistema */}
          <View style={styles.metricsRow}>
            <TouchableOpacity
              style={[styles.metricCard, styles.metricPending, activeTab === 'validation' && styles.metricActive]}
              onPress={() => setActiveTab('validation')}>
              <Text style={styles.metricNumber}>{pendingAssets.length}</Text>
              <Text style={styles.metricLabel}>Por Validar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.metricCard, styles.metricUsers, activeTab === 'users' && styles.metricActive]}
              onPress={() => setActiveTab('users')}>
              <Text style={styles.metricNumber}>{allUsers.length}</Text>
              <Text style={styles.metricLabel}>Usuarios</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.metricCard, styles.metricAlerts, activeTab === 'alerts' && styles.metricActive]}
              onPress={() => setActiveTab('alerts')}>
              <Text style={styles.metricNumber}>{activeAlerts.length}</Text>
              <Text style={styles.metricLabel}>Alertas Activas</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* PESTAÑAS DE NAVEGACIÓN SUPERIOR */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'validation' && styles.tabButtonActive]}
            onPress={() => setActiveTab('validation')}>
            <Text style={[styles.tabButtonText, activeTab === 'validation' && styles.tabButtonTextActive]}>
              📑 Validar ({pendingAssets.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'users' && styles.tabButtonActive]}
            onPress={() => setActiveTab('users')}>
            <Text style={[styles.tabButtonText, activeTab === 'users' && styles.tabButtonTextActive]}>
              👥 Usuarios ({allUsers.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'alerts' && styles.tabButtonActive]}
            onPress={() => setActiveTab('alerts')}>
            <Text style={[styles.tabButtonText, activeTab === 'alerts' && styles.tabButtonTextActive]}>
              📡 Alertas NOTAPPLONE ({activeAlerts.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* CONTENIDO SEGÚN LA PESTAÑA ACTIVA */}

        {/* 1. PESTAÑA: VALIDACIÓN DE PERTENENCIAS */}
        {activeTab === 'validation' && (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>DOCUMENTOS LEGALES POR VALIDAR</Text>
              <Text style={styles.sectionSubtitle}>
                Certifica o rechaza registros de pertenencias contrastando la foto del objeto con el documento de propiedad.
              </Text>
            </View>

            {pendingAssets.length === 0 ? (
              <View style={styles.allDoneBox}>
                <Text style={styles.allDoneEmoji}>✨</Text>
                <Text style={styles.allDoneTitle}>Todos los registros certificados</Text>
                <Text style={styles.allDoneSubtitle}>
                  No hay documentos pendientes de revisión en este momento.
                </Text>
              </View>
            ) : (
              pendingAssets.map((asset) => (
                <View key={asset.id} style={styles.moderationCard}>
                  {/* Info del Propietario */}
                  <View style={styles.ownerRow}>
                    <View style={styles.ownerAvatar}>
                      <Text style={styles.ownerAvatarText}>👤</Text>
                    </View>
                    <View style={styles.ownerInfoCol}>
                      <Text style={styles.ownerName}>{asset.ownerName}</Text>
                      <Text style={styles.ownerEmail}>{asset.ownerEmail} • {asset.createdAt}</Text>
                    </View>
                    <View style={styles.pendingTag}>
                      <Text style={styles.pendingTagText}>PENDIENTE</Text>
                    </View>
                  </View>

                  {/* Ficha Técnica del Objeto */}
                  <View style={styles.assetHeaderRow}>
                    <Text style={styles.assetTitleText}>{asset.identifier}</Text>
                    <Text style={styles.assetTypeText}>[{asset.type.toUpperCase()}]</Text>
                  </View>
                  <Text style={styles.assetSpecs}>
                    {asset.brandOrBreed} | Color: {asset.color}
                  </Text>
                  <Text style={styles.assetFeaturesText}>{asset.features}</Text>

                  {/* Comparación Visual: Foto del Objeto vs Documento de Propiedad */}
                  <Text style={styles.comparisonLabel}>COMPARACIÓN VISUAL Y DOCUMENTAL:</Text>
                  <View style={styles.photosComparisonRow}>
                    <TouchableOpacity
                      style={styles.photoCol}
                      onPress={() => setSelectedImage(asset.photoUri)}
                      activeOpacity={0.85}>
                      <View style={styles.photoTag}>
                        <Text style={styles.photoTagText}>📸 FOTO OBJETO</Text>
                      </View>
                      <Image source={{ uri: asset.photoUri }} style={styles.comparisonImage} />
                      <Text style={styles.tapToZoom}>🔍 Toca para ampliar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.photoCol}
                      onPress={() => setSelectedImage(asset.documentUri || null)}
                      activeOpacity={0.85}>
                      <View style={[styles.photoTag, styles.photoTagDoc]}>
                        <Text style={styles.photoTagTextDoc}>📑 DOCUMENTO LEGAL</Text>
                      </View>
                      {asset.documentUri ? (
                        <Image source={{ uri: asset.documentUri }} style={styles.comparisonImage} />
                      ) : (
                        <View style={[styles.comparisonImage, styles.noDocPlaceholder]}>
                          <Text style={{ color: '#94a3b8', fontSize: 11 }}>Sin documento</Text>
                        </View>
                      )}
                      <Text style={styles.tapToZoom}>🔍 Toca para ampliar</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Botones de Moderación */}
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.rejectButton}
                      onPress={() => handleReject(asset)}
                      activeOpacity={0.8}>
                      <Text style={styles.rejectButtonText}>❌ Rechazar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.approveButton}
                      onPress={() => handleApprove(asset)}
                      activeOpacity={0.8}>
                      <Text style={styles.approveButtonText}>✅ Aprobar Documento</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* 2. PESTAÑA: DIRECTORIO DE USUARIOS */}
        {activeTab === 'users' && (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>DIRECTORIO DE USUARIOS REGISTRADOS</Text>
              <Text style={styles.sectionSubtitle}>
                Ingresa al perfil de cualquier usuario para supervisar sus pertenencias registradas o emitir alertas en su nombre.
              </Text>
            </View>

            {allUsers.map((user) => {
              const userAssetCount = assets.filter(
                (a) => a.ownerId === user.id || a.ownerEmail === user.email
              ).length;

              return (
                <TouchableOpacity
                  key={user.id}
                  style={styles.userCard}
                  onPress={() => setSelectedUserProfile(user)}
                  activeOpacity={0.85}>
                  <View style={styles.userCardAvatarCircle}>
                    <Text style={styles.userCardAvatarText}>{user.avatar}</Text>
                  </View>

                  <View style={styles.userCardInfoCol}>
                    <View style={styles.userCardNameRow}>
                      <Text style={styles.userCardName}>{user.name}</Text>
                      <View style={styles.userCardBadge}>
                        <Text style={styles.userCardBadgeText}>{user.badge}</Text>
                      </View>
                    </View>
                    <Text style={styles.userCardEmail}>{user.email}</Text>
                    <Text style={styles.userCardMeta}>
                      📍 {user.location} • 📦 {userAssetCount} bienes en Bóveda
                    </Text>
                  </View>

                  <Text style={styles.userCardArrow}>➔</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 3. PESTAÑA: ALERTAS ACTIVAS EN RADAR */}
        {activeTab === 'alerts' && (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>ALERTAS ACTIVAS EN NOTAPPLONE</Text>
              <Text style={styles.sectionSubtitle}>
                Supervisa las búsquedas hiperlocales en tiempo real y cancela o resuelve alertas cuando el bien sea recuperado.
              </Text>
            </View>

            {activeAlerts.length === 0 ? (
              <View style={styles.allDoneBox}>
                <Text style={styles.allDoneEmoji}>🛡️</Text>
                <Text style={styles.allDoneTitle}>NOTAPPLONE en calma</Text>
                <Text style={styles.allDoneSubtitle}>
                  No hay alertas activas de robo o extravío en este momento.
                </Text>
              </View>
            ) : (
              activeAlerts.map((alert) => (
                <View key={alert.id} style={styles.alertAdminCard}>
                  <View style={styles.alertAdminHeader}>
                    <View style={styles.alertAdminBadge}>
                      <Text style={styles.alertAdminBadgeText}>
                        {alert.hasRelocatedBySighting ? '🎯 REUBICADO' : '🚨 ACTIVA'} • {(alert.radiusMeters / 1000).toFixed(1)} KM
                      </Text>
                    </View>
                    <Text style={styles.alertAdminTime}>{alert.timestamp}</Text>
                  </View>

                  <Text style={styles.alertAdminTitle}>{alert.title}</Text>
                  <Text style={styles.alertAdminDesc} numberOfLines={2}>
                    {alert.description}
                  </Text>

                  <View style={styles.alertAdminMetaRow}>
                    <Text style={styles.alertAdminReporter}>
                      👤 Reportado por: {alert.reportedBy}
                    </Text>
                    {alert.address && (
                      <Text style={styles.alertAdminAddress} numberOfLines={1}>
                        📍 {alert.address}
                      </Text>
                    )}
                  </View>

                  {/* Acciones de Administrador */}
                  <View style={styles.alertAdminActionsRow}>
                    <TouchableOpacity
                      style={styles.alertCancelBtn}
                      onPress={() => handleCancelAlert(alert)}
                      activeOpacity={0.8}>
                      <Text style={styles.alertCancelBtnText}>🛑 Cancelar / Resolver Alerta</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.alertViewRadarBtn}
                      onPress={() => router.push('/radar')}
                      activeOpacity={0.8}>
                      <Text style={styles.alertViewRadarBtnText}>🗺️ Ver en Mapa</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* Acceso Rápido al Radar Ciudadano */}
        <TouchableOpacity
          style={styles.goToRadarButton}
          onPress={() => router.push('/radar')}
          activeOpacity={0.8}>
          <Text style={styles.goToRadarButtonText}>🗺️ Ir al Radar de Proximidad</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* MODAL DETALLE DE PERFIL DE USUARIO */}
      {selectedUserProfile && (
        <Modal
          visible={!!selectedUserProfile}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedUserProfile(null)}>
          <View style={styles.profileModalBackdrop}>
            <View style={styles.profileModalSheet}>
              <View style={styles.profileModalHeader}>
                <View style={styles.profileAvatarCircle}>
                  <Text style={styles.profileAvatarText}>{selectedUserProfile.avatar}</Text>
                </View>
                <View style={styles.profileHeaderInfo}>
                  <Text style={styles.profileName}>{selectedUserProfile.name}</Text>
                  <Text style={styles.profileEmail}>{selectedUserProfile.email}</Text>
                  <Text style={styles.profileBadge}>{selectedUserProfile.badge}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSelectedUserProfile(null)}
                  style={styles.profileCloseBtn}>
                  <Text style={styles.profileCloseBtnText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.profileScroll} showsVerticalScrollIndicator={false}>
                <View style={styles.profileMetaBox}>
                  <Text style={styles.profileMetaItem}>📞 Teléfono: {selectedUserProfile.phone || 'No registrado'}</Text>
                  <Text style={styles.profileMetaItem}>📍 Ubicación: {selectedUserProfile.location}</Text>
                  <Text style={styles.profileMetaItem}>🗓️ Miembro desde: {selectedUserProfile.joinedDate}</Text>
                </View>

                {/* Lista de pertenencias de este usuario */}
                <Text style={styles.profileAssetsTitle}>PERTENENCIAS REGISTRADAS EN BÓVEDA:</Text>
                {assets
                  .filter(
                    (a) =>
                      a.ownerId === selectedUserProfile.id ||
                      a.ownerEmail === selectedUserProfile.email
                  )
                  .map((asset) => (
                    <View key={asset.id} style={styles.profileAssetItem}>
                      {asset.photoUri ? (
                        <Image source={{ uri: asset.photoUri }} style={styles.profileAssetThumb} />
                      ) : (
                        <View style={[styles.profileAssetThumb, { alignItems: 'center', justifyContent: 'center' }]}>
                          <Text>📦</Text>
                        </View>
                      )}
                      <View style={styles.profileAssetInfo}>
                        <Text style={styles.profileAssetIdentifier}>{asset.identifier}</Text>
                        <Text style={styles.profileAssetDetails}>
                          {asset.brandOrBreed} | {asset.color}
                        </Text>
                        <Text style={styles.profileAssetStatus}>
                          {asset.status === 'verified' ? '🛡️ Certificado Oficial' : '⏳ Pendiente'}
                        </Text>
                      </View>
                    </View>
                  ))}

                {/* Botón para iniciar sesión como este usuario */}
                <TouchableOpacity
                  style={styles.loginAsUserBtn}
                  onPress={() => {
                    AuthStore.selectCitizenUser(selectedUserProfile.id);
                    setSelectedUserProfile(null);
                    Alert.alert(
                      'Perfil Cambiado',
                      `Ahora estás operando como ${selectedUserProfile.name}. Puedes emitir alertas con sus bienes.`
                    );
                    router.push('/');
                  }}
                  activeOpacity={0.85}>
                  <Text style={styles.loginAsUserBtnText}>
                    👤 Operar como este Usuario ({selectedUserProfile.name})
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Modal para ampliación de fotos/documentos */}
      <Modal
        visible={!!selectedImage}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedImage(null)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.closeModalButton}
            onPress={() => setSelectedImage(null)}>
            <Text style={styles.closeModalText}>✕ Cerrar</Text>
          </TouchableOpacity>
          {selectedImage && (
            <Image
              source={{ uri: selectedImage }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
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
    paddingBottom: 40,
  },
  deniedCard: {
    margin: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    marginTop: 60,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  deniedEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  deniedTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  deniedSubtitle: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 8,
    marginBottom: 20,
  },
  simulateAdminButton: {
    backgroundColor: '#0B192C',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 999,
    width: '100%',
    alignItems: 'center',
    marginBottom: 10,
  },
  simulateAdminText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  returnButton: {
    paddingVertical: 10,
  },
  returnButtonText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  adminHeader: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  adminBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  adminBadge: {
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 101, 0, 0.25)',
  },
  adminBadgeText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  switchRoleButton: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  switchRoleText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '700',
  },
  adminTitle: {
    color: '#0B192C',
    fontSize: 22,
    fontWeight: '800',
  },
  adminSubtitle: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  boldWhite: {
    color: '#0B192C',
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  metricCard: {
    flex: 1,
    padding: 12,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricActive: {
    borderColor: '#0B192C',
    backgroundColor: '#FFFFFF',
  },
  metricPending: {
    borderLeftWidth: 3,
    borderLeftColor: '#FF6500',
  },
  metricUsers: {
    borderLeftWidth: 3,
    borderLeftColor: '#0B192C',
  },
  metricAlerts: {
    borderLeftWidth: 3,
    borderLeftColor: '#DC2626',
  },
  metricNumber: {
    color: '#0B192C',
    fontSize: 20,
    fontWeight: '900',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#0B192C',
  },
  tabButtonText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  tabButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  sectionSubtitle: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  allDoneBox: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  allDoneEmoji: {
    fontSize: 32,
    marginBottom: 6,
  },
  allDoneTitle: {
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '800',
  },
  allDoneSubtitle: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  moderationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  ownerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerAvatarText: {
    fontSize: 16,
  },
  ownerInfoCol: {
    flex: 1,
  },
  ownerName: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  ownerEmail: {
    color: '#64748B',
    fontSize: 10.5,
  },
  pendingTag: {
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 101, 0, 0.3)',
  },
  pendingTagText: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '900',
  },
  assetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  assetTitleText: {
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '800',
  },
  assetTypeText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
  assetSpecs: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  assetFeaturesText: {
    color: '#475569',
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4,
  },
  comparisonLabel: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 8,
  },
  photosComparisonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  photoCol: {
    flex: 1,
  },
  photoTag: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    marginBottom: 4,
    alignSelf: 'flex-start',
  },
  photoTagText: {
    color: '#1D4ED8',
    fontSize: 8.5,
    fontWeight: '800',
  },
  photoTagDoc: {
    backgroundColor: '#FFF0E6',
  },
  photoTagTextDoc: {
    color: '#FF6500',
    fontSize: 8.5,
    fontWeight: '800',
  },
  comparisonImage: {
    width: '100%',
    height: 100,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
  },
  noDocPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapToZoom: {
    color: '#64748B',
    fontSize: 9,
    textAlign: 'center',
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rejectButton: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
  rejectButtonText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
  },
  approveButton: {
    flex: 1.5,
    backgroundColor: '#0B192C',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
  approveButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
    gap: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  userCardAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userCardAvatarText: {
    fontSize: 22,
  },
  userCardInfoCol: {
    flex: 1,
  },
  userCardNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userCardName: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '800',
  },
  userCardBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  userCardBadgeText: {
    color: '#1D4ED8',
    fontSize: 9,
    fontWeight: '700',
  },
  userCardEmail: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 1,
  },
  userCardMeta: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 3,
  },
  userCardArrow: {
    color: '#FF6500',
    fontSize: 16,
    fontWeight: '800',
  },
  alertAdminCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    marginBottom: 14,
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  alertAdminHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  alertAdminBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  alertAdminBadgeText: {
    color: '#DC2626',
    fontSize: 10,
    fontWeight: '900',
  },
  alertAdminTime: {
    color: '#64748B',
    fontSize: 11,
  },
  alertAdminTitle: {
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '800',
  },
  alertAdminDesc: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },
  alertAdminMetaRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 2,
  },
  alertAdminReporter: {
    color: '#475569',
    fontSize: 11,
  },
  alertAdminAddress: {
    color: '#FF6500',
    fontSize: 10.5,
  },
  alertAdminActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  alertCancelBtn: {
    flex: 1.6,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
  alertCancelBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  alertViewRadarBtn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
  alertViewRadarBtnText: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
  },
  goToRadarButton: {
    backgroundColor: '#0B192C',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 16,
  },
  goToRadarButtonText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  profileModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.45)',
    justifyContent: 'flex-end',
  },
  profileModalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    maxHeight: '85%',
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  profileModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  profileAvatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    fontSize: 24,
  },
  profileHeaderInfo: {
    flex: 1,
  },
  profileName: {
    color: '#0B192C',
    fontSize: 17,
    fontWeight: '800',
  },
  profileEmail: {
    color: '#64748B',
    fontSize: 12,
  },
  profileBadge: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 2,
  },
  profileCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCloseBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '800',
  },
  profileScroll: {
    marginTop: 14,
  },
  profileMetaBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    gap: 6,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profileMetaItem: {
    color: '#475569',
    fontSize: 12,
  },
  profileAssetsTitle: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  profileAssetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    gap: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profileAssetThumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  profileAssetInfo: {
    flex: 1,
  },
  profileAssetIdentifier: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
  },
  profileAssetDetails: {
    color: '#64748B',
    fontSize: 10.5,
  },
  profileAssetStatus: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 2,
  },
  loginAsUserBtn: {
    backgroundColor: '#0B192C',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 16,
  },
  loginAsUserBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeModalButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    zIndex: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  closeModalText: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '700',
  },
  fullscreenImage: {
    width: '90%',
    height: '70%',
  },
});
