import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { COMMUNITY_USERS, UserProfile } from '@/services/auth-store';
import { InteractivePressable, PulseBeacon } from '@/components/ui/InteractivePressable';

interface RoleGatewayModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectRole: (role: 'citizen' | 'admin', userId?: string) => void;
}

export function RoleGatewayModal({
  visible,
  onClose,
  onSelectRole,
}: RoleGatewayModalProps) {
  const [showUserPicker, setShowUserPicker] = useState(false);

  const citizenUsers = COMMUNITY_USERS.filter((u) => u.role === 'citizen');

  if (!visible || citizenUsers.length === 0) return null;

  const handleSelectCitizen = (user: UserProfile) => {
    onSelectRole('citizen', user.id);
    onClose();
  };

  const handleSelectAdmin = () => {
    onSelectRole('admin', 'admin-001');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.dragPill} />
            <View style={styles.headerTitleRow}>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <PulseBeacon color="#38bdf8" size={6} glowSize={12} />
                  <Text style={styles.headerTag}>ENTORNO DE PRUEBAS • MULTI-ROL</Text>
                </View>
                <Text style={styles.headerTitle}>Selecciona tu Modo de Acceso</Text>
              </View>
              <InteractivePressable onPress={onClose} style={styles.closeBtn} activeScale={0.88}>
                <Text style={styles.closeBtnText}>✕</Text>
              </InteractivePressable>
            </View>
            <Text style={styles.headerDesc}>
              Elige si deseas operar como Ciudadano Propietario con tu Bóveda personal o como Administrador con control de moderación y cancelación de alertas.
            </Text>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {/* OPCIÓN 1: USUARIO NORMAL (CIUDADANO) */}
            <View style={styles.roleCardCitizen}>
              <View style={styles.roleCardHeader}>
                <View style={styles.roleIconCircleCitizen}>
                  <Text style={styles.roleIconText}>👤</Text>
                </View>
                <View style={styles.roleInfoCol}>
                  <View style={styles.roleBadgeRow}>
                    <Text style={styles.roleBadgeCitizen}>MODO CIUDADANO</Text>
                    <Text style={styles.roleBadgeSub}>Propietario</Text>
                  </View>
                  <Text style={styles.roleTitleCitizen}>Usuario Normal / Vecino</Text>
                </View>
              </View>

              <Text style={styles.roleDescription}>
                • Consulta su Bóveda de bienes protegidos.{'\n'}
                • <Text style={styles.boldWhite}>Emite alertas de emergencia en 1 toque</Text> con foto y señas ya guardadas.{'\n'}
                • Visualiza el radar de 1.0 km y valida avistamientos que le envíen sus vecinos.
              </Text>

              <InteractivePressable
                style={styles.actionBtnCitizen}
                onPress={() => handleSelectCitizen(citizenUsers[0])}
                activeScale={0.96}
                activeTranslateY={2}
                feedbackMode="spring">
                <Text style={styles.actionBtnCitizenText}>
                  👤 Ingresar como {citizenUsers[0].name} ➔
                </Text>
              </InteractivePressable>

              {/* Selector de otros perfiles de ciudadanos de prueba */}
              <InteractivePressable
                style={styles.switchCitizenBtn}
                onPress={() => setShowUserPicker(!showUserPicker)}
                activeScale={0.97}>
                <Text style={styles.switchCitizenBtnText}>
                  {showUserPicker ? '▲ Ocultar otros perfiles' : '▼ Ver otros perfiles ciudadanos de prueba'}
                </Text>
              </InteractivePressable>

              {showUserPicker && (
                <View style={styles.userPickerContainer}>
                  {citizenUsers.map((u) => (
                    <InteractivePressable
                      key={u.id}
                      style={styles.userPickerRow}
                      onPress={() => handleSelectCitizen(u)}
                      activeScale={0.97}
                      activeTranslateY={1}>
                      <Text style={styles.userPickerAvatar}>{u.avatar}</Text>
                      <View style={styles.userPickerInfo}>
                        <Text style={styles.userPickerName}>{u.name}</Text>
                        <Text style={styles.userPickerBadge}>{u.badge}</Text>
                      </View>
                      <Text style={styles.userPickerSelect}>Elegir ➔</Text>
                    </InteractivePressable>
                  ))}
                </View>
              )}
            </View>

            {/* OPCIÓN 2: USUARIO ADMINISTRADOR */}
            <View style={styles.roleCardAdmin}>
              <View style={styles.roleCardHeader}>
                <View style={styles.roleIconCircleAdmin}>
                  <Text style={styles.roleIconText}>🛡️</Text>
                </View>
                <View style={styles.roleInfoCol}>
                  <View style={styles.roleBadgeRow}>
                    <Text style={styles.roleBadgeAdmin}>MODO ADMINISTRADOR</Text>
                    <Text style={styles.roleBadgeSubGold}>Central / Moderación</Text>
                  </View>
                  <Text style={styles.roleTitleAdmin}>Central de Monitoreo & Control</Text>
                </View>
              </View>

              <Text style={styles.roleDescription}>
                • <Text style={styles.boldGold}>Valida y certifica pertenencias:</Text> aprueba o rechaza documentos oficiales.{'\n'}
                • <Text style={styles.boldGold}>Directorio de Usuarios:</Text> entra a cada perfil registrado y supervisa sus datos.{'\n'}
                • <Text style={styles.boldGold}>Gestión de Alertas:</Text> cancela o resuelve alertas activas en el radar y genera alertas oficiales.
              </Text>

              <InteractivePressable
                style={styles.actionBtnAdmin}
                onPress={handleSelectAdmin}
                activeScale={0.96}
                activeTranslateY={2}
                feedbackMode="spring">
                <Text style={styles.actionBtnAdminText}>
                  🛡️ Ingresar como Administrador Central ➔
                </Text>
              </InteractivePressable>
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
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  dragPill: {
    width: 44,
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 12,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerTag: {
    color: '#0B192C',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 4,
  },
  headerTitle: {
    color: '#0B192C',
    fontSize: 20,
    fontWeight: '800',
  },
  headerDesc: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#64748B',
    fontSize: 15,
    fontWeight: '800',
  },
  scrollBody: {
    padding: 20,
    gap: 16,
  },
  roleCardCitizen: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  roleCardAdmin: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FED7AA',
    padding: 18,
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  roleCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  roleIconCircleCitizen: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconCircleAdmin: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconText: {
    fontSize: 24,
  },
  roleInfoCol: {
    flex: 1,
  },
  roleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  roleBadgeCitizen: {
    color: '#0B192C',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  roleBadgeAdmin: {
    color: '#C2410C',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  roleBadgeSub: {
    color: '#64748B',
    fontSize: 9,
    fontWeight: '600',
  },
  roleBadgeSubGold: {
    color: '#9A3412',
    fontSize: 9,
    fontWeight: '700',
  },
  roleTitleCitizen: {
    color: '#0B192C',
    fontSize: 16,
    fontWeight: '800',
  },
  roleTitleAdmin: {
    color: '#9A3412',
    fontSize: 16,
    fontWeight: '800',
  },
  roleDescription: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 14,
  },
  boldWhite: {
    color: '#0B192C',
    fontWeight: '700',
  },
  boldGold: {
    color: '#C2410C',
    fontWeight: '700',
  },
  actionBtnCitizen: {
    backgroundColor: '#0B192C',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnCitizenText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  actionBtnAdmin: {
    backgroundColor: '#EA580C',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnAdminText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  switchCitizenBtn: {
    marginTop: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  switchCitizenBtnText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  userPickerContainer: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  userPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 10,
  },
  userPickerAvatar: {
    fontSize: 20,
  },
  userPickerInfo: {
    flex: 1,
  },
  userPickerName: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '700',
  },
  userPickerBadge: {
    color: '#64748B',
    fontSize: 10,
  },
  userPickerSelect: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
});
