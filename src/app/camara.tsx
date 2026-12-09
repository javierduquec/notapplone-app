import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';

import { SightingSubmission } from '@/types/radar';
import { RadarStore } from '@/services/radar-store';
import { AuthStore } from '@/services/auth-store';
import { uploadAssetPhotoToCloud } from '@/lib/storage';

export default function SightingCameraScreen() {
  const router = useRouter();
  const { alertId } = useLocalSearchParams<{ alertId?: string }>();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);

  // Estados de cámara (Sólo captura en vivo - Anti-spoofing)
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  // Georreferenciación en tiempo real para el avistamiento
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  // Foto capturada exclusivamente desde la lente en vivo
  const [capturedPhoto, setCapturedPhoto] = useState<SightingSubmission | null>(null);

  // Obtener coordenadas de captura en vivo
  useEffect(() => {
    async function fetchSightingCoordinates() {
      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setCoords({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
      } catch (err) {
        console.warn('No se pudo obtener GPS en cámara:', err);
      }
    }

    fetchSightingCoordinates();
  }, []);

  // Alternar entre cámara trasera y delantera
  const toggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  // Alternar linterna / flash
  const toggleTorch = () => {
    setTorchEnabled((prev) => !prev);
  };

  // DISPARADOR DE CÁMARA EN VIVO
  // REGLA CRÍTICA: La foto se toma directamente del sensor físico. Sin galería permitida.
  const handleCapturePhoto = async () => {
    if (!cameraRef.current || isCapturing) return;

    try {
      setIsCapturing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.5,
        base64: true,
        skipProcessing: false,
      });

      if (!photo?.uri) {
        throw new Error('No se recibió la imagen de la lente.');
      }

      // Obtener coordenadas exactas del instante de captura
      let captureCoords = coords;
      try {
        const freshLoc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        captureCoords = {
          latitude: freshLoc.coords.latitude,
          longitude: freshLoc.coords.longitude,
        };
      } catch {
        // Usar coordenadas previas si no están disponibles
      }

      const verifiedSighting: SightingSubmission = {
        photoUri: photo.uri,
        photoBase64: photo.base64,
        latitude: captureCoords?.latitude ?? 0,
        longitude: captureCoords?.longitude ?? 0,
        capturedAt: new Date().toLocaleTimeString(),
        isVerifiedLiveCamera: true, // Certificado anti-spoofing
      };

      setCapturedPhoto(verifiedSighting);
    } catch (error) {
      console.error('Error al capturar avistamiento:', error);
      Alert.alert(
        'Error de Captura',
        'No se pudo tomar la fotografía en vivo. Intenta nuevamente.'
      );
    } finally {
      setIsCapturing(false);
    }
  };

  // Descartar captura actual y volver a la lente en vivo
  const handleRetake = () => {
    setCapturedPhoto(null);
  };

  // Confirmar y reportar el avistamiento a la red hiperlocal
  const handleConfirmSighting = async () => {
    if (!capturedPhoto) return;

    const currentUser = AuthStore.getCurrentUser();
    const reporterName = `${currentUser.name} (${currentUser.badge || 'Vecino Solidario'})`;
    const targetAlertId = alertId || 'alert-vehicle-1';
    const targetAlert = RadarStore.getAlertById(targetAlertId);
    const ownerDisplayName = targetAlert?.reportedBy || 'el propietario';

    // ☁️ Subir foto de avistamiento a Supabase Storage para que el dueño la vea en su celular
    const cloudPhotoUri = await uploadAssetPhotoToCloud(
      capturedPhoto.photoUri,
      'assets',
      currentUser.id || 'sighting'
    );

    // Registra el avistamiento y lo sincroniza vía Supabase Realtime al celular del dueño
    RadarStore.addSighting(targetAlertId, {
      photoUri: cloudPhotoUri,
      photoBase64: capturedPhoto.photoBase64,
      latitude: capturedPhoto.latitude,
      longitude: capturedPhoto.longitude,
      reportedBy: reporterName,
      address: `Avistado por ${currentUser.name} (GPS: ${capturedPhoto.latitude.toFixed(4)}, ${capturedPhoto.longitude.toFixed(4)})`,
    });

    Alert.alert(
      '✅ Avistamiento Transmitido al Propietario',
      `Tu fotografía tomada en vivo y coordenadas GPS han sido enviadas directamente a ${ownerDisplayName}.\n\n🔒 Notificación Privada: Solo el dueño (${ownerDisplayName}) puede validar la fotografía en su pantalla para trasladar el radar a este nuevo punto.`,
      [
        {
          text: 'Volver a NOTAPPLONE',
          onPress: () => router.back(),
        },
      ]
    );
  };

  // ESTADO: Permisos en carga
  if (!permission) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={styles.loadingText}>Iniciando sensor óptico...</Text>
      </View>
    );
  }

  // ESTADO: Permisos no otorgados
  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <View style={styles.permissionCard}>
          <Text style={styles.permissionEmoji}>📷</Text>
          <Text style={styles.permissionTitle}>CÁMARA REQUERIDA</Text>
          <Text style={styles.permissionSubtitle}>
            Para garantizar la autenticidad de los avistamientos y evitar fraudes o imágenes manipuladas (anti-spoofing), todos los reportes deben capturarse en tiempo real.
          </Text>
          <Text style={styles.permissionWarning}>
            🔒 La carga de fotos desde la galería del dispositivo está deshabilitada por seguridad de la red.
          </Text>

          <TouchableOpacity
            style={styles.permissionButton}
            onPress={requestPermission}
            activeOpacity={0.8}>
            <Text style={styles.permissionButtonText}>Habilitar Cámara en Vivo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.permissionCancelButton}
            onPress={() => router.back()}
            activeOpacity={0.7}>
            <Text style={styles.permissionCancelText}>Cancelar y Volver</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // VISTA: REVISIÓN DE CAPTURA PREVIA (CONFIRMACIÓN ANTI-SPOOFING)
  if (capturedPhoto) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: capturedPhoto.photoUri }} style={StyleSheet.absoluteFill} />

        <SafeAreaView style={styles.previewOverlay}>
          {/* Sello de Autenticidad Anti-Spoofing */}
          <View style={styles.securityBanner}>
            <Text style={styles.securityIcon}>🛡️</Text>
            <View>
              <Text style={styles.securityTitle}>CAPTURA EN TIEMPO REAL VERIFICADA</Text>
              <Text style={styles.securitySubtitle}>
                Sensor Físico • {capturedPhoto.capturedAt} • GPS: {capturedPhoto.latitude.toFixed(4)}, {capturedPhoto.longitude.toFixed(4)}
              </Text>
            </View>
          </View>

          <View style={styles.spacer} />

          {/* Barra de Acciones de la Foto */}
          <View style={[styles.previewActions, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <TouchableOpacity
              style={styles.retakeButton}
              onPress={handleRetake}
              activeOpacity={0.8}>
              <Text style={styles.retakeButtonText}>🔄 Repetir Foto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.confirmButton}
              onPress={handleConfirmSighting}
              activeOpacity={0.8}>
              <Text style={styles.confirmButtonText}>🚀 Reportar Avistamiento</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // VISTA PRINCIPAL: LENTE EN TIEMPO REAL CON HUD TÁCTICO
  return (
    <View style={styles.container}>
      {/* VISTA DE LENTE EN TIEMPO REAL (EXPO-CAMERA) */}
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        enableTorch={torchEnabled}
      />

      {/* RETÍCULA TÁCTICA SUPERPUESTA */}
      <View style={styles.viewfinderGrid} pointerEvents="none">
        <View style={styles.cornerTopLeft} />
        <View style={styles.cornerTopRight} />
        <View style={styles.cornerBottomLeft} />
        <View style={styles.cornerBottomRight} />

        <View style={styles.centerReticle}>
          <View style={styles.reticleDot} />
        </View>
      </View>

      {/* HUD SUPERPUESTO */}
      <SafeAreaView style={styles.hudOverlay} pointerEvents="box-none">
        {/* Barra Superior con Controles Tácticos */}
        <View style={styles.topControlBar}>
          <TouchableOpacity
            style={styles.iconCircleButton}
            onPress={() => router.back()}
            activeOpacity={0.8}
            accessibilityLabel="Cerrar cámara">
            <Text style={styles.iconText}>✕</Text>
          </TouchableOpacity>

          <View style={styles.antiSpoofBadge}>
            <Text style={styles.antiSpoofBadgeText}>🔴 LENTE EN VIVO • ANTI-SPOOF</Text>
          </View>

          <TouchableOpacity
            style={[styles.iconCircleButton, torchEnabled && styles.iconCircleActive]}
            onPress={toggleTorch}
            activeOpacity={0.8}
            accessibilityLabel="Alternar linterna">
            <Text style={styles.iconText}>{torchEnabled ? '🔦' : '⚡'}</Text>
          </TouchableOpacity>
        </View>

        {/* Coordenadas en tiempo real */}
        <View style={styles.coordinatesPill}>
          <Text style={styles.coordinatesText}>
            GPS: {coords ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}` : 'Sincronizando satélites...'}
          </Text>
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        {/* Mensaje de Enfoque Táctico */}
        <View style={styles.guidanceBox}>
          <Text style={styles.guidanceText}>
            Enfoca la mascota o vehículo sospechoso dentro de la retícula
          </Text>
        </View>

        {/* BARRA INFERIOR DE DISPARO */}
        <View style={[styles.bottomControlBar, { paddingBottom: Math.max(insets.bottom, 24) }]}>
          {/* Espaciador simétrico */}
          <View style={styles.bottomSideButtonPlaceholder} />

          {/* OBTURADOR PRINCIPAL (DISPARO EN VIVO) */}
          <TouchableOpacity
            style={[styles.shutterRing, isCapturing && styles.shutterRingCapturing]}
            onPress={handleCapturePhoto}
            disabled={isCapturing}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Capturar avistamiento en vivo">
            <View style={styles.shutterInner}>
              {isCapturing ? (
                <ActivityIndicator color="#0f172a" />
              ) : (
                <View style={styles.shutterCore} />
              )}
            </View>
          </TouchableOpacity>

          {/* CAMBIO DE CÁMARA FRONTAL / TRASERA */}
          <TouchableOpacity
            style={styles.iconCircleButton}
            onPress={toggleFacing}
            activeOpacity={0.8}
            accessibilityLabel="Voltear cámara">
            <Text style={styles.iconText}>🔄</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0b0f19',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '600',
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  permissionCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  permissionEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  permissionTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  permissionSubtitle: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  permissionWarning: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: 'rgba(255, 101, 0, 0.3)',
    borderRadius: 16,
    color: '#FF6500',
    fontSize: 12,
    padding: 12,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 20,
    fontWeight: '700',
  },
  permissionButton: {
    backgroundColor: '#0B192C',
    width: '100%',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginBottom: 12,
  },
  permissionButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  permissionCancelButton: {
    paddingVertical: 10,
  },
  permissionCancelText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
  hudOverlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  iconCircleButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleActive: {
    backgroundColor: '#eab308',
    borderColor: '#fef08a',
  },
  iconText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  antiSpoofBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: '#ef4444',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  antiSpoofBadgeText: {
    color: '#f87171',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  coordinatesPill: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderWidth: 1,
    borderColor: '#38bdf8',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    marginTop: 8,
  },
  coordinatesText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  spacer: {
    flex: 1,
  },
  guidanceBox: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    marginBottom: 20,
  },
  guidanceText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600',
  },
  viewfinderGrid: {
    position: 'absolute',
    top: '25%',
    left: '12%',
    right: '12%',
    height: 320,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerTopLeft: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 32,
    height: 32,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderColor: '#38bdf8',
  },
  cornerTopRight: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 32,
    height: 32,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderColor: '#38bdf8',
  },
  cornerBottomLeft: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 32,
    height: 32,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderColor: '#38bdf8',
  },
  cornerBottomRight: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderColor: '#38bdf8',
  },
  centerReticle: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.5)',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#38bdf8',
  },
  bottomControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 24,
  },
  bottomSideButtonPlaceholder: {
    width: 46,
    height: 46,
  },
  shutterRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 4,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  shutterRingCapturing: {
    borderColor: '#38bdf8',
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 36,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2563eb',
  },
  previewOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  securityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: '#22c55e',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    gap: 12,
  },
  securityIcon: {
    fontSize: 24,
  },
  securityTitle: {
    color: '#22c55e',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  securitySubtitle: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  previewActions: {
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 20,
  },
  retakeButton: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#475569',
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  retakeButtonText: {
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '700',
  },
  confirmButton: {
    flex: 2,
    backgroundColor: '#2563eb',
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
});
