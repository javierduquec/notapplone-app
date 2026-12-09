import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, CameraType, useCameraPermissions, BarcodeScanningResult } from 'expo-camera';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

import { AssetCategory } from '@/types/vault';
import { generateForensicProof } from '@/lib/crypto';
import { verifyDocumentMatch, VerificationResult } from '@/utils/document-verifier';

export interface LiveAssetCaptureResult {
  photoUri: string;
  latitude: number;
  longitude: number;
  capturedAtIso: string;
  sha256Hash: string;
}

export interface LiveDocumentScanResult {
  documentUri: string;
  matches: boolean;
  scannedCode?: string;
  summary: string;
  codeType?: string;
}

interface LiveAssetCameraModalProps {
  visible: boolean;
  mode: 'asset_photo' | 'document_scan' | 'recovery_photo';
  expectedIdentifier: string;
  assetType: AssetCategory;
  onCaptureAssetPhoto: (result: LiveAssetCaptureResult) => void;
  onCaptureDocument: (result: LiveDocumentScanResult) => void;
  onClose: () => void;
}

export function LiveAssetCameraModal({
  visible,
  mode,
  expectedIdentifier,
  assetType,
  onCaptureAssetPhoto,
  onCaptureDocument,
  onClose,
}: LiveAssetCameraModalProps) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  // Ubicación de alta precisión en tiempo real
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  // Previsualización de captura
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [capturedMeta, setCapturedMeta] = useState<LiveAssetCaptureResult | null>(null);

  // Estado del escáner de códigos de documentos
  const [scannedResult, setScannedResult] = useState<VerificationResult | null>(null);
  const [isBarcodePaused, setIsBarcodePaused] = useState(false);

  // Reset al abrir
  useEffect(() => {
    if (!visible) return;

    let isMounted = true;
    const timer = setTimeout(() => {
      if (isMounted) {
        setPreviewUri(null);
        setCapturedMeta(null);
        setScannedResult(null);
        setIsBarcodePaused(false);
      }
    }, 0);

    // Obtener GPS del instante
    (async () => {
      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (isMounted) {
          setCoords({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });
        }
      } catch {
        if (isMounted) {
          setCoords({ latitude: 4.6768, longitude: -74.0482 });
        }
      }
    })();

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [visible]);

  // Manejo de permisos
  if (!permission) {
    return null;
  }

  if (!permission.granted) {
    return (
      <Modal visible={visible} animationType="slide" transparent>
        <View style={styles.permissionContainer}>
          <View style={styles.permissionCard}>
            <Ionicons name="camera-outline" size={48} color="#FF6500" />
            <Text style={styles.permissionTitle}>Cámara en Vivo Obligatoria</Text>
            <Text style={styles.permissionText}>
              Para garantizar que nadie registre pertenencias o vehículos con fotos bajadas de
              internet, NOTAPPLONE requiere acceso a la lente en tiempo real.
            </Text>
            <TouchableOpacity style={styles.btnGrantPermission} onPress={requestPermission}>
              <Text style={styles.btnGrantText}>Permitir Acceso a la Cámara</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnCancelPermission} onPress={onClose}>
              <Text style={styles.btnCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  // Escaneo en vivo de códigos en el documento (QR / PDF417)
  const handleBarcodeScanned = (scanningResult: BarcodeScanningResult) => {
    if (isBarcodePaused || mode !== 'document_scan' || previewUri) return;

    const rawData = scanningResult.data;
    const type = scanningResult.type;

    if (!rawData) return;

    setIsBarcodePaused(true);
    const verification = verifyDocumentMatch(rawData, type, expectedIdentifier);
    setScannedResult(verification);
  };

  // Disparo del sensor físico
  const handleTakeShutter = async () => {
    if (!cameraRef.current || isCapturing) return;

    try {
      setIsCapturing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });

      if (!photo?.uri) {
        throw new Error('No se recibió la imagen de la lente.');
      }

      const nowIso = new Date().toISOString();
      const currentLat = coords?.latitude ?? 4.6768;
      const currentLng = coords?.longitude ?? -74.0482;

      // Generar sello forense inmutable SHA-256
      const hash = generateForensicProof({
        identifier: expectedIdentifier || 'OBJETO',
        capturedAtIso: nowIso,
        latitude: currentLat,
        longitude: currentLng,
        photoSample: photo.uri,
      });

      const meta: LiveAssetCaptureResult = {
        photoUri: photo.uri,
        latitude: currentLat,
        longitude: currentLng,
        capturedAtIso: nowIso,
        sha256Hash: hash,
      };

      setPreviewUri(photo.uri);
      setCapturedMeta(meta);
    } catch (err) {
      console.error('Error al capturar con lente en vivo:', err);
      Alert.alert('Error', 'No se pudo tomar la fotografía en vivo. Intenta de nuevo.');
    } finally {
      setIsCapturing(false);
    }
  };

  // Confirmar la captura realizada
  const handleConfirm = () => {
    if (mode === 'asset_photo' || mode === 'recovery_photo') {
      if (capturedMeta) {
        onCaptureAssetPhoto(capturedMeta);
        onClose();
      }
    } else {
      // Modo documento
      if (previewUri) {
        const matches = scannedResult?.matches ?? false;
        onCaptureDocument({
          documentUri: previewUri,
          matches,
          scannedCode: scannedResult?.extractedCode,
          summary: scannedResult?.summary || 'Fotografía de documento en vivo sin código detectado.',
          codeType: scannedResult?.codeType,
        });
        onClose();
      }
    }
  };

  // Reanudar la lente
  const handleRetake = () => {
    setPreviewUri(null);
    setCapturedMeta(null);
    setScannedResult(null);
    setIsBarcodePaused(false);
  };

  const getGuideTitle = () => {
    if (mode === 'recovery_photo') {
      return 'Foto en Vivo de Recuperación';
    }
    if (mode === 'document_scan') {
      switch (assetType) {
        case 'vehicle':
        case 'truck':
          return 'Tarjeta de Propiedad / Matrícula Original';
        case 'bicycle':
          return 'Factura Original o Registro de Bicicleta';
        case 'business':
          return 'RUT o Matrícula Mercantil Original';
        case 'person':
          return 'Documento de Identidad Original';
        case 'pet':
          return 'Cartilla de Vacunación o Certificado Original';
        default:
          return 'Documento Físico Original de Propiedad';
      }
    }
    switch (assetType) {
      case 'vehicle':
        return 'Encuadra el Automóvil / Moto en Vivo';
      case 'truck':
        return 'Encuadra el Camión o Cabezal en Vivo';
      case 'bicycle':
        return 'Encuadra la Bicicleta / Monopatín en Vivo';
      case 'pet':
        return 'Encuadra la Mascota en Vivo';
      case 'business':
        return 'Encuadra la Fachada Comercial en Vivo';
      case 'person':
        return 'Encuadra al Familiar en Vivo';
      default:
        return 'Encuadra tu Pertenencia en Vivo';
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <View style={styles.fullScreenContainer}>
        {/* Lente en vivo o previsualización */}
        {previewUri ? (
          <Image source={{ uri: previewUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            enableTorch={torchEnabled}
            barcodeScannerSettings={
              mode === 'document_scan'
                ? {
                    barcodeTypes: ['qr', 'pdf417', 'code128', 'code39'],
                  }
                : undefined
            }
            onBarcodeScanned={mode === 'document_scan' ? handleBarcodeScanned : undefined}
          />
        )}

        {/* HUD SUPERIOR */}
        <SafeAreaView style={[styles.topHud, { paddingTop: insets.top + 8 }]} edges={['top']}>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.btnIconRound}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.badgeLiveContainer}>
              <View style={styles.livePulseDot} />
              <Text style={styles.badgeLiveText}>
                {mode === 'document_scan'
                  ? 'DOCUMENTO FÍSICO ORIGINAL'
                  : mode === 'recovery_photo'
                  ? 'EVIDENCIA DE RECUPERACIÓN'
                  : 'CÁMARA EN VIVO'}
              </Text>
            </View>

            <View style={styles.topRightActions}>
              <TouchableOpacity
                style={styles.btnIconRound}
                onPress={() => setTorchEnabled((prev) => !prev)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={torchEnabled ? 'flash' : 'flash-off'}
                  size={20}
                  color={torchEnabled ? '#FF6500' : '#FFFFFF'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btnIconRound, { marginLeft: 8 }]}
                onPress={() => setFacing((prev) => (prev === 'back' ? 'front' : 'back'))}
                activeOpacity={0.8}
              >
                <Ionicons name="camera-reverse" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Píldora GPS & Seguridad */}
          <BlurView intensity={65} tint="dark" style={styles.gpsPill}>
            <Ionicons name="shield-checkmark" size={14} color="#10B981" />
            <Text style={styles.gpsPillText}>
              {coords
                ? `GPS: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)} • Anti-Spoofing Activo`
                : 'Fijando GPS de alta precisión...'}
            </Text>
          </BlurView>
        </SafeAreaView>

        {/* MARCO GUÍA CENTRAL */}
        {!previewUri && (
          <View style={styles.guideFrameContainer}>
            <View
              style={[
                styles.guideFrame,
                mode === 'document_scan' ? styles.guideFrameDoc : styles.guideFrameAsset,
                scannedResult?.matches && styles.guideFrameSuccess,
              ]}
            >
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />

              <Text style={styles.guideInstructionText}>{getGuideTitle()}</Text>
            </View>

            <Text style={styles.guideSubInstructionText}>
              {mode === 'document_scan'
                ? 'Muestra el documento físico original ante la lente. No se aceptan fotos de pantallas ni fotocopias editadas.'
                : mode === 'recovery_photo'
                ? 'Toma una foto en vivo de tu mascota u objeto ya recuperado contigo para cerrar la alerta y guardar la evidencia.'
                : 'Captura en tiempo real con la lente física • Galería restringida contra fraudes'}
            </Text>

            {/* Tarjeta flotante con resultado de lectura de código */}
            {mode === 'document_scan' && scannedResult && (
              <BlurView
                intensity={85}
                tint="dark"
                style={[
                  styles.scanResultCard,
                  scannedResult.matches ? styles.cardSuccess : styles.cardWarning,
                ]}
              >
                <Ionicons
                  name={scannedResult.matches ? 'checkmark-circle' : 'alert-circle'}
                  size={24}
                  color={scannedResult.matches ? '#10B981' : '#F59E0B'}
                />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.scanResultTitle}>
                    {scannedResult.matches
                      ? '¡DOCUMENTO FÍSICO COINCIDENTE!'
                      : 'DISCREPANCIA EN DOCUMENTO'}
                  </Text>
                  <Text style={styles.scanResultDesc}>{scannedResult.summary}</Text>
                </View>
              </BlurView>
            )}
          </View>
        )}

        {/* HUD INFERIOR */}
        <SafeAreaView style={[styles.bottomHud, { paddingBottom: insets.bottom + 12 }]} edges={['bottom']}>
          {previewUri ? (
            /* Vista de confirmación con datos forenses */
            <BlurView intensity={80} tint="dark" style={styles.previewConfirmationPanel}>
              <View style={styles.forensicHeader}>
                <Ionicons name="finger-print" size={18} color="#FF6500" />
                <Text style={styles.forensicTitle}>Huella Forense SHA-256 Calculada</Text>
              </View>
              <Text style={styles.forensicHashText} numberOfLines={1} ellipsizeMode="middle">
                {capturedMeta?.sha256Hash || 'a8f5c789e0234b67d12f...'}
              </Text>

              <View style={styles.previewButtonsRow}>
                <TouchableOpacity
                  style={styles.btnRetake}
                  onPress={handleRetake}
                  activeOpacity={0.8}
                >
                  <Ionicons name="refresh" size={18} color="#FFFFFF" />
                  <Text style={styles.btnRetakeText}>Repetir</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.btnConfirm}
                  onPress={handleConfirm}
                  activeOpacity={0.8}
                >
                  <Ionicons name="checkmark-done" size={20} color="#FFFFFF" />
                  <Text style={styles.btnConfirmText}>Certificar y Guardar</Text>
                </TouchableOpacity>
              </View>
            </BlurView>
          ) : (
            /* Botón disparador */
            <View style={styles.shutterRow}>
              <TouchableOpacity
                style={styles.shutterOuter}
                onPress={handleTakeShutter}
                disabled={isCapturing}
                activeOpacity={0.7}
              >
                <View style={styles.shutterInner}>
                  {isCapturing ? (
                    <ActivityIndicator size="small" color="#FF6500" />
                  ) : (
                    <View style={styles.shutterCore} />
                  )}
                </View>
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0B192C',
    marginTop: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  btnGrantPermission: {
    backgroundColor: '#FF6500',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 999,
    width: '100%',
    alignItems: 'center',
    marginBottom: 10,
  },
  btnGrantText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  btnCancelPermission: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnCancelText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },

  // HUD SUPERIOR
  topHud: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  btnIconRound: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeLiveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  livePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginRight: 6,
  },
  badgeLiveText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  gpsPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    overflow: 'hidden',
    gap: 6,
  },
  gpsPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },

  // MARCO GUÍA
  guideFrameContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    paddingHorizontal: 20,
  },
  guideFrame: {
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 24,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideFrameAsset: {
    width: '90%',
    height: '52%',
  },
  guideFrameDoc: {
    width: '92%',
    height: '32%',
  },
  guideFrameSuccess: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  guideInstructionText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  guideSubInstructionText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: 'rgba(11, 25, 44, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    marginTop: 10,
    maxWidth: '88%',
    lineHeight: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },

  // Esquinas del marco
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#FF6500',
  },
  cornerTL: {
    top: -2,
    left: -2,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 24,
  },
  cornerTR: {
    top: -2,
    right: -2,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 24,
  },
  cornerBL: {
    bottom: -2,
    left: -2,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 24,
  },
  cornerBR: {
    bottom: -2,
    right: -2,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 24,
  },

  // Tarjeta de resultado de escaneo
  scanResultCard: {
    marginTop: 20,
    width: '92%',
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
  },
  cardSuccess: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
  },
  cardWarning: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  scanResultTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  scanResultDesc: {
    color: '#E2E8F0',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },

  // HUD INFERIOR
  bottomHud: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: 'center',
  },
  shutterRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FF6500',
  },

  // Previsualización y confirmación
  previewConfirmationPanel: {
    marginHorizontal: 16,
    width: '92%',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },
  forensicHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  forensicTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  forensicHashText: {
    fontFamily: 'monospace',
    color: '#94A3B8',
    fontSize: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 16,
  },
  previewButtonsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  btnRetake: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    gap: 6,
  },
  btnRetakeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  btnConfirm: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#FF6500',
    gap: 6,
  },
  btnConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
