import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableWithoutFeedback,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { UserProfile, UserRole } from '@/services/auth-store';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';

interface HamburgerMenuModalProps {
  visible: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  currentRole: UserRole;
  onOpenDiagnostics: () => void;
  onCenterUser: () => void;
  onChangeRole: () => void;
}

export function HamburgerMenuModal({
  visible,
  onClose,
  currentUser,
  currentRole,
  onOpenDiagnostics,
  onCenterUser,
  onChangeRole,
}: HamburgerMenuModalProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleNavigate = (path: string) => {
    onClose();
    router.push(path as any);
  };

  const handleAction = (action: () => void) => {
    onClose();
    action();
  };

  const isAdmin = currentRole === 'admin';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        {/* Tocador para cerrar el modal al pulsar fuera del panel */}
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdropDismissArea} />
        </TouchableWithoutFeedback>

        {/* Panel lateral derecho (Drawer táctico) */}
        <View
          style={[
            styles.drawerContainer,
            {
              paddingTop: Math.max(insets.top, 16),
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}>
          {/* Cabecera del Cajón con Botón Cerrar */}
          <View style={styles.drawerHeader}>
            <View style={styles.brandTitleRow}>
              <PulseBeacon color="#38bdf8" size={6} glowSize={12} />
              <Text style={styles.drawerBrandText}>MENÚ DE NAVEGACIÓN</Text>
            </View>
            <InteractivePressable
              onPress={onClose}
              style={styles.closeDrawerButton}
              activeScale={0.88}
              accessibilityLabel="Cerrar menú">
              <Text style={styles.closeDrawerText}>✕</Text>
            </InteractivePressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.drawerScroll}>
            {/* TARJETA DEL USUARIO ACTUAL Y ROL */}
            <View
              style={[
                styles.userProfileCard,
                isAdmin ? styles.userProfileAdmin : styles.userProfileCitizen,
              ]}>
              <View style={styles.userProfileRow}>
                <View
                  style={[
                    styles.userAvatarCircle,
                    isAdmin ? styles.userAvatarCircleAdmin : styles.userAvatarCircleCitizen,
                  ]}>
                  <Text style={styles.userAvatarEmoji}>{currentUser.avatar}</Text>
                </View>

                <View style={styles.userProfileTextCol}>
                  <View style={styles.roleBadgeRow}>
                    <Text
                      style={[
                        styles.roleBadgeText,
                        isAdmin ? styles.roleBadgeTextAdmin : styles.roleBadgeTextCitizen,
                      ]}>
                      {isAdmin ? 'MODO ADMINISTRADOR' : 'MODO CIUDADANO'}
                    </Text>
                  </View>
                  <Text style={styles.userNameText} numberOfLines={1}>
                    {currentUser.name}
                  </Text>
                  <Text style={styles.userEmailText} numberOfLines={1}>
                    {currentUser.email}
                  </Text>
                </View>
              </View>

              {/* Acceso rápido al perfil del titular */}
              <InteractivePressable
                style={styles.switchRoleButton}
                onPress={() => handleNavigate('/completar-perfil')}
                activeScale={0.96}
                activeTranslateY={1.5}
                feedbackMode="spring">
                <Text style={styles.switchRoleButtonText}>👤 Ver / Editar Mi Perfil</Text>
              </InteractivePressable>
            </View>

            {/* SECCIÓN DE NAVEGACIÓN PRINCIPAL */}
            <Text style={styles.menuSectionTitle}>ACCESOS RÁPIDOS</Text>

            {/* 1. PANTALLA DE INICIO */}
            <InteractivePressable
              style={styles.menuItem}
              onPress={() => handleNavigate('/dashboard')}
              activeScale={0.98}
              activeTranslateY={1}
              feedbackMode="spring">
              <View style={[styles.menuItemIconCircle, styles.iconHome]}>
                <Text style={styles.menuItemIconText}>🏠</Text>
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={styles.menuItemTitle}>Pantalla de Inicio</Text>
                <Text style={styles.menuItemSub}>Panel principal y alertas vigentes</Text>
              </View>
              <Text style={styles.menuItemArrow}>➔</Text>
            </InteractivePressable>

            {/* 2. LA BÓVEDA DE BIENES */}
            <InteractivePressable
              style={styles.menuItem}
              onPress={() => handleNavigate('/(tabs)/boveda')}
              activeScale={0.98}
              activeTranslateY={1}
              feedbackMode="spring">
              <View style={[styles.menuItemIconCircle, styles.iconVault]}>
                <Text style={styles.menuItemIconText}>🔐</Text>
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={styles.menuItemTitle}>La Bóveda de Bienes</Text>
                <Text style={styles.menuItemSub}>Mis mascotas, vehículos y registros</Text>
              </View>
              <Text style={styles.menuItemArrow}>➔</Text>
            </InteractivePressable>

            {/* 3. PANEL ADMINISTRADOR (100% invisible para ciudadanos, solo visible si is_admin = true) */}
            {isAdmin && (
              <InteractivePressable
                style={[styles.menuItem, styles.menuItemHighlighted]}
                onPress={() => handleNavigate('/(admin)/dashboard')}
                activeScale={0.98}
                activeTranslateY={1}
                feedbackMode="spring">
                <View style={[styles.menuItemIconCircle, styles.iconAdmin]}>
                  <Text style={styles.menuItemIconText}>🛡️</Text>
                </View>
                <View style={styles.menuItemTextCol}>
                  <Text style={[styles.menuItemTitle, styles.menuItemTitleAdmin]}>
                    Panel Administrador
                  </Text>
                  <Text style={styles.menuItemSub}>Validar documentos, moderar y cancelar alertas</Text>
                </View>
                <Text style={styles.menuItemArrow}>➔</Text>
              </InteractivePressable>
            )}

            {/* 4. MI CUENTA / REGISTRO */}
            <InteractivePressable
              style={styles.menuItem}
              onPress={() => handleNavigate('/(auth)/registro')}
              activeScale={0.98}
              activeTranslateY={1}
              feedbackMode="spring">
              <View style={[styles.menuItemIconCircle, styles.iconAccount]}>
                <Text style={styles.menuItemIconText}>👤</Text>
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={styles.menuItemTitle}>Registro y Cuenta</Text>
                <Text style={styles.menuItemSub}>Datos de usuario y sesión</Text>
              </View>
              <Text style={styles.menuItemArrow}>➔</Text>
            </InteractivePressable>

            {/* SECCIÓN DE HERRAMIENTAS TÁCTICAS */}
            <Text style={[styles.menuSectionTitle, { marginTop: 16 }]}>HERRAMIENTAS DEL MAPA</Text>

            {/* 5. CENTRAR GPS */}
            <InteractivePressable
              style={styles.menuItem}
              onPress={() => handleAction(onCenterUser)}
              activeScale={0.98}
              activeTranslateY={1}
              feedbackMode="spring">
              <View style={[styles.menuItemIconCircle, styles.iconGps]}>
                <Text style={styles.menuItemIconText}>📍</Text>
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={styles.menuItemTitle}>Centrar en mi GPS</Text>
                <Text style={styles.menuItemSub}>Enfocar mapa en tus coordenadas</Text>
              </View>
              <Text style={styles.menuItemArrow}>➔</Text>
            </InteractivePressable>

            {/* 6. DEBUG Y DIAGNÓSTICO */}
            <InteractivePressable
              style={styles.menuItem}
              onPress={() => handleAction(onOpenDiagnostics)}
              activeScale={0.98}
              activeTranslateY={1}
              feedbackMode="spring">
              <View style={[styles.menuItemIconCircle, styles.iconDebug]}>
                <Text style={styles.menuItemIconText}>🛠️</Text>
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={styles.menuItemTitle}>Diagnóstico y Debug</Text>
                <Text style={styles.menuItemSub}>Estado de satélite y capas de mapa</Text>
              </View>
              <Text style={styles.menuItemArrow}>➔</Text>
            </InteractivePressable>

            {/* PIE DE PÁGINA DEL CAJÓN */}
            <View style={styles.drawerFooter}>
              <Text style={styles.footerVersion}>NOTAPPLONE • v1.0</Text>
              <Text style={styles.footerSub}>Respuesta vecinal en radio de 1.0 km</Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.45)',
    flexDirection: 'row',
  },
  backdropDismissArea: {
    flex: 1,
  },
  drawerContainer: {
    width: '84%',
    maxWidth: 340,
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 1,
    borderLeftColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 16,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  drawerBrandText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  closeDrawerButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  closeDrawerText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '800',
  },
  drawerScroll: {
    padding: 16,
  },
  userProfileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  userProfileCitizen: {
    borderColor: '#FFD7BE',
    backgroundColor: '#FFF0E6',
  },
  userProfileAdmin: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  userProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  userAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  userAvatarCircleCitizen: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFD7BE',
  },
  userAvatarCircleAdmin: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FDE68A',
  },
  userAvatarEmoji: {
    fontSize: 22,
  },
  userProfileTextCol: {
    flex: 1,
  },
  roleBadgeRow: {
    marginBottom: 2,
  },
  roleBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  roleBadgeTextCitizen: {
    color: '#FF6500',
  },
  roleBadgeTextAdmin: {
    color: '#B45309',
  },
  userNameText: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '900',
  },
  userEmailText: {
    color: '#64748B',
    fontSize: 10.5,
  },
  switchRoleButton: {
    marginTop: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  switchRoleButtonText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
  },
  menuSectionTitle: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  menuItemHighlighted: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  menuItemIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHome: {
    backgroundColor: '#EFF6FF',
  },
  iconVault: {
    backgroundColor: '#FFF0E6',
  },
  iconAdmin: {
    backgroundColor: '#FEF3C7',
  },
  iconAccount: {
    backgroundColor: '#F1F5F9',
  },
  iconGps: {
    backgroundColor: '#F0FDF4',
  },
  iconDebug: {
    backgroundColor: '#FAF5FF',
  },
  menuItemIconText: {
    fontSize: 17,
  },
  menuItemTextCol: {
    flex: 1,
  },
  menuItemTitle: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  menuItemTitleAdmin: {
    color: '#B45309',
  },
  menuItemSub: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 2,
    lineHeight: 13,
  },
  menuItemArrow: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
  },
  drawerFooter: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
  },
  footerVersion: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
  },
  footerSub: {
    color: '#94A3B8',
    fontSize: 9.5,
    marginTop: 2,
  },
});
