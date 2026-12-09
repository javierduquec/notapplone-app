import React, { useState, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { AuthStore, COMMUNITY_USERS, UserProfile } from '@/services/auth-store';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';
import { signInWithSocial, SocialProvider } from '@/services/social-auth-service';

export default function WelcomeGatewayScreen() {
  const router = useRouter();
  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);

  const [selectedUserId, setSelectedUserId] = useState<string>(authState.user.id);
  const [showAllUsers, setShowAllUsers] = useState(false);

  const citizenUsers = COMMUNITY_USERS.filter((u) => u.role === 'citizen');
  const activeUser =
    COMMUNITY_USERS.find((u) => u.id === selectedUserId) || citizenUsers[0];

  const handleLogin = (userToLogin: UserProfile) => {
    AuthStore.login(userToLogin.id);
    router.replace('/dashboard');
  };

  const handleSocialLogin = async (provider: SocialProvider) => {
    try {
      const res = await signInWithSocial(provider);
      if (res.success) {
        router.replace('/dashboard');
      } else if (res.needsConfiguration) {
        Alert.alert(
          `Cuenta de ${provider === 'google' ? 'Google' : 'Apple'}`,
          `Para el inicio de sesión real, debes activar el switch de ${
            provider === 'google' ? 'Google' : 'Apple'
          } en tu panel de Supabase.\n\n¿Deseas ingresar de inmediato en Modo Verificado para continuar probando la app?`,
          [
            {
              text: 'Ingresar Ahora',
              onPress: () => {
                AuthStore.loginWithSocial(provider);
                router.replace('/dashboard');
              },
            },
            {
              text: 'Cancelar',
              style: 'cancel',
            },
          ]
        );
      } else if (res.error) {
        Alert.alert('Autenticación', res.error);
      }
    } catch {
      Alert.alert('Error', 'No se pudo completar el inicio de sesión.');
    }
  };

  const handleGoToRegister = () => {
    router.push('/(auth)/registro');
  };

  const handleEnterAsAdmin = () => {
    AuthStore.switchRole('admin', 'admin-001');
    router.replace('/(admin)/dashboard');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Encabezado y Marca Oficial NOTAPPLONE */}
        <View style={styles.brandHeader}>
          <View style={styles.liveTagRow}>
            <View style={styles.livePill}>
              <PulseBeacon color="#FF6500" size={7} glowSize={14} />
              <Text style={styles.livePillText}>RED HIPERLOCAL 1.0 KM</Text>
            </View>
            <View style={styles.safeTag}>
              <Ionicons name="shield-checkmark" size={12} color="#16A34A" />
              <Text style={styles.safeTagText}>COMUNIDAD PROTEGIDA</Text>
            </View>
          </View>

          <View style={styles.brandTitleRow}>
            <View style={styles.brandIconWrapper}>
              <Image
                source={require('../../assets/images/logo.png')}
                style={styles.brandIcon}
                resizeMode="contain"
              />
            </View>
            <View>
              <Text style={styles.brandTitle}>NOTAPPLONE</Text>
              <Text style={styles.brandTagline}>Alerta Inmediata Vecinal</Text>
            </View>
          </View>

          <Text style={styles.brandDescription}>
            Plataforma comunitaria para proteger mascotas, vehículos y pertenencias
            en tiempo real con auxilio ciudadano inmediato.
          </Text>
        </View>

        {/* Sección Principal de Acceso (Entrar o Registrarse) - Soft Bento Card */}
        <View style={styles.primaryActionsCard}>
          <Text style={styles.cardHeaderTitle}>BIENVENIDO AL SISTEMA</Text>
          <Text style={styles.cardHeaderSub}>
            Inicia sesión con tu perfil verificado o únete a la red vecinal.
          </Text>

          {/* Tarjeta del Usuario Seleccionado para Entrar */}
          <View style={styles.selectedUserCard}>
            <View style={styles.userAvatarCircle}>
              <Text style={styles.userAvatarEmoji}>{activeUser.avatar}</Text>
            </View>
            <View style={styles.userInfoCol}>
              <View style={styles.userNameBadgeRow}>
                <Text style={styles.userNameText}>{activeUser.name}</Text>
                <View style={styles.ratingPill}>
                  <Ionicons name="star" size={11} color="#FF6500" />
                  <Text style={styles.ratingPillVal}>
                    {activeUser.rating.toFixed(1)}
                  </Text>
                </View>
              </View>
              <Text style={styles.userLocationText}>
                {activeUser.badge} • {activeUser.location}
              </Text>
              <Text style={styles.userHelpsText}>
                🤝 {activeUser.communityHelpsCount} ayudas comunitarias aportadas
              </Text>
            </View>
          </View>

          {/* Botón 1: Entrar (Iniciar Sesión) - Full Pill Deep Navy */}
          <InteractivePressable
            style={styles.btnLoginPrimary}
            onPress={() => handleLogin(activeUser)}
            activeScale={0.96}
            activeTranslateY={2}
            feedbackMode="spring">
            <Ionicons name="log-in-outline" size={20} color="#FFFFFF" />
            <Text style={styles.btnLoginPrimaryText}>
              Entrar como {activeUser.name.split(' ')[0]} ➔
            </Text>
          </InteractivePressable>

          {/* Botón 2: Registrarse (Crear Cuenta) - Full Pill Warm Amber */}
          <InteractivePressable
            style={styles.btnRegisterSecondary}
            onPress={handleGoToRegister}
            activeScale={0.96}
            activeTranslateY={1.5}
            feedbackMode="spring">
            <Ionicons name="person-add-outline" size={18} color="#FF6500" />
            <Text style={styles.btnRegisterSecondaryText}>
              Crear Nueva Cuenta (Registro)
            </Text>
          </InteractivePressable>

          {/* Separador Elegante Soft Bento */}
          <View style={styles.socialDividerRow}>
            <View style={styles.socialDividerLine} />
            <Text style={styles.socialDividerText}>O INGRESA AL INSTANTE CON</Text>
            <View style={styles.socialDividerLine} />
          </View>

          {/* Botones Profesionales de Google y Apple (Apple HIG & Google Identity) */}
          <View style={styles.socialButtonsCol}>
            {/* Botón Continuar con Google */}
            <InteractivePressable
              style={styles.btnSocialGoogle}
              onPress={() => handleSocialLogin('google')}
              activeScale={0.96}
              activeTranslateY={1.5}
              feedbackMode="spring"
              accessibilityLabel="Continuar con Google">
              <View style={styles.socialIconBadgeGoogle}>
                <Ionicons name="logo-google" size={18} color="#EA4335" />
              </View>
              <Text style={styles.btnSocialGoogleText}>Continuar con Google</Text>
            </InteractivePressable>

            {/* Botón Continuar con Apple */}
            <InteractivePressable
              style={styles.btnSocialApple}
              onPress={() => handleSocialLogin('apple')}
              activeScale={0.96}
              activeTranslateY={1.5}
              feedbackMode="spring"
              accessibilityLabel="Continuar con Apple">
              <View style={styles.socialIconBadgeApple}>
                <Ionicons name="logo-apple" size={19} color="#FFFFFF" />
              </View>
              <Text style={styles.btnSocialAppleText}>Continuar con Apple</Text>
            </InteractivePressable>
          </View>
        </View>

        {/* Selector de perfiles de demostración para Expo Go - Soft Bento Grid */}
        <View style={styles.demoSectionCard}>
          <View style={styles.demoHeaderRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.demoSectionTitle}>
                CAMBIAR VECINO / PERFIL DEMO
              </Text>
              <Text style={styles.demoSectionSub}>
                Prueba interactuando entre el dueño y los testigos:
              </Text>
            </View>
            <InteractivePressable
              onPress={() => setShowAllUsers(!showAllUsers)}
              style={styles.togglePill}
              activeScale={0.92}>
              <Text style={styles.togglePillText}>
                {showAllUsers ? 'Ver Menos' : 'Ver Todos'}
              </Text>
            </InteractivePressable>
          </View>

          <View style={styles.usersGrid}>
            {(showAllUsers ? citizenUsers : citizenUsers.slice(0, 3)).map((u) => {
              const isSelected = u.id === activeUser.id;
              return (
                <InteractivePressable
                  key={u.id}
                  style={[
                    styles.userChoiceCard,
                    isSelected && styles.userChoiceCardSelected,
                  ]}
                  onPress={() => {
                    setSelectedUserId(u.id);
                    handleLogin(u);
                  }}
                  activeScale={0.97}
                  activeTranslateY={1}>
                  <View style={styles.choiceAvatarBox}>
                    <Text style={styles.choiceAvatarEmoji}>{u.avatar}</Text>
                  </View>
                  <View style={styles.choiceInfoCol}>
                    <Text style={styles.choiceName} numberOfLines={1}>
                      {u.name}
                    </Text>
                    <View style={styles.choiceStarRow}>
                      <Ionicons name="star" size={11} color="#FF6500" />
                      <Text style={styles.choiceStarVal}>
                        {u.rating.toFixed(1)}
                      </Text>
                      <Text style={styles.choiceBadgeTag} numberOfLines={1}>
                        • {u.badge}
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={isSelected ? '#FF6500' : '#94A3B8'}
                  />
                </InteractivePressable>
              );
            })}
          </View>
        </View>

        {/* Acceso a Modo Administrador - Soft Bento Amber Banner */}
        <InteractivePressable
          style={styles.adminAccessBar}
          onPress={handleEnterAsAdmin}
          activeScale={0.97}
          activeTranslateY={1}>
          <View style={styles.adminIconBox}>
            <Ionicons name="shield-checkmark" size={18} color="#B45309" />
          </View>
          <View style={styles.adminTextCol}>
            <Text style={styles.adminBarTitle}>Central de Monitoreo & Control</Text>
            <Text style={styles.adminBarSub}>
              Panel moderador de validación de documentos y gestión
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={16} color="#B45309" />
        </InteractivePressable>

        {/* Pie con nota de privacidad */}
        <View style={styles.footerNote}>
          <Ionicons name="lock-closed" size={13} color="#64748B" />
          <Text style={styles.footerNoteText}>
            Tus datos y pertenencias están protegidos bajo protocolos de privacidad.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 36,
  },
  brandHeader: {
    marginBottom: 20,
  },
  liveTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  livePillText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  safeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  safeTagText: {
    color: '#16A34A',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 6,
  },
  brandIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  brandIcon: {
    width: 42,
    height: 42,
  },
  brandTitle: {
    color: '#0B192C',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  brandTagline: {
    color: '#FF6500',
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 1,
  },
  brandDescription: {
    color: '#64748B',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  primaryActionsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    padding: 20,
    marginBottom: 18,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  cardHeaderTitle: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  cardHeaderSub: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
    marginBottom: 16,
  },
  selectedUserCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  userAvatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FFD7BE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarEmoji: {
    fontSize: 24,
  },
  userInfoCol: {
    flex: 1,
  },
  userNameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userNameText: {
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '900',
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  ratingPillVal: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
  },
  userLocationText: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },
  userHelpsText: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  btnLoginPrimary: {
    backgroundColor: '#0B192C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 999,
    marginBottom: 10,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  btnLoginPrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  btnRegisterSecondary: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 999,
  },
  btnRegisterSecondaryText: {
    color: '#FF6500',
    fontSize: 13,
    fontWeight: '900',
  },
  socialDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
    gap: 10,
  },
  socialDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  socialDividerText: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  socialButtonsCol: {
    gap: 10,
  },
  btnSocialGoogle: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  socialIconBadgeGoogle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSocialGoogleText: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  btnSocialApple: {
    backgroundColor: '#000000',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 999,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  socialIconBadgeApple: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSocialAppleText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  demoSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 16,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  demoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  demoSectionTitle: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  demoSectionSub: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },
  togglePill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  togglePillText: {
    color: '#0B192C',
    fontSize: 10.5,
    fontWeight: '800',
  },
  usersGrid: {
    gap: 8,
  },
  userChoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  userChoiceCardSelected: {
    borderColor: '#FF6500',
    backgroundColor: '#FFF0E6',
  },
  choiceAvatarBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  choiceAvatarEmoji: {
    fontSize: 18,
  },
  choiceInfoCol: {
    flex: 1,
  },
  choiceName: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  choiceStarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  choiceStarVal: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '900',
  },
  choiceBadgeTag: {
    color: '#64748B',
    fontSize: 11,
    flex: 1,
  },
  adminAccessBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
    gap: 12,
    marginBottom: 20,
  },
  adminIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminTextCol: {
    flex: 1,
  },
  adminBarTitle: {
    color: '#B45309',
    fontSize: 12.5,
    fontWeight: '900',
  },
  adminBarSub: {
    color: '#78350F',
    fontSize: 11,
    marginTop: 1,
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerNoteText: {
    color: '#64748B',
    fontSize: 11.5,
  },
});
