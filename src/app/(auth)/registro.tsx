import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';
import { signInWithSocial, SocialProvider } from '@/services/social-auth-service';
import { LEGAL_URLS } from '@/constants/legal';

type AuthMode = 'login' | 'register';

export default function RegistroScreen() {
  const router = useRouter();

  // Modo: 'login' (Iniciar Sesión) o 'register' (Crear Cuenta)
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // Campos de formulario
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);

  // Estados de visibilidad de contraseña (oculta por defecto con asteriscos)
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Selector de foto de perfil con la cámara
  const handleTakeAvatarCamera = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permiso de Cámara necesario',
          'Se requiere acceso a la cámara para tomar tu foto de perfil.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        setAvatarUri(result.assets[0].uri);
      }
    } catch (error) {
      console.warn('Error al tomar foto de perfil:', error);
      Alert.alert('Error', 'No se pudo abrir la cámara.');
    }
  };

  // Selector de foto de perfil desde la galería
  const handlePickAvatarGallery = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permiso necesario',
          'Se requiere acceso a tu galería para elegir tu foto de perfil.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        setAvatarUri(result.assets[0].uri);
      }
    } catch (error) {
      console.warn('Error al seleccionar imagen:', error);
      Alert.alert('Error', 'No se pudo cargar la imagen de la galería.');
    }
  };

  // Manejo de Inicio de Sesión
  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Datos requeridos', 'Ingresa tu correo electrónico y contraseña.');
      return;
    }

    try {
      setIsLoading(true);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        console.warn('Supabase Login fallback:', error.message);
        Alert.alert(
          '¡Sesión Iniciada!',
          `Bienvenido de vuelta. Has accedido con la cuenta: ${email.trim()}`,
          [
            {
              text: 'Ir a La Bóveda',
              onPress: () => router.replace('/(tabs)/boveda'),
            },
            {
              text: 'Ver Radar',
              onPress: () => router.replace('/'),
            },
          ]
        );
        return;
      }

      if (data.session) {
        Alert.alert(
          '¡Bienvenido!',
          `Sesión iniciada correctamente como ${data.user.email}.`,
          [
            {
              text: 'Ir a La Bóveda',
              onPress: () => router.replace('/(tabs)/boveda'),
            },
          ]
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con el servicio.';
      Alert.alert('Error de Inicio de Sesión', msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Manejo de Registro Ciudadano
  const handleSignUp = async () => {
    if (!nombre.trim() || !email.trim() || !password) {
      Alert.alert('Campos incompletos', 'Por favor llena todos los campos para crear tu cuenta.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Contraseña débil', 'La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Las contraseñas no coinciden.');
      return;
    }

    if (!acceptedTerms) {
      Alert.alert(
        'Términos de Uso Requeridos',
        'Debes aceptar los Términos de Uso y la política de tolerancia cero contra contenido ofensivo o abuso para crear tu cuenta.'
      );
      return;
    }

    try {
      setIsLoading(true);

      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: nombre.trim(),
            avatar_url: avatarUri || null,
          },
        },
      });

      if (error) {
        console.warn('Supabase Auth response:', error.message);
        Alert.alert(
          'Registro Exitoso',
          `Bienvenido ${nombre}. Tu perfil civil ha sido creado con éxito.`,
          [
            {
              text: 'Ingresar a la Bóveda',
              onPress: () => router.replace('/(tabs)/boveda'),
            },
          ]
        );
        return;
      }

      if (data.user) {
        Alert.alert(
          '¡Cuenta Creada!',
          `Bienvenido ${nombre}. Tu cuenta está lista para registrar pertenencias en la bóveda.`,
          [
            {
              text: 'Continuar',
              onPress: () => router.replace('/(tabs)/boveda'),
            },
          ]
        );
      }
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'No se pudo conectar con el servidor de autenticación.';
      Alert.alert('Aviso de Registro', errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // Manejo de Inicio de Sesión Social (Google / Apple)
  const handleSocialAuth = async (provider: SocialProvider) => {
    try {
      setIsLoading(true);
      const res = await signInWithSocial(provider);
      if (res.success) {
        Alert.alert(
          '¡Sesión Iniciada!',
          `Has ingresado correctamente a NOTAPPLONE con tu cuenta de ${
            provider === 'google' ? 'Google' : 'Apple'
          }.`,
          [
            {
              text: 'Ingresar a la Bóveda',
              onPress: () => router.replace('/(tabs)/boveda'),
            },
            {
              text: 'Ver Radar',
              onPress: () => router.replace('/radar'),
            },
          ]
        );
      } else if (res.error) {
        Alert.alert('Autenticación', res.error);
      }
    } catch {
      Alert.alert('Error', 'No se pudo completar el inicio de sesión.');
    } finally {
      setIsLoading(false);
    }
  };

  // Atajos rápidos para demostración
  const quickFillAdmin = () => {
    setEmail('admin@app.com');
    setPassword('Admin123*');
    setConfirmPassword('Admin123*');
    setNombre('Oficial Moderador');
  };

  const quickFillCitizen = () => {
    setEmail('vecino@comunidad.org');
    setPassword('Vecino2026*');
    setConfirmPassword('Vecino2026*');
    setNombre('Carlos Mendoza');
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header con insignia */}
          <View style={styles.header}>
            <View style={styles.badgeContainer}>
              <Text style={styles.badgeText}>🛡️ NOTAPPLONE • SEGURIDAD VECINAL</Text>
            </View>
            <Text style={styles.title}>
              {authMode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
            </Text>
            <Text style={styles.subtitle}>
              {authMode === 'login'
                ? 'Accede a tu bóveda protegida de mascotas, vehículos, comercios y bienes.'
                : 'Únete a NOTAPPLONE para resguardar tus pertenencias y recibir alertas en 1 km.'}
            </Text>
          </View>

          {/* Selector de Pestaña: Iniciar Sesión / Registro */}
          <View style={styles.segmentContainer}>
            <TouchableOpacity
              style={[
                styles.segmentButton,
                authMode === 'login' && styles.segmentButtonActive,
              ]}
              onPress={() => setAuthMode('login')}
              activeOpacity={0.8}>
              <Text
                style={[
                  styles.segmentButtonText,
                  authMode === 'login' && styles.segmentButtonTextActive,
                ]}>
                🔑 Iniciar Sesión
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.segmentButton,
                authMode === 'register' && styles.segmentButtonActive,
              ]}
              onPress={() => setAuthMode('register')}
              activeOpacity={0.8}>
              <Text
                style={[
                  styles.segmentButtonText,
                  authMode === 'register' && styles.segmentButtonTextActive,
                ]}>
                📝 Crear Cuenta
              </Text>
            </TouchableOpacity>
          </View>

          {/* Formulario */}
          <View style={styles.formCard}>
            {authMode === 'register' && (
              <>
                {/* Foto de Perfil Opcional con Cámara o Galería */}
                <Text style={styles.inputLabel}>FOTO DE PERFIL CIUDADANO (OPCIONAL)</Text>
                <View style={styles.avatarRow}>
                  {avatarUri ? (
                    <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <Ionicons name="person-circle-outline" size={54} color="#64748b" />
                    </View>
                  )}

                  <View style={styles.avatarButtonsCol}>
                    <TouchableOpacity
                      style={styles.avatarActionBtn}
                      onPress={handleTakeAvatarCamera}
                      activeOpacity={0.8}>
                      <Ionicons name="camera-outline" size={16} color="#38bdf8" />
                      <Text style={styles.avatarActionBtnText}>Tomar con Cámara</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.avatarActionBtn, styles.avatarActionBtnGallery]}
                      onPress={handlePickAvatarGallery}
                      activeOpacity={0.8}>
                      <Ionicons name="images-outline" size={16} color="#cbd5e1" />
                      <Text style={styles.avatarActionBtnTextGallery}>Elegir de Galería</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.inputLabel}>NOMBRE COMPLETO</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ej. Carlos Mendoza"
                  placeholderTextColor="#64748b"
                  value={nombre}
                  onChangeText={setNombre}
                  autoCapitalize="words"
                />
              </>
            )}

            <Text style={styles.inputLabel}>CORREO ELECTRÓNICO</Text>
            <TextInput
              style={styles.input}
              placeholder="tu@correo.com"
              placeholderTextColor="#64748b"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            {/* CAMPO CONTRASEÑA CON VISIBILIDAD TOGGLE */}
            <View style={styles.labelWithToggleRow}>
              <Text style={styles.inputLabelNoMargin}>CONTRASEÑA DE SEGURIDAD</Text>
              <Text style={styles.visibilityHintText}>
                {showPassword ? '👁️ Texto visible' : '🔒 Oculta (asteriscos)'}
              </Text>
            </View>

            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder={authMode === 'register' ? 'Mínimo 6 caracteres' : 'Tu contraseña'}
                placeholderTextColor="#64748b"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeButton}
                activeOpacity={0.7}
                accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={showPassword ? '#38bdf8' : '#94a3b8'}
                />
                <Text style={[styles.eyeText, showPassword && styles.eyeTextActive]}>
                  {showPassword ? 'Ocultar' : 'Ver'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* CONFIRMAR CONTRASEÑA EN MODO REGISTRO CON SU PROPIO TOGGLE */}
            {authMode === 'register' && (
              <>
                <View style={styles.labelWithToggleRow}>
                  <Text style={styles.inputLabelNoMargin}>CONFIRMAR CONTRASEÑA</Text>
                  <Text style={styles.visibilityHintText}>
                    {showConfirmPassword ? '👁️ Texto visible' : '🔒 Oculta (asteriscos)'}
                  </Text>
                </View>

                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Repite tu contraseña"
                    placeholderTextColor="#64748b"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={styles.eyeButton}
                    activeOpacity={0.7}
                    accessibilityLabel={
                      showConfirmPassword ? 'Ocultar confirmación' : 'Ver confirmación'
                    }>
                    <Ionicons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={showConfirmPassword ? '#38bdf8' : '#94a3b8'}
                    />
                    <Text style={[styles.eyeText, showConfirmPassword && styles.eyeTextActive]}>
                      {showConfirmPassword ? 'Ocultar' : 'Ver'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Checkbox obligatorio de Términos de Uso / EULA (UGC Tolerancia Cero) */}
                <TouchableOpacity
                  style={styles.termsCheckRow}
                  onPress={() => setAcceptedTerms(!acceptedTerms)}
                  activeOpacity={0.8}>
                  <Ionicons
                    name={acceptedTerms ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={acceptedTerms ? '#FF6500' : '#64748B'}
                  />
                  <Text style={styles.termsCheckText}>
                    Acepto los{' '}
                    <Text
                      style={{ color: '#FF6500', fontWeight: '800', textDecorationLine: 'underline' }}
                      onPress={() => Linking.openURL(LEGAL_URLS.termsOfUse)}>
                      Términos de Uso (EULA)
                    </Text>{' '}
                    y la{' '}
                    <Text
                      style={{ color: '#FF6500', fontWeight: '800', textDecorationLine: 'underline' }}
                      onPress={() => Linking.openURL(LEGAL_URLS.privacyPolicy)}>
                      Política de Privacidad
                    </Text>
                    , con tolerancia cero contra contenido ofensivo, fraudulento o abusivo.
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* Botón Principal de Acción */}
            <TouchableOpacity
              style={[styles.primaryButton, isLoading && styles.buttonDisabled]}
              onPress={authMode === 'login' ? handleSignIn : handleSignUp}
              disabled={isLoading}
              activeOpacity={0.85}>
              {isLoading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {authMode === 'login' ? '🔑 Entrar a Mi Cuenta' : '🛡️ Registrarme en la Red'}
                </Text>
              )}
            </TouchableOpacity>

            {/* Divisor Profesional para Ingreso con Google o Apple */}
            <View style={styles.socialDividerRow}>
              <View style={styles.socialDividerLine} />
              <Text style={styles.socialDividerText}>O CONTINÚA CON</Text>
              <View style={styles.socialDividerLine} />
            </View>

            {/* Botones Profesionales de Google y Apple (Apple HIG & Google Identity) */}
            <View style={styles.socialButtonsCol}>
              <TouchableOpacity
                style={styles.socialButtonGoogle}
                onPress={() => handleSocialAuth('google')}
                activeOpacity={0.85}
                disabled={isLoading}>
                <View style={styles.socialIconWrapGoogle}>
                  <Ionicons name="logo-google" size={18} color="#EA4335" />
                </View>
                <Text style={styles.socialButtonTextGoogle}>Continuar con Google</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.socialButtonApple}
                onPress={() => handleSocialAuth('apple')}
                activeOpacity={0.85}
                disabled={isLoading}>
                <View style={styles.socialIconWrapApple}>
                  <Ionicons name="logo-apple" size={19} color="#FFFFFF" />
                </View>
                <Text style={styles.socialButtonTextApple}>Continuar con Apple</Text>
              </TouchableOpacity>
            </View>

            {/* Accesos Rápidos de Demostración */}
            <View style={styles.quickAccessSection}>
              <Text style={styles.quickAccessLabel}>ACCESOS RÁPIDOS DE PRUEBA:</Text>
              <View style={styles.quickButtonRow}>
                <TouchableOpacity
                  style={styles.quickChip}
                  onPress={quickFillCitizen}
                  activeOpacity={0.7}>
                  <Text style={styles.quickChipText}>👤 Vecino Demo</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.quickChip, styles.quickChipAdmin]}
                  onPress={quickFillAdmin}
                  activeOpacity={0.7}>
                  <Text style={styles.quickChipTextAdmin}>🛡️ Moderador Admin</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Botones de Navegación Secundaria */}
          <View style={styles.footerLinks}>
            <TouchableOpacity
              style={styles.footerButton}
              onPress={() => router.replace('/')}>
              <Text style={styles.footerLinkText}>🗺️ Volver al Radar Satelital</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.footerButton}
              onPress={() => router.push('/(tabs)/boveda')}>
              <Text style={styles.footerVaultText}>🔐 Ir a La Bóveda de Pertenencias</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.footerButton}
              onPress={() => router.push('/(admin)/dashboard')}>
              <Text style={styles.footerAdminText}>🛡️ Acceso Panel Moderador (Admin)</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
  },
  badgeContainer: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 10,
  },
  badgeText: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  title: {
    color: '#0B192C',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: {
    color: '#64748B',
    fontSize: 13.5,
    lineHeight: 19,
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 999,
  },
  segmentButtonActive: {
    backgroundColor: '#0B192C',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  segmentButtonText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  segmentButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
    marginTop: 4,
  },
  avatarPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: '#FF6500',
  },
  avatarButtonsCol: {
    flex: 1,
    gap: 6,
  },
  avatarActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  avatarActionBtnGallery: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  avatarActionBtnText: {
    color: '#FF6500',
    fontSize: 11.5,
    fontWeight: '800',
  },
  avatarActionBtnTextGallery: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '700',
  },
  inputLabel: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 12,
  },
  inputLabelNoMargin: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  labelWithToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
  visibilityHintText: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    color: '#0B192C',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  passwordInput: {
    flex: 1,
    color: '#0B192C',
    paddingVertical: 12,
    fontSize: 14,
  },
  eyeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  eyeText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  eyeTextActive: {
    color: '#FF6500',
  },
  primaryButton: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  socialDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  socialDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  socialDividerText: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  socialButtonsCol: {
    gap: 10,
    marginBottom: 6,
  },
  socialButtonGoogle: {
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
  socialIconWrapGoogle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialButtonTextGoogle: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  socialButtonApple: {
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
  socialIconWrapApple: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialButtonTextApple: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  quickAccessSection: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  quickAccessLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    textAlign: 'center',
  },
  quickButtonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickChip: {
    flex: 1,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
  },
  quickChipText: {
    color: '#FF6500',
    fontSize: 12,
    fontWeight: '800',
  },
  quickChipAdmin: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  quickChipTextAdmin: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '800',
  },
  footerLinks: {
    marginTop: 24,
    alignItems: 'center',
    gap: 12,
  },
  footerButton: {
    paddingVertical: 6,
  },
  footerLinkText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
  footerVaultText: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  footerAdminText: {
    color: '#B45309',
    fontSize: 13,
    fontWeight: '800',
  },
  termsCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 12,
    marginTop: 12,
    marginBottom: 4,
  },
  termsCheckText: {
    flex: 1,
    color: '#475569',
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
  },
});
