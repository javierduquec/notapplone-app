import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AuthStore, DocumentType } from '@/services/auth-store';
import { LEGAL_URLS } from '@/constants/legal';

export default function CompletarPerfilScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();

  const currentUser = AuthStore.getCurrentUser();

  // Estados de formulario
  const [fullName, setFullName] = useState(currentUser.name || '');
  const [documentType, setDocumentType] = useState<DocumentType>(
    currentUser.documentType || 'CC'
  );
  const [documentNumber, setDocumentNumber] = useState(currentUser.documentNumber || '');
  const [phoneNumber, setPhoneNumber] = useState(
    currentUser.phone?.replace(/^\+57\s*/, '') || ''
  );
  const [habeasDataAccepted, setHabeasDataAccepted] = useState(
    !!currentUser.habeasDataAcceptedAt || false
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const handleDeleteAccount = () => {
    Alert.alert(
      '⚠️ Eliminar mi cuenta y datos',
      'Esta acción eliminará permanentemente tu cuenta de NOTAPPLONE, tu perfil, tu bóveda de pertenencias, tus fotografías, alertas activas y tokens de notificación.\n\nEsta operación es irreversible.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Confirmación Final',
              '¿Estás completamente seguro de eliminar definitivamente tu cuenta y todos tus datos?',
              [
                { text: 'No, conservar cuenta', style: 'cancel' },
                {
                  text: 'Sí, eliminar todo',
                  style: 'destructive',
                  onPress: async () => {
                    setIsDeletingAccount(true);
                    try {
                      const res = await AuthStore.deleteMyAccount();
                      if (res.success) {
                        Alert.alert(
                          'Cuenta Eliminada',
                          'Tu cuenta y todos tus datos han sido eliminados permanentemente de NOTAPPLONE.',
                          [{ text: 'Aceptar', onPress: () => router.replace('/welcome') }]
                        );
                      } else {
                        Alert.alert(
                          'No se pudo eliminar',
                          res.error || 'Intenta iniciar sesión nuevamente antes de eliminar tu cuenta.'
                        );
                      }
                    } finally {
                      setIsDeletingAccount(false);
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  // Si la cédula ya fue registrada previamente, se bloquea por seguridad
  const isDocumentLocked = !!(currentUser.documentNumber && currentUser.profileCompleted);

  const cleanPhone = (val: string) => {
    return val.replace(/[^0-9]/g, '').slice(0, 10);
  };

  const cleanDocNumber = (val: string) => {
    return val.replace(/[^0-9A-Za-z]/g, '').slice(0, 15);
  };

  const handleSaveProfile = async () => {
    const trimmedName = fullName.trim();
    const trimmedDoc = documentNumber.trim();
    const trimmedPhone = phoneNumber.trim();

    if (!trimmedName) {
      Alert.alert('Nombre Requerido', 'Por favor ingresa tu nombre y apellido completos.');
      return;
    }

    if (!trimmedDoc || trimmedDoc.length < 6) {
      Alert.alert(
        'Documento Inválido',
        'Ingresa un número de documento válido (mínimo 6 caracteres).'
      );
      return;
    }

    if (!trimmedPhone || trimmedPhone.length < 10) {
      Alert.alert(
        'Teléfono Celular Inválido',
        'Ingresa tu número de celular colombiano de 10 dígitos (ej. 310 123 4567).'
      );
      return;
    }

    if (!habeasDataAccepted) {
      Alert.alert(
        'Autorización Legal Requerida',
        'Debes aceptar la autorización de tratamiento de datos personales (Ley 1581) para continuar.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      // 🔒 Verificar que el número de identificación no esté ya registrado en otra cuenta
      if (!isDocumentLocked) {
        const docAlreadyUsed = await AuthStore.isDocumentNumberRegistered(
          trimmedDoc,
          currentUser.id
        );
        if (docAlreadyUsed) {
          Alert.alert(
            '⚠️ Identificación ya registrada',
            `El número de identificación "${trimmedDoc}" ya se encuentra registrado en otra cuenta de NOTAPPLONE.\n\nCada usuario y su documento de identidad solo pueden registrarse una vez.`
          );
          return;
        }
      }

      const fullFormattedPhone = `+57 ${trimmedPhone}`;

      AuthStore.completeProfile({
        documentType,
        documentNumber: trimmedDoc,
        phoneNumber: fullFormattedPhone,
        fullName: trimmedName,
        habeasDataAccepted: true,
      });

      if (returnTo === 'registrar-objeto') {
        Alert.alert(
          '✅ Perfil Oficial Completado',
          'Tus datos de titular han sido guardados con éxito. Ahora puedes registrar tu pertenencia.',
          [
            {
              text: 'Continuar al Registro ➔',
              onPress: () => router.replace('/registrar-objeto'),
            },
          ]
        );
      } else {
        Alert.alert(
          '✅ Perfil Actualizado',
          'Tus datos han sido actualizados en la Bóveda Segura.',
          [{ text: 'Aceptar', onPress: () => router.back() }]
        );
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Error al guardar el perfil.';
      Alert.alert('Error', errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* BARRA SUPERIOR */}
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color="#0B192C" />
            </TouchableOpacity>

            <View style={styles.badgeTitular}>
              <Ionicons name="shield-checkmark" size={13} color="#FF6500" />
              <Text style={styles.badgeTitularText}>DATOS DEL TITULAR</Text>
            </View>
          </View>

          {/* TÍTULO Y DESCRIPCIÓN */}
          <Text style={styles.mainTitle}>Completar Perfil Oficial</Text>
          <Text style={styles.mainSubtitle}>
            Para registrar vehículos, bicicletas o mascotas a tu nombre, requerimos validar tu
            identidad como titular de la cuenta una sola vez.
          </Text>

          {/* TARJETA INFORMATIVA BENTO */}
          <View style={styles.infoBentoCard}>
            <View style={styles.infoIconWrap}>
              <Ionicons name="finger-print" size={22} color="#FF6500" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoBentoTitle}>Registro Seguro y Único</Text>
              <Text style={styles.infoBentoText}>
                Tus datos de cédula y teléfono son estrictamente confidenciales (Ley 1581) y nunca se
                comparten públicamente en el radar comunitario.
              </Text>
            </View>
          </View>

          {/* FORMULARIO BENTO */}
          <View style={styles.formCard}>
            {/* 1. Nombre Completo */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>NOMBRE COMPLETO DEL TITULAR</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Nombre y Apellidos"
                placeholderTextColor="#94A3B8"
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />
            </View>

            {/* 2. Tipo de Documento */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>TIPO DE DOCUMENTO</Text>
              <View style={styles.docTypeRow}>
                {(['CC', 'CE', 'PASAPORTE'] as DocumentType[]).map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.docTypeBtn,
                      documentType === type && styles.docTypeBtnActive,
                      isDocumentLocked && styles.docTypeBtnDisabled,
                    ]}
                    onPress={() => !isDocumentLocked && setDocumentType(type)}
                    disabled={isDocumentLocked}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.docTypeBtnText,
                        documentType === type && styles.docTypeBtnTextActive,
                      ]}
                    >
                      {type === 'CC'
                        ? 'Cédula (CC)'
                        : type === 'CE'
                        ? 'Extranjería (CE)'
                        : 'Pasaporte'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 3. Número de Documento */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelWithBadgeRow}>
                <Text style={styles.fieldLabel}>NÚMERO DE IDENTIFICACIÓN</Text>
                {isDocumentLocked && (
                  <View style={styles.lockedBadge}>
                    <Ionicons name="lock-closed" size={11} color="#64748B" />
                    <Text style={styles.lockedBadgeText}>BLOQUEADO POR SEGURIDAD</Text>
                  </View>
                )}
              </View>

              <TextInput
                style={[styles.textInput, isDocumentLocked && styles.textInputLocked]}
                placeholder="Ej. 1018273645"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                value={documentNumber}
                onChangeText={(val) => setDocumentNumber(cleanDocNumber(val))}
                editable={!isDocumentLocked}
              />
              {isDocumentLocked ? (
                <Text style={styles.helperTextLocked}>
                  Tu número de documento ya está certificado. Para modificarlo contacta a soporte oficial.
                </Text>
              ) : (
                <Text style={styles.helperText}>
                  Ingresa tu cédula sin puntos ni comas. Una cédula no puede registrar múltiples cuentas.
                </Text>
              )}
            </View>

            {/* 4. Teléfono Celular (Colombia) */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>TELÉFONO DE CONTACTO DE EMERGENCIA</Text>
              <View style={styles.phoneInputRow}>
                <View style={styles.countryCodeBadge}>
                  <Text style={styles.countryFlag}>🇨🇴</Text>
                  <Text style={styles.countryCodeText}>+57</Text>
                </View>
                <TextInput
                  style={[styles.textInput, styles.phoneInput]}
                  placeholder="310 123 4567"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                  value={phoneNumber}
                  onChangeText={(val) => setPhoneNumber(cleanPhone(val))}
                  maxLength={10}
                />
              </View>
              <Text style={styles.helperText}>
                Se utilizará exclusivamente para contactarte en caso de un avistamiento confirmado de tu pertenencia.
              </Text>
            </View>

            {/* 5. Aceptación Ley 1581 (Habeas Data) */}
            <View style={styles.habeasDataBox}>
              <View style={styles.habeasDataHeader}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.habeasDataTitle}>Tratamiento de Datos Personales (Ley 1581)</Text>
                  <Text style={styles.habeasDataText}>
                    Autorizo a NOTAPPLONE a tratar mis datos sensibles de identificación y contacto
                    con fines exclusivos de custodia ciudadana y recuperación de bienes extraviados.{' '}
                    <Text
                      style={{ color: '#FF6500', fontWeight: '800', textDecorationLine: 'underline' }}
                      onPress={() => Linking.openURL(LEGAL_URLS.privacyPolicy)}>
                      Leer Política de Privacidad ➔
                    </Text>
                  </Text>
                </View>
                <Switch
                  value={habeasDataAccepted}
                  onValueChange={setHabeasDataAccepted}
                  trackColor={{ false: '#CBD5E1', true: '#FF6500' }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>
          </View>

          {/* BOTÓN PRINCIPAL */}
          <TouchableOpacity
            style={[styles.btnSubmit, isSubmitting && styles.btnSubmitDisabled]}
            onPress={handleSaveProfile}
            disabled={isSubmitting || isDeletingAccount}
            activeOpacity={0.85}
          >
            <Ionicons name="shield-checkmark" size={20} color="#FFFFFF" />
            <Text style={styles.btnSubmitText}>
              {returnTo === 'registrar-objeto'
                ? 'Certificar y Continuar al Registro ➔'
                : 'Guardar Perfil Oficial'}
            </Text>
          </TouchableOpacity>

          {/* ZONA DE ELIMINACIÓN PERMANENTE DE CUENTA (Apple 5.1.1(v) & Google Play) */}
          <View style={styles.dangerZoneCard}>
            <Text style={styles.dangerZoneTitle}>Privacidad y Control de Cuenta</Text>
            <Text style={styles.dangerZoneSub}>
              Puedes solicitar la eliminación definitiva de tu cuenta, tu bóveda de bienes y todos los datos asociados en cualquier momento.
            </Text>
            <TouchableOpacity
              style={styles.btnDeleteAccount}
              onPress={handleDeleteAccount}
              disabled={isDeletingAccount}
              activeOpacity={0.85}
            >
              <Ionicons name="trash-outline" size={16} color="#DC2626" />
              <Text style={styles.btnDeleteAccountText}>
                {isDeletingAccount ? 'Eliminando cuenta...' : 'Eliminar mi cuenta y datos'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTitular: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
  },
  badgeTitularText: {
    color: '#FF6500',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  mainTitle: {
    color: '#0B192C',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  mainSubtitle: {
    color: '#64748B',
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 18,
  },
  infoBentoCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
    marginBottom: 18,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  infoIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBentoTitle: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  infoBentoText: {
    color: '#64748B',
    fontSize: 11.5,
    lineHeight: 16,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    marginBottom: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 3,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  labelWithBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
  },
  lockedBadgeText: {
    color: '#64748B',
    fontSize: 9.5,
    fontWeight: '800',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 50,
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '600',
  },
  textInputLocked: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
    color: '#64748B',
  },
  helperText: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 6,
  },
  helperTextLocked: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 6,
    fontStyle: 'italic',
  },
  docTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  docTypeBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTypeBtnActive: {
    backgroundColor: '#0B192C',
    borderColor: '#0B192C',
  },
  docTypeBtnDisabled: {
    opacity: 0.6,
  },
  docTypeBtnText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  docTypeBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  phoneInputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  countryCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 50,
    gap: 6,
  },
  countryFlag: {
    fontSize: 16,
  },
  countryCodeText: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '800',
  },
  phoneInput: {
    flex: 1,
  },
  habeasDataBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginTop: 6,
  },
  habeasDataHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  habeasDataTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  habeasDataText: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
  },
  btnSubmit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 10,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  btnSubmitDisabled: {
    opacity: 0.5,
  },
  btnSubmitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  dangerZoneCard: {
    marginTop: 22,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 18,
    gap: 8,
  },
  dangerZoneTitle: {
    color: '#991B1B',
    fontSize: 13.5,
    fontWeight: '800',
  },
  dangerZoneSub: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 17,
  },
  btnDeleteAccount: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  btnDeleteAccountText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800',
  },
});
