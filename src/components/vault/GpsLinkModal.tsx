import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Alert,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RegisteredAsset } from '@/types/vault';
import { VaultStore } from '@/services/vault-store';
import { RadarStore } from '@/services/radar-store';
import { InteractivePressable } from '@/components/ui/InteractivePressable';

interface GpsLinkModalProps {
  visible: boolean;
  asset: RegisteredAsset | null;
  onClose: () => void;
}

export function GpsLinkModal({ visible, asset, onClose }: GpsLinkModalProps) {
  const insets = useSafeAreaInsets();
  const [imei, setImei] = useState('');
  const [isCheckingImei, setIsCheckingImei] = useState(false);

  useEffect(() => {
    const nextImei = asset?.gpsImei || '';
    const timer = setTimeout(() => {
      setImei(nextImei);
    }, 0);
    return () => clearTimeout(timer);
  }, [asset]);

  if (!asset) return null;

  const handleSave = async () => {
    const normalizedImei = imei.trim();
    if (!normalizedImei) {
      Alert.alert(
        'ID Requerido',
        'Ingresa el número de ID / IMEI de 10 dígitos que aparece en la etiqueta trasera del SinoTrack ST-904L / ST-905.'
      );
      return;
    }

    setIsCheckingImei(true);
    try {
      const alreadyRegistered = await VaultStore.isGpsImeiRegistered(normalizedImei, asset.id);
      if (alreadyRegistered) {
        Alert.alert(
          '⚠️ Ese GPS ya está registrado',
          `El número de IMEI "${normalizedImei}" ya está vinculado a otro objeto en NOTAPPLONE.\n\nPara poder registrarlo en otra cuenta u objeto, el propietario actual debe desvincular el GPS o borrar el objeto de su Bóveda.`
        );
        return;
      }

      VaultStore.linkGpsDevice(asset.id, normalizedImei, 'SinoTrack 4G (ST-904L / ST-905)');
      Alert.alert(
        '✅ GPS Vinculado con Éxito',
        `El GPS SinoTrack (ID: ${normalizedImei}) ha sido asociado a "${asset.identifier}".\n\nRecuerda enviar los comandos SMS a la SIM Card para que comience a transmitir sus coordenadas satelitales.`
      );
      onClose();
    } finally {
      setIsCheckingImei(false);
    }
  };

  const handleUnlink = () => {
    Alert.alert(
      'Desvincular GPS',
      `¿Deseas desvincular el dispositivo GPS de "${asset.identifier}"? Seguirás contando con el GPS del celular y el auxilio comunitario.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desvincular',
          style: 'destructive',
          onPress: () => {
            VaultStore.unlinkGpsDevice(asset.id);
            onClose();
          },
        },
      ]
    );
  };

  const handleSimulateSignal = () => {
    const testImei = imei.trim() || asset.gpsImei || '9171234567';
    if (!asset.gpsImei) {
      VaultStore.linkGpsDevice(asset.id, testImei, 'SinoTrack ST-905');
    }

    // Telemetría de prueba en Bogotá (Parque 93 hacia Calle 85)
    VaultStore.updateGpsTelemetry(testImei, {
      lat: 4.6768,
      lng: -74.0482,
      speed: 38.5,
      battery: 96,
    });

    RadarStore.updateAlertGpsTelemetry(testImei, {
      lat: 4.6768,
      lng: -74.0482,
      speed: 38.5,
      battery: 96,
    });

    Alert.alert(
      '🛰️ Telemetría Satelital Simulada',
      `Se ha inyectado señal satelital de prueba para el IMEI ${testImei}:\n\n📍 Ubicación: Parque de la 93, Bogotá\n⚡ Velocidad: 38.5 km/h\n🔋 Batería GPS: 96%\n🟢 Estado: En línea`
    );
  };

  const handleCopyCommand = (_label: string, cmd: string) => {
    Alert.alert(
      'Comando SMS',
      `Envía este mensaje de texto exacto al número de la SIM del GPS:\n\n${cmd}\n\n(La clave de fábrica es 0000).`
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <BlurView intensity={70} tint="dark" style={StyleSheet.absoluteFill} />

        <View
          style={[
            styles.container,
            {
              paddingTop: Math.max(insets.top, 20),
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}>
          {/* CABECERA DEL MODAL */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleCol}>
              <View style={styles.gpsBadge}>
                <Ionicons name="hardware-chip" size={14} color="#FF6500" />
                <Text style={styles.gpsBadgeText}>HARDWARE COMPLEMENTARIO</Text>
              </View>
              <Text style={styles.headerTitle}>Vincular GPS SinoTrack 4G</Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                Compatible con ST-904L, ST-905 y derivados • Asignado a: {asset.identifier}
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Ionicons name="close" size={22} color="#0B192C" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
            {/* BANNER DE REASEGURAMIENTO (OPCIONAL Y RESPALDO) */}
            <View style={styles.resilienceBanner}>
              <View style={styles.resilienceIconBox}>
                <Ionicons name="shield-checkmark" size={22} color="#16A34A" />
              </View>
              <View style={styles.resilienceTextBox}>
                <Text style={styles.resilienceTitle}>100% Opcional y con Respaldo Ciudadano</Text>
                <Text style={styles.resilienceDesc}>
                  Si el dispositivo se queda sin batería, pierde cobertura o es removido, el sistema
                  sigue utilizando el GPS de tu celular y las alertas comunitarias con foto al 100%.
                </Text>
              </View>
            </View>

            {/* FORMULARIO DE VINCULACIÓN */}
            <View style={styles.bentoSection}>
              <Text style={styles.sectionLabel}>ID o IMEI del Dispositivo SinoTrack</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="barcode-outline" size={20} color="#64748B" />
                <TextInput
                  style={styles.textInput}
                  placeholder="Ej: 9171234567 (10 dígitos)"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={imei}
                  onChangeText={setImei}
                  maxLength={15}
                />
              </View>
              <Text style={styles.inputHelp}>
                Encuéntralo en la etiqueta con código de barras de tu SinoTrack ST-904L / ST-905 o enviando por SMS
                el comando «RCONF».
              </Text>

              {/* BOTONES DE GUARDADO / ACCIONES */}
              <View style={styles.actionButtonsCol}>
                <InteractivePressable
                  style={[styles.btnSaveGps, isCheckingImei && { opacity: 0.7 }]}
                  onPress={() => {
                    if (!isCheckingImei) handleSave();
                  }}
                  activeScale={0.97}
                  feedbackMode="spring">
                  {isCheckingImei ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="save-outline" size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.btnSaveGpsText}>
                    {isCheckingImei
                      ? 'Verificando IMEI...'
                      : asset.hasGpsDevice
                        ? 'Actualizar Vinculación'
                        : 'Guardar y Vincular GPS'}
                  </Text>
                </InteractivePressable>

                <InteractivePressable
                  style={styles.btnSimulateGps}
                  onPress={handleSimulateSignal}
                  activeScale={0.97}
                  feedbackMode="spring">
                  <Ionicons name="radio" size={17} color="#FF6500" />
                  <Text style={styles.btnSimulateGpsText}>🧪 Probar Señal Satelital de Prueba</Text>
                </InteractivePressable>

                {asset.hasGpsDevice && (
                  <TouchableOpacity style={styles.btnUnlink} onPress={handleUnlink}>
                    <Ionicons name="trash-outline" size={16} color="#DC2626" />
                    <Text style={styles.btnUnlinkText}>Desvincular este GPS</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* ASISTENTE DE COMANDOS SMS (COLOMBIA) */}
            <View style={styles.bentoSection}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="chatbubbles-outline" size={18} color="#FF6500" />
                <Text style={styles.sectionHeaderTitle}>Asistente de Comandos SMS (Colombia)</Text>
              </View>
              <Text style={styles.smsIntro}>
                Cuando te llegue el equipo e insertes la SIM (con el PIN desactivado previamente),
                envía estos SMS desde tu celular personal al número del GPS:
              </Text>

              {/* PASO 1: APN SEGÚN OPERADOR */}
              <View style={styles.smsStepCard}>
                <Text style={styles.smsStepNum}>Paso 1: Configurar APN de Operador</Text>
                <View style={styles.operatorGrid}>
                  <TouchableOpacity
                    style={styles.operatorBtn}
                    onPress={() =>
                      handleCopyCommand('Claro', '8030000 internet.comcel.com.co')
                    }>
                    <Text style={styles.operatorBtnTitle}>🔴 Claro</Text>
                    <Text style={styles.operatorBtnCmd}>8030000 internet.comcel.com.co</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.operatorBtn}
                    onPress={() =>
                      handleCopyCommand('Movistar', '8030000 internet.movistar.com.co movistar movistar')
                    }>
                    <Text style={styles.operatorBtnTitle}>🔵 Movistar</Text>
                    <Text style={styles.operatorBtnCmd}>8030000 internet.movistar.com.co movistar movistar</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.operatorBtn}
                    onPress={() =>
                      handleCopyCommand('Tigo', '8030000 web.colombiamovil.com.co')
                    }>
                    <Text style={styles.operatorBtnTitle}>🟡 Tigo</Text>
                    <Text style={styles.operatorBtnCmd}>8030000 web.colombiamovil.com.co</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.operatorBtn}
                    onPress={() => handleCopyCommand('WOM', '8030000 internet')}>
                    <Text style={styles.operatorBtnTitle}>🟣 WOM</Text>
                    <Text style={styles.operatorBtnCmd}>8030000 internet</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* PASO 2: APUNTAR AL PUENTE TCP */}
              <View style={styles.smsStepCard}>
                <Text style={styles.smsStepNum}>Paso 2: Conectar al Micro-Puente</Text>
                <Text style={styles.smsStepDesc}>
                  Reemplaza TU_IP con la IP pública de tu servidor Fly.io en el puerto 5013:
                </Text>
                <TouchableOpacity
                  style={styles.cmdPill}
                  onPress={() => handleCopyCommand('IP', '8040000 66.241.124.55 5013')}>
                  <Text style={styles.cmdPillText}>8040000 [TU_IP_PUBLICA] 5013</Text>
                  <Ionicons name="copy-outline" size={14} color="#FF6500" />
                </TouchableOpacity>
              </View>

              {/* PASO 3: AHORRO DE BATERÍA Y REPORTE */}
              <View style={styles.smsStepCard}>
                <Text style={styles.smsStepNum}>Paso 3: Frecuencia de Reporte</Text>
                <Text style={styles.smsStepDesc}>
                  Envía estos 3 comandos para que la batería de 5000 mAh dure semanas:
                </Text>
                <View style={styles.quickCmdList}>
                  <Text style={styles.quickCmdItem}>• En movimiento (20s): 8050000 20</Text>
                  <Text style={styles.quickCmdItem}>• En reposo (30m): 8090000 1800</Text>
                  <Text style={styles.quickCmdItem}>• Activar GPRS: 7100000</Text>
                  <Text style={styles.quickCmdItem}>• Diagnóstico en vivo: RCONF</Text>
                </View>
              </View>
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
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  container: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    maxHeight: '90%',
    paddingHorizontal: 20,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitleCol: {
    flex: 1,
    marginRight: 10,
  },
  gpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF0E6',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 5,
  },
  gpsBadgeText: {
    color: '#FF6500',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  headerTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
  },
  headerSub: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    marginTop: 14,
  },
  resilienceBanner: {
    flexDirection: 'row',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 20,
    padding: 14,
    gap: 12,
    marginBottom: 16,
  },
  resilienceIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resilienceTextBox: {
    flex: 1,
  },
  resilienceTitle: {
    color: '#166534',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  resilienceDesc: {
    color: '#15803D',
    fontSize: 11,
    lineHeight: 15,
  },
  bentoSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionLabel: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
  },
  textInput: {
    flex: 1,
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '700',
  },
  inputHelp: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 6,
    marginBottom: 14,
  },
  actionButtonsCol: {
    gap: 10,
  },
  btnSaveGps: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnSaveGpsText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  btnSimulateGps: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnSimulateGpsText: {
    color: '#FF6500',
    fontSize: 12.5,
    fontWeight: '800',
  },
  btnUnlink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 6,
    marginTop: 4,
  },
  btnUnlinkText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  sectionHeaderTitle: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '900',
  },
  smsIntro: {
    color: '#64748B',
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 14,
  },
  smsStepCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 10,
  },
  smsStepNum: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  smsStepDesc: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 8,
  },
  operatorGrid: {
    gap: 6,
  },
  operatorBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  operatorBtnTitle: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
  },
  operatorBtnCmd: {
    color: '#FF6500',
    fontSize: 10.5,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
  },
  cmdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  cmdPillText: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  quickCmdList: {
    gap: 4,
  },
  quickCmdItem: {
    color: '#0B192C',
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
});

