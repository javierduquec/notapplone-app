import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Switch,
  Platform,
} from 'react-native';
import Constants, { AppOwnership } from 'expo-constants';

interface DiagnosticResult {
  testedAt: string;
  geocodingStatus: number | null;
  geocodingBody: any | null;
  geocodingError?: string;
  staticMapsStatus: number | null;
  staticMapsOk: boolean;
  staticMapsError?: string;
}

interface GoogleMapsDiagnosticModalProps {
  visible: boolean;
  onClose: () => void;
  apiKey: string;
  tileFallbackActive: boolean;
  onToggleTileFallback: (active: boolean) => void;
}

export function GoogleMapsDiagnosticModal({
  visible,
  onClose,
  apiKey,
  tileFallbackActive,
  onToggleTileFallback,
}: GoogleMapsDiagnosticModalProps) {
  const [isRunningTest, setIsRunningTest] = useState(false);
  const [result, setResult] = useState<DiagnosticResult | null>(null);

  const executeDiagnosticTest = async () => {
    setIsRunningTest(true);
    const diag: DiagnosticResult = {
      testedAt: new Date().toLocaleTimeString(),
      geocodingStatus: null,
      geocodingBody: null,
      staticMapsStatus: null,
      staticMapsOk: false,
    };

    try {
      const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=19.4326,-99.1332&key=${apiKey}`;
      const geoRes = await fetch(geoUrl);
      diag.geocodingStatus = geoRes.status;
      const geoJson = await geoRes.json();
      diag.geocodingBody = geoJson;
    } catch (err: any) {
      diag.geocodingError = err?.message || 'Error de red al consultar Geocoding';
    }

    try {
      const staticUrl = `https://maps.googleapis.com/maps/api/staticmap?center=19.4326,-99.1332&zoom=14&size=200x200&key=${apiKey}`;
      const staticRes = await fetch(staticUrl);
      diag.staticMapsStatus = staticRes.status;
      diag.staticMapsOk = staticRes.status === 200;
    } catch (err: any) {
      diag.staticMapsError = err?.message || 'Error de red al consultar Static Maps';
    }

    setResult(diag);
    setIsRunningTest(false);
  };

  useEffect(() => {
    if (!visible) return;

    let isCancelled = false;
    const timer = setTimeout(async () => {
      if (isCancelled) return;
      setIsRunningTest(true);
      const diag: DiagnosticResult = {
        testedAt: new Date().toLocaleTimeString(),
        geocodingStatus: null,
        geocodingBody: null,
        staticMapsStatus: null,
        staticMapsOk: false,
      };

      try {
        const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=19.4326,-99.1332&key=${apiKey}`;
        const geoRes = await fetch(geoUrl);
        diag.geocodingStatus = geoRes.status;
        const geoJson = await geoRes.json();
        diag.geocodingBody = geoJson;
      } catch (err: any) {
        diag.geocodingError = err?.message || 'Error de red al consultar Geocoding';
      }

      try {
        const staticUrl = `https://maps.googleapis.com/maps/api/staticmap?center=19.4326,-99.1332&zoom=14&size=200x200&key=${apiKey}`;
        const staticRes = await fetch(staticUrl);
        diag.staticMapsStatus = staticRes.status;
        diag.staticMapsOk = staticRes.status === 200;
      } catch (err: any) {
        diag.staticMapsError = err?.message || 'Error de red al consultar Static Maps';
      }

      if (!isCancelled) {
        setResult(diag);
        setIsRunningTest(false);
      }
    }, 0);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [visible, apiKey]);

  const isExpoGo = Constants.appOwnership === AppOwnership.Expo;
  const configuredPackage = Constants.expoConfig?.android?.package || 'no configurado';

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Encabezado */}
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>🛠️ Diagnóstico Google Maps</Text>
              <Text style={styles.headerSubtitle}>
                Verificación de API Key y baldosas en tiempo real
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.scrollContent}>
            {/* Clave en uso */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>API KEY CONFIGURADA</Text>
              <View style={styles.codeBox}>
                <Text style={styles.codeText}>
                  {apiKey.substring(0, 10)}...{apiKey.substring(apiKey.length - 8)}
                </Text>
                <Text style={styles.codeSubtext}>Longitud: {apiKey.length} caracteres</Text>
              </View>
            </View>

            {/* Entorno de Ejecución */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>ENTORNO NATIVO DETECTADO</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>Plataforma:</Text>
                <Text style={styles.infoVal}>{Platform.OS.toUpperCase()}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>Modo de ejecución:</Text>
                <Text style={[styles.infoVal, isExpoGo ? styles.badgeWarning : styles.badgeSuccess]}>
                  {isExpoGo ? 'Expo Go (host.exp.exponent)' : 'Standalone / Dev Build'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>Paquete app.json:</Text>
                <Text style={styles.infoVal}>{configuredPackage}</Text>
              </View>
            </View>

            {/* Interruptor de Solución Inmediata */}
            <View style={styles.fallbackBox}>
              <View style={styles.fallbackHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fallbackTitle}>🗺️ Baldosas de Emergencia</Text>
                  <Text style={styles.fallbackDesc}>
                    Si Google Play Services bloquea las calles en Expo Go, activa esta capa para
                    renderizar las calles de la ciudad al instante mientras configuras la consola.
                  </Text>
                </View>
                <Switch
                  value={tileFallbackActive}
                  onValueChange={onToggleTileFallback}
                  trackColor={{ false: '#334155', true: '#0284c7' }}
                  thumbColor={tileFallbackActive ? '#38bdf8' : '#94a3b8'}
                />
              </View>
              <Text style={styles.fallbackStatus}>
                Estado: {tileFallbackActive ? '🟢 ACTIVO (CartoDB / OSM)' : '⚪ Inactivo (Google nativo)'}
              </Text>
            </View>

            {/* Resultados de la prueba HTTP */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel}>PRUEBA EN VIVO CON GOOGLE</Text>
                <TouchableOpacity
                  onPress={executeDiagnosticTest}
                  disabled={isRunningTest}
                  style={styles.retryBtn}>
                  {isRunningTest ? (
                    <ActivityIndicator size="small" color="#38bdf8" />
                  ) : (
                    <Text style={styles.retryBtnText}>🔄 Reintentar</Text>
                  )}
                </TouchableOpacity>
              </View>

              {result && (
                <View style={styles.resultsContainer}>
                  {/* Static Maps / Tiles */}
                  <View style={styles.resultItem}>
                    <Text style={styles.resultItemTitle}>1. Servicio de Baldosas (Static Maps):</Text>
                    <Text
                      style={[
                        styles.statusTag,
                        result.staticMapsOk ? styles.statusOk : styles.statusError,
                      ]}>
                      HTTP {result.staticMapsStatus || 'ERROR'} -{' '}
                      {result.staticMapsOk ? 'AUTORIZADO (200 OK)' : 'DENEGADO'}
                    </Text>
                    {result.staticMapsError && (
                      <Text style={styles.errorDetail}>{result.staticMapsError}</Text>
                    )}
                  </View>

                  {/* Geocoding API */}
                  <View style={styles.resultItem}>
                    <Text style={styles.resultItemTitle}>2. Servicio de Geocodificación (Geocoding):</Text>
                    <Text
                      style={[
                        styles.statusTag,
                        result.geocodingBody?.status === 'OK'
                          ? styles.statusOk
                          : styles.statusError,
                      ]}>
                      Status: {result.geocodingBody?.status || 'ERROR DE RED'}
                    </Text>
                    {result.geocodingBody?.error_message && (
                      <Text style={styles.errorDetail}>
                        Google: {result.geocodingBody.error_message}
                      </Text>
                    )}
                  </View>

                  {/* Explicación Técnica */}
                  <View style={styles.explanationBox}>
                    <Text style={styles.explanationTitle}>📋 ¿Por qué solo se ve el logotipo?</Text>
                    <Text style={styles.explanationText}>
                      Si las pruebas HTTP dan 200 OK pero en el mapa solo se ve el logotipo de
                      Google, significa que la API Key es válida pero{' '}
                      <Text style={{ fontWeight: '700', color: '#f59e0b' }}>
                        Google Play Services en Android
                      </Text>{' '}
                      está rechazando la app por una de estas razones:
                    </Text>
                    <Text style={styles.explanationBullet}>
                      • <Text style={{ fontWeight: '700' }}>Maps SDK for Android:</Text> Debe estar
                      habilitada en Google Cloud Console (APIs y servicios &gt; Biblioteca).
                    </Text>
                    <Text style={styles.explanationBullet}>
                      • <Text style={{ fontWeight: '700' }}>Restricción en Expo Go:</Text> En Google
                      Cloud Console, &quot;Restricciones de aplicación&quot; debe ser{' '}
                      <Text style={{ fontWeight: '700', color: '#38bdf8' }}>&quot;Ninguna&quot;</Text>.
                      Si está restringida a tu paquete, fallará en Expo Go porque Expo Go corre bajo{' '}
                      <Text style={{ fontWeight: '700' }}>host.exp.exponent</Text>.
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          {/* Botón Cerrar */}
          <View style={styles.footer}>
            <TouchableOpacity onPress={onClose} style={styles.footerBtn}>
              <Text style={styles.footerBtnText}>Cerrar Panel</Text>
            </TouchableOpacity>
          </View>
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
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    maxHeight: '90%',
    paddingBottom: 24,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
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
    fontSize: 16,
    fontWeight: 'bold',
  },
  body: {
    paddingHorizontal: 20,
  },
  scrollContent: {
    paddingVertical: 16,
    gap: 16,
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  retryBtn: {
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 101, 0, 0.3)',
  },
  retryBtnText: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
  codeBox: {
    marginTop: 6,
  },
  codeText: {
    color: '#0B192C',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    fontWeight: '700',
  },
  codeSubtext: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  infoKey: {
    color: '#64748B',
    fontSize: 12,
  },
  infoVal: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
  },
  badgeWarning: {
    color: '#D97706',
  },
  badgeSuccess: {
    color: '#16A34A',
  },
  fallbackBox: {
    backgroundColor: '#FFF0E6',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 101, 0, 0.25)',
  },
  fallbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fallbackTitle: {
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '800',
  },
  fallbackDesc: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 4,
    lineHeight: 16,
    paddingRight: 10,
  },
  fallbackStatus: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 8,
  },
  resultsContainer: {
    gap: 12,
  },
  resultItem: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resultItemTitle: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  statusTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  statusOk: {
    color: '#16A34A',
  },
  statusError: {
    color: '#DC2626',
  },
  errorDetail: {
    color: '#DC2626',
    fontSize: 11,
    marginTop: 4,
  },
  explanationBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 4,
  },
  explanationTitle: {
    color: '#D97706',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
  },
  explanationText: {
    color: '#475569',
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 8,
  },
  explanationBullet: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  footerBtn: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  footerBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
