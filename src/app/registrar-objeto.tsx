import React, { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { VaultStore } from '@/services/vault-store';
import { AuthStore } from '@/services/auth-store';
import { PlanStore, isUserPro } from '@/services/plan-store';
import { uploadAssetPhotoToCloud } from '@/lib/storage';
import { LEGAL_URLS } from '@/constants/legal';
import { ProPaywallModal } from '@/components/subscription/ProPaywallModal';
import {
  AssetCategory,
  MobilitySubtype,
  TruckSubtype,
  PetSex,
  PetSize,
  PersonConsentBasis,
} from '@/types/vault';
import {
  LiveAssetCameraModal,
  LiveAssetCaptureResult,
  LiveDocumentScanResult,
} from '@/components/vault/LiveAssetCameraModal';

export default function RegistrarObjetoScreen() {
  const router = useRouter();
  const authState = useSyncExternalStore(AuthStore.subscribe, AuthStore.getSnapshot);
  const allAssets = useSyncExternalStore(VaultStore.subscribe, VaultStore.getAssets);
  const planConfig = useSyncExternalStore(PlanStore.subscribe, PlanStore.getConfig);

  const userAssets = useMemo(
    () => VaultStore.getAssetsForUser(authState.user.id, authState.role),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allAssets, authState.user.id, authState.role]
  );
  const isPro = isUserPro(authState.user);

  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallReason, setPaywallReason] = useState<'total_limit' | 'category_limit' | 'voluntary'>('voluntary');
  const [paywallBlockedCategory, setPaywallBlockedCategory] = useState<AssetCategory | undefined>(undefined);

  // Sincronizar límites del plan desde Supabase
  useEffect(() => {
    PlanStore.syncFromSupabase();
  }, []);

  // 🛡️ Guardián de Ruta: Obliga a completar el perfil del titular antes de registrar pertenencias
  useEffect(() => {
    if (!AuthStore.isProfileCompleted()) {
      router.replace({
        pathname: '/completar-perfil' as any,
        params: { returnTo: 'registrar-objeto' },
      });
    }
  }, [router]);

  // Categoría activa (si en Plan Gratuito ya ocupó 'vehicle', selecciona la primera libre)
  const [selectedType, setSelectedType] = useState<AssetCategory>(() => {
    const categories: AssetCategory[] = ['pet', 'vehicle', 'bicycle', 'business', 'person', 'truck'];
    const current = AuthStore.getSnapshot();
    if (isUserPro(current.user)) return 'vehicle';
    const own = VaultStore.getAssetsForUser(current.user.id, current.role);
    const firstFree = categories.find((cat) => !own.some((a) => a.type === cat));
    return firstFree || 'vehicle';
  });

  const handleSelectCategory = (category: AssetCategory) => {
    const check = PlanStore.evaluateRegistrationEligibility(authState.user, userAssets, category);
    if (!check.allowed) {
      setPaywallReason(check.reason || 'total_limit');
      setPaywallBlockedCategory(category);
      setPaywallVisible(true);
      return;
    }
    setSelectedType(category);
    if (category === 'person' && (!personConsentAccepted || !personConsentBasis)) {
      setShowPersonConsentModal(true);
    }
  };

  // Campos comunes
  const [identifier, setIdentifier] = useState('');
  const [color, setColor] = useState('');
  const [brandOrBreed, setBrandOrBreed] = useState('');
  const [features, setFeatures] = useState('');

  // 🛡️ Nivel 1 & 2: Certificación Forense & Anti-Fraude Local (Sin suscripciones caras)
  const [isCameraModalVisible, setIsCameraModalVisible] = useState(false);
  const [cameraModalMode, setCameraModalMode] = useState<'asset_photo' | 'document_scan'>('asset_photo');
  const [isLiveCaptured, setIsLiveCaptured] = useState(false);
  const [capturedAtIso, setCapturedAtIso] = useState<string | undefined>(undefined);
  const [captureCoordinates, setCaptureCoordinates] = useState<
    { latitude: number; longitude: number } | undefined
  >(undefined);
  const [forensicHash, setForensicHash] = useState<string | undefined>(undefined);
  const [documentScannedCode, setDocumentScannedCode] = useState<string | undefined>(undefined);
  const [documentVerificationStatus, setDocumentVerificationStatus] = useState<
    'none' | 'verified_match' | 'mismatch' | 'manual_review'
  >('none');

  // Campos específicos: Mascotas
  const [petSex, setPetSex] = useState<PetSex>('male');
  const [petSize, setPetSize] = useState<PetSize>('medium');

  // Campos específicos: Bicicleta y Movilidad
  const [mobilitySubtype, setMobilitySubtype] = useState<MobilitySubtype>('bicycle');
  const [serialNumber, setSerialNumber] = useState('');

  // Campos específicos: Comercios
  const [businessType, setBusinessType] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Campos específicos: Personas
  const [kinship, setKinship] = useState('');
  const [age, setAge] = useState('');
  const [personGender, setPersonGender] = useState<'male' | 'female' | 'other'>('male');
  const [nationalIdNumber, setNationalIdNumber] = useState('');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [showPersonConsentModal, setShowPersonConsentModal] = useState(false);
  const [personConsentBasis, setPersonConsentBasis] = useState<PersonConsentBasis | null>(null);
  const [personConsentAccepted, setPersonConsentAccepted] = useState(false);
  const [personConsentAcceptedAt, setPersonConsentAcceptedAt] = useState<string | undefined>(undefined);

  // Campos específicos: Camiones
  const [truckSubtype, setTruckSubtype] = useState<TruckSubtype>('tractor');
  const [axleCount, setAxleCount] = useState<number>(3);
  const [trailerPlate, setTrailerPlate] = useState('');

  // 📡 Dispositivo GPS Físico SinoTrack ST-905 (Opcional)
  const [hasGpsDevice, setHasGpsDevice] = useState(false);
  const [gpsImei, setGpsImei] = useState('');

  // Imágenes en vivo (hasta 4 fotos de galería + foto de seña particular + documento)
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<string[]>([]);
  const [distinctiveMarkPhotoUri, setDistinctiveMarkPhotoUri] = useState<string | null>(null);
  const [cameraCaptureTarget, setCameraCaptureTarget] = useState<
    'main_photo' | 'gallery_extra' | 'distinctive_mark'
  >('main_photo');
  const [documentUri, setDocumentUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Disparar cámara en vivo (Nivel 1: Anti-galería)
  const handleOpenLiveAssetCamera = (
    target: 'main_photo' | 'gallery_extra' | 'distinctive_mark' = 'main_photo'
  ) => {
    if (target === 'gallery_extra' && galleryPhotos.length >= 4) {
      Alert.alert('Límite alcanzado', 'Puedes anexar hasta 4 fotografías en vivo por pertenencia.');
      return;
    }
    setCameraCaptureTarget(target);
    setCameraModalMode('asset_photo');
    setIsCameraModalVisible(true);
  };

  // Disparar escáner en vivo de documentos originales (QR / PDF417 o papel original)
  const handleOpenLiveDocumentScanner = () => {
    if (!identifier.trim() && ['vehicle', 'truck'].includes(selectedType)) {
      Alert.alert(
        'Ingresa primero la Placa',
        'Recomendamos escribir primero la placa en la Sección 2 para cotejar automáticamente el código QR/PDF417 de la tarjeta de propiedad física.',
        [
          { text: 'Escribir Placa', style: 'cancel' },
          {
            text: 'Fotografiar de Todos Modos',
            onPress: () => {
              setCameraModalMode('document_scan');
              setIsCameraModalVisible(true);
            },
          },
        ]
      );
      return;
    }
    setCameraModalMode('document_scan');
    setIsCameraModalVisible(true);
  };

  // Callback al capturar foto física del bien, galería adicional o seña particular
  const handleCaptureAssetPhoto = (result: LiveAssetCaptureResult) => {
    if (cameraCaptureTarget === 'distinctive_mark') {
      setDistinctiveMarkPhotoUri(result.photoUri);
      return;
    }

    if (cameraCaptureTarget === 'gallery_extra') {
      setGalleryPhotos((prev) => {
        if (prev.length >= 4) return prev;
        return [...prev, result.photoUri];
      });
      if (!photoUri) {
        setPhotoUri(result.photoUri);
        setIsLiveCaptured(true);
        setCapturedAtIso(result.capturedAtIso);
        setCaptureCoordinates({
          latitude: result.latitude,
          longitude: result.longitude,
        });
        setForensicHash(result.sha256Hash);
      }
      return;
    }

    setPhotoUri(result.photoUri);
    setGalleryPhotos((prev) => (prev.length === 0 ? [result.photoUri] : [result.photoUri, ...prev.slice(1, 4)]));
    setIsLiveCaptured(true);
    setCapturedAtIso(result.capturedAtIso);
    setCaptureCoordinates({
      latitude: result.latitude,
      longitude: result.longitude,
    });
    setForensicHash(result.sha256Hash);
  };

  const handleRemoveGalleryPhoto = (indexToRemove: number) => {
    setGalleryPhotos((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      setPhotoUri(next[0] || null);
      if (next.length === 0) {
        setIsLiveCaptured(false);
      }
      return next;
    });
  };

  // Callback al escanear documento físico
  const handleCaptureDocument = (result: LiveDocumentScanResult) => {
    setDocumentUri(result.documentUri);
    setDocumentScannedCode(result.scannedCode);
    setDocumentVerificationStatus(
      result.matches ? 'verified_match' : result.scannedCode ? 'mismatch' : 'manual_review'
    );

    if (result.matches) {
      Alert.alert('✅ Documento Oficial Validado', result.summary);
    } else if (result.scannedCode) {
      Alert.alert('⚠️ Discrepancia Detectada', result.summary);
    }
  };

  // Tomar fotografía en vivo de la pertenencia con la lente física (Sin Galería)
  const handleTakePhoto = () => {
    handleOpenLiveAssetCamera();
  };

  // Fotografiar documento físico original con el escáner inteligente en vivo (Sin Galería)
  const handleTakeDocument = () => {
    handleOpenLiveDocumentScanner();
  };

  const persistAsset = async (overrideVerificationStatus?: typeof documentVerificationStatus) => {
    setIsSubmitting(true);
    const finalVerificationStatus = overrideVerificationStatus || documentVerificationStatus;

    try {
      const currentUser = AuthStore.getCurrentUser();
      const ownerId = currentUser.id || 'usr-current';

      // ⭐ Validar límites del Plan Gratuito (máx. 3 registros, máx. 1 por categoría)
      const eligibility = PlanStore.evaluateRegistrationEligibility(
        currentUser,
        userAssets,
        selectedType
      );
      if (!eligibility.allowed) {
        setPaywallReason(eligibility.reason || 'total_limit');
        setPaywallBlockedCategory(selectedType);
        setPaywallVisible(true);
        return;
      }

      // 🔒 Validar que el vehículo (placa), bicicleta (serial) o documento no esté ya registrado por otra persona
      const assetAlreadyRegistered = await VaultStore.isAssetAlreadyRegistered({
        type: selectedType,
        identifier: identifier.trim(),
        serialNumber: selectedType === 'bicycle' ? serialNumber.trim() : undefined,
        nationalIdNumber: selectedType === 'person' ? nationalIdNumber.trim() : undefined,
      });
      if (assetAlreadyRegistered) {
        Alert.alert(
          '⚠️ Esto ya está registrado',
          `Este ${selectedType === 'vehicle' || selectedType === 'truck' ? 'vehículo (placa)' : selectedType === 'bicycle' ? 'número de serial' : 'registro'} ya se encuentra inscrito en NOTAPPLONE.\n\nNo se puede registrar por otra persona hasta que el titular actual lo elimine de su Bóveda.`
        );
        return;
      }

      // 🔒 Validar que el IMEI del GPS no esté registrado ya en otra cuenta u objeto
      if (hasGpsDevice && gpsImei.trim()) {
        const normalizedImei = gpsImei.trim();
        const imeiAlreadyRegistered = await VaultStore.isGpsImeiRegistered(normalizedImei);
        if (imeiAlreadyRegistered) {
          Alert.alert(
            '⚠️ Ese GPS ya está registrado',
            `El número de IMEI "${normalizedImei}" ya está vinculado a otro objeto en NOTAPPLONE.\n\nPara poder registrarlo en otra cuenta u objeto, el propietario actual debe desvincular el GPS o borrar el objeto de su Bóveda.`
          );
          return;
        }
      }

      // ☁️ Subir fotos de galería (hasta 4), foto de seña particular y documento a Supabase Storage
      const rawGallery = galleryPhotos.length > 0 ? galleryPhotos.slice(0, 4) : photoUri ? [photoUri] : [];
      const cloudGalleryPhotos = await Promise.all(
        rawGallery.map((uri) => uploadAssetPhotoToCloud(uri, 'assets', ownerId))
      );
      const cloudPhotoUri = cloudGalleryPhotos[0] || '';
      const cloudMarkPhotoUri = distinctiveMarkPhotoUri
        ? await uploadAssetPhotoToCloud(distinctiveMarkPhotoUri, 'assets', ownerId)
        : undefined;
      const cloudDocumentUri = documentUri
        ? await uploadAssetPhotoToCloud(documentUri, 'documents', ownerId)
        : undefined;

      VaultStore.addAsset({
        ownerId,
        ownerName: currentUser.name || 'Tú (Ciudadano Verificado)',
        ownerEmail: currentUser.email || 'usuario@notapplone.app',
        type: selectedType,
        identifier: identifier.trim(),
        color: color.trim() || 'No especificado',
        brandOrBreed: brandOrBreed.trim() || 'Estándar',
        features: features.trim() || 'Sin detalles adicionales especificados.',
        distinctiveMarkPhotoUri: cloudMarkPhotoUri,
        photoUri: cloudPhotoUri,
        galleryPhotos: cloudGalleryPhotos,
        documentUri: cloudDocumentUri,

        // 🛡️ Nivel 1 & 2: Certificación Forense & Anti-Fraude Local
        isLiveCaptured,
        capturedAtIso,
        captureCoordinates,
        forensicHashSha256: forensicHash,
        documentScannedCode,
        documentVerificationStatus: finalVerificationStatus,
        status: finalVerificationStatus === 'verified_match' ? 'verified' : 'pending',

        // Mascotas
        petSex: selectedType === 'pet' ? petSex : undefined,
        petSize: selectedType === 'pet' ? petSize : undefined,

        // Bicicletas y movilidad
        mobilitySubtype: selectedType === 'bicycle' ? mobilitySubtype : undefined,
        serialNumber: selectedType === 'bicycle' ? serialNumber.trim() : undefined,

        // Comercios
        businessType: selectedType === 'business' ? businessType.trim() : undefined,
        businessAddress: selectedType === 'business' ? businessAddress.trim() : undefined,
        emergencyPhone: selectedType === 'business' ? emergencyPhone.trim() : undefined,

        // Personas
        kinship: selectedType === 'person' ? kinship.trim() : undefined,
        age: selectedType === 'person' && age ? parseInt(age, 10) : undefined,
        personGender: selectedType === 'person' ? personGender : undefined,
        nationalIdNumber: selectedType === 'person' ? nationalIdNumber.trim() : undefined,
        medicalConditions: selectedType === 'person' ? medicalConditions.trim() : undefined,
        personConsentBasis: selectedType === 'person' ? personConsentBasis || undefined : undefined,
        personConsentAcceptedAt:
          selectedType === 'person'
            ? personConsentAcceptedAt || new Date().toISOString()
            : undefined,

        // Camiones
        truckSubtype: selectedType === 'truck' ? truckSubtype : undefined,
        axleCount: selectedType === 'truck' ? axleCount : undefined,
        trailerPlate: selectedType === 'truck' ? trailerPlate.trim() : undefined,

        // 📡 GPS Físico SinoTrack 4G (Opcional)
        hasGpsDevice: hasGpsDevice && !!gpsImei.trim(),
        gpsImei: hasGpsDevice && gpsImei.trim() ? gpsImei.trim() : undefined,
        gpsModel: hasGpsDevice && gpsImei.trim() ? 'SinoTrack 4G (ST-904L / ST-905)' : undefined,
        gpsIsConnected: hasGpsDevice && !!gpsImei.trim(),
        gpsBatteryLevel: hasGpsDevice && gpsImei.trim() ? 100 : undefined,
        gpsSpeedKmh: hasGpsDevice && gpsImei.trim() ? 0 : undefined,
      });

      const isCertified = finalVerificationStatus === 'verified_match';

      Alert.alert(
        isCertified ? '🛡️ Bien Verificado y Guardado' : '🛡️ Objeto Guardado en la Bóveda',
        isCertified
          ? `"${identifier}" ha sido certificado oficialmente con coincidencia de documento físico (Nivel 1 & 2 Activo).`
          : `"${identifier}" ha sido registrado en tu bóveda comunitaria.`,
        [
          {
            text: 'Ir a La Bóveda',
            onPress: () => router.replace('/(tabs)/boveda'),
          },
        ]
      );
    } catch (error) {
      console.error('Error al registrar objeto:', error);
      Alert.alert('Error', 'No se pudo guardar el registro en la bóveda.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = () => {
    if (!identifier.trim()) {
      Alert.alert('Campo Requerido', 'Por favor ingresa el nombre, placa o denominación principal.');
      return;
    }

    if (!photoUri || !isLiveCaptured) {
      Alert.alert(
        'Fotografía en Vivo Obligatoria',
        'Para evitar fraudes o fotos descargadas de internet, la pertenencia debe ser fotografiada en tiempo real con la cámara física del celular.'
      );
      return;
    }

    // Validación obligatoria de tarjeta de propiedad original para automotores
    if (['vehicle', 'truck'].includes(selectedType) && !documentUri) {
      Alert.alert(
        'Tarjeta de Propiedad Obligatoria',
        'Para certificar la propiedad de vehículos o camiones, es obligatorio fotografiar la tarjeta de propiedad física original con la cámara.',
        [
          { text: 'Fotografiar Ahora', onPress: handleOpenLiveDocumentScanner },
          { text: 'Cancelar', style: 'cancel' },
        ]
      );
      return;
    }

    // Validaciones específicas
    if (selectedType === 'bicycle' && !serialNumber.trim()) {
      Alert.alert(
        'Número de Serial Requerido',
        'Para bicicletas o monopatines sin placa, el número de serial del marco es crucial para acreditar tu titularidad.'
      );
      return;
    }

    if (selectedType === 'business' && (!businessAddress.trim() || !emergencyPhone.trim())) {
      Alert.alert(
        'Datos del Negocio Incompletos',
        'Por favor ingresa la dirección física exacta del comercio y un teléfono de emergencia.'
      );
      return;
    }

    if (selectedType === 'person' && !nationalIdNumber.trim()) {
      Alert.alert(
        'Documento de Identificación Requerido',
        'Ingresa el DNI o Cédula para registro interno confidencial.'
      );
      return;
    }

    if (selectedType === 'person' && (!personConsentBasis || !personConsentAccepted)) {
      setShowPersonConsentModal(true);
      Alert.alert(
        'Autorización Legal Obligatoria',
        'Para registrar a una persona debes certificar primero su consentimiento explícito o tu representación legal (padre/madre/tutor).'
      );
      return;
    }

    if (selectedType === 'person' && !documentUri) {
      Alert.alert(
        'Soporte Documental Obligatorio',
        'Para proteger la privacidad y evitar suplantaciones, debes fotografiar en vivo el documento de identidad o soporte de parentesco/representación legal (100% confidencial).',
        [
          { text: 'Fotografiar Ahora', onPress: handleOpenLiveDocumentScanner },
          { text: 'Cancelar', style: 'cancel' },
        ]
      );
      return;
    }

    // Control de discrepancia en documento oficial
    if (documentUri && documentVerificationStatus === 'mismatch') {
      Alert.alert(
        'Discrepancia en Documento de Propiedad',
        `El código escaneado del documento físico no coincide con "${identifier}".\n\n¿Deseas corregir el documento o enviarlo a revisión manual comunitaria?`,
        [
          { text: 'Volver a Escanear', style: 'cancel', onPress: handleOpenLiveDocumentScanner },
          {
            text: 'Enviar a Revisión Manual',
            style: 'destructive',
            onPress: () => persistAsset('manual_review'),
          },
        ]
      );
      return;
    }

    persistAsset();
  };

  const getDocHint = () => {
    switch (selectedType) {
      case 'pet':
        return 'Cartilla de vacunación, certificado de chip o pedigree';
      case 'vehicle':
        return 'Tarjeta de propiedad vehicular o matrícula oficial';
      case 'bicycle':
        return 'Factura de compra con número de serial o registro de bici';
      case 'business':
        return 'Registro mercantil, RUT o comprobante de local';
      case 'person':
        return 'Documento de identidad o comprobante de parentesco (100% Confidencial)';
      case 'truck':
        return 'Tarjeta de propiedad de cabina y remolque / Manifiesto de carga';
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Cabecera */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}>
            <Text style={styles.backButtonText}>✕ Cerrar</Text>
          </TouchableOpacity>
          <View style={styles.vaultPill}>
            <Text style={styles.vaultPillText}>BÓVEDA DIGITAL</Text>
          </View>
        </View>

        <Text style={styles.mainTitle}>Ingreso de Objeto a Cuidar</Text>
        <Text style={styles.mainSubtitle}>
          Selecciona la categoría y registra los datos esenciales para emitir alertas en segundos.
        </Text>

        {/* Indicador de Cupos del Plan Gratuito / Pro */}
        <TouchableOpacity
          style={[styles.planQuotaBar, isPro && styles.planQuotaBarPro]}
          onPress={() => {
            if (!isPro) {
              setPaywallReason('voluntary');
              setPaywallBlockedCategory(undefined);
              setPaywallVisible(true);
            }
          }}
          activeOpacity={isPro ? 1 : 0.85}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.planQuotaTitle, isPro && { color: '#047857' }]}>
              {isPro
                ? '⭐ NOTAPPLONE Pro • Cupos ilimitados'
                : `Plan Gratuito • ${userAssets.length}/${planConfig.freeMaxTotalAssets} cupos usados`}
            </Text>
            <Text style={styles.planQuotaSub}>
              {isPro
                ? 'Puedes registrar todas las pertenencias y familiares que necesites.'
                : `Hasta ${planConfig.freeMaxTotalAssets} registros gratis (${planConfig.freeMaxPerCategory} por categoría).`}
            </Text>
          </View>
          {!isPro && (
            <View style={styles.planUpgradeChip}>
              <Text style={styles.planUpgradeChipText}>Ver Pro</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* 1. SELECTOR DE CATEGORÍA (6 CATEGORÍAS) */}
        <Text style={styles.sectionLabel}>1. SELECCIONA LA CATEGORÍA</Text>
        <View style={styles.categoryGrid}>
          {(
            [
              { id: 'pet', emoji: '🐶', title: 'Mascota', sub: 'Perro, gato, otro' },
              { id: 'vehicle', emoji: '🚗', title: 'Vehículo', sub: 'Auto, camioneta, moto' },
              { id: 'bicycle', emoji: '🚲', title: 'Movilidad', sub: 'Bici, e-bike, scooter' },
              { id: 'business', emoji: '🏪', title: 'Comercio', sub: 'Alarma vecinal local' },
              { id: 'person', emoji: '👤', title: 'Persona', sub: 'Familiar / con permiso' },
              { id: 'truck', emoji: '🚛', title: 'Camión', sub: 'Pesado, tracto, ejes' },
            ] as { id: AssetCategory; emoji: string; title: string; sub: string }[]
          ).map((cat) => {
            const catUsedCount = userAssets.filter((a) => a.type === cat.id).length;
            const isLocked =
              !isPro &&
              (catUsedCount >= planConfig.freeMaxPerCategory ||
                userAssets.length >= planConfig.freeMaxTotalAssets);
            const isSelected = selectedType === cat.id;

            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.categoryCard,
                  isSelected && styles.categoryCardSelected,
                  isLocked && styles.categoryCardLocked,
                ]}
                onPress={() => handleSelectCategory(cat.id)}
                activeOpacity={0.8}>
                {isLocked && (
                  <View style={styles.categoryProBadge}>
                    <Ionicons name="lock-closed" size={9} color="#FF6500" />
                    <Text style={styles.categoryProBadgeText}>PRO</Text>
                  </View>
                )}
                <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                <Text
                  style={[
                    styles.categoryTitle,
                    isSelected && styles.categoryTitleSelected,
                  ]}>
                  {cat.title}
                </Text>
                <Text style={styles.categorySub}>
                  {catUsedCount >= planConfig.freeMaxPerCategory && !isPro
                    ? 'Cupo gratis usado'
                    : cat.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 2. CAMPOS ESPECÍFICOS SEGÚN CATEGORÍA */}
        <Text style={styles.sectionLabel}>2. ESPECIFICACIONES DE LA PERTENENCIA</Text>
        <View style={styles.formSection}>
          {/* A. CAMPOS DE MASCOTA */}
          {selectedType === 'pet' && (
            <>
              <Text style={styles.fieldLabel}>NOMBRE DE LA MASCOTA</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. Max, Luna, Toby..."
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
              />

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>RAZA O TIPO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Golden Retriever, Criollo"
                    placeholderTextColor="#64748b"
                    value={brandOrBreed}
                    onChangeText={setBrandOrBreed}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>COLOR DE PELAJE</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Dorado, Negro con blanco"
                    placeholderTextColor="#64748b"
                    value={color}
                    onChangeText={setColor}
                  />
                </View>
              </View>

              {/* Sexo de la mascota */}
              <Text style={styles.fieldLabel}>SEXO</Text>
              <View style={styles.pillRow}>
                <TouchableOpacity
                  style={[styles.pillOption, petSex === 'male' && styles.pillOptionActive]}
                  onPress={() => setPetSex('male')}>
                  <Text style={[styles.pillOptionText, petSex === 'male' && styles.pillOptionTextActive]}>
                    ♂️ Macho
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pillOption, petSex === 'female' && styles.pillOptionActive]}
                  onPress={() => setPetSex('female')}>
                  <Text style={[styles.pillOptionText, petSex === 'female' && styles.pillOptionTextActive]}>
                    ♀️ Hembra
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Tamaño de la mascota */}
              <Text style={styles.fieldLabel}>TAMAÑO</Text>
              <View style={styles.pillRow}>
                {(['small', 'medium', 'large', 'giant'] as PetSize[]).map((size) => {
                  const labels = { small: 'Pequeño', medium: 'Mediano', large: 'Grande', giant: 'Gigante' };
                  return (
                    <TouchableOpacity
                      key={size}
                      style={[styles.pillOption, petSize === size && styles.pillOptionActive]}
                      onPress={() => setPetSize(size)}>
                      <Text style={[styles.pillOptionText, petSize === size && styles.pillOptionTextActive]}>
                        {labels[size]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* B. CAMPOS DE VEHÍCULO */}
          {selectedType === 'vehicle' && (
            <>
              <Text style={styles.fieldLabel}>MATRÍCULA / PLACA DEL VEHÍCULO</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. KLS-89D o XYZ-123"
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="characters"
              />

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>MARCA Y MODELO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Mazda 3 (2023)"
                    placeholderTextColor="#64748b"
                    value={brandOrBreed}
                    onChangeText={setBrandOrBreed}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>COLOR DOMINANTE</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Rojo Diamante Metalizado"
                    placeholderTextColor="#64748b"
                    value={color}
                    onChangeText={setColor}
                  />
                </View>
              </View>
            </>
          )}

          {/* C. CAMPOS DE BICICLETA / MOVILIDAD */}
          {selectedType === 'bicycle' && (
            <>
              <Text style={styles.fieldLabel}>TIPO DE MOVILIDAD LIGERA</Text>
              <View style={styles.pillRow}>
                <TouchableOpacity
                  style={[styles.pillOption, mobilitySubtype === 'bicycle' && styles.pillOptionActive]}
                  onPress={() => setMobilitySubtype('bicycle')}>
                  <Text style={[styles.pillOptionText, mobilitySubtype === 'bicycle' && styles.pillOptionTextActive]}>
                    🚲 Bici Convencional
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pillOption, mobilitySubtype === 'ebike' && styles.pillOptionActive]}
                  onPress={() => setMobilitySubtype('ebike')}>
                  <Text style={[styles.pillOptionText, mobilitySubtype === 'ebike' && styles.pillOptionTextActive]}>
                    ⚡ Bici Eléctrica
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pillOption, mobilitySubtype === 'scooter' && styles.pillOptionActive]}
                  onPress={() => setMobilitySubtype('scooter')}>
                  <Text style={[styles.pillOptionText, mobilitySubtype === 'scooter' && styles.pillOptionTextActive]}>
                    🛴 Monopatín / Scooter
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>NOMBRE O DENOMINACIÓN</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. Trek Marlin 7 o Monopatín Xiaomi Pro 2"
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
              />

              <View style={styles.highlightFieldBox}>
                <Text style={styles.highlightFieldLabel}>
                  🔢 NÚMERO DE SERIAL DEL MARCO / CHASIS (CRÍTICO SIN PLACA)
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Ej. TRK-2024-99281-CO (Grabado en caja de centro o barra)"
                  placeholderTextColor="#64748b"
                  value={serialNumber}
                  onChangeText={setSerialNumber}
                  autoCapitalize="characters"
                />
                <Text style={styles.highlightFieldTip}>
                  💡 Las bicicletas no tienen placas oficiales; este serial grabado es tu comprobante definitivo de propiedad ante la policía y los vecinos.
                </Text>
              </View>

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>MARCA / MODELO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Trek / Xiaomi / Specialized"
                    placeholderTextColor="#64748b"
                    value={brandOrBreed}
                    onChangeText={setBrandOrBreed}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>COLOR DEL CUADRO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Azul Eléctrico / Naranja"
                    placeholderTextColor="#64748b"
                    value={color}
                    onChangeText={setColor}
                  />
                </View>
              </View>
            </>
          )}

          {/* D. CAMPOS DE COMERCIO */}
          {selectedType === 'business' && (
            <>
              <Text style={styles.fieldLabel}>NOMBRE COMERCIAL DEL ESTABLECIMIENTO</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. Droguería & Minimarket La Central"
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
              />

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>GIRO O TIPO DE COMERCIO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Farmacia, Panadería, Joyería"
                    placeholderTextColor="#64748b"
                    value={businessType}
                    onChangeText={setBusinessType}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>COLOR DE FACHADA / AVISO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Blanco con letras verdes"
                    placeholderTextColor="#64748b"
                    value={color}
                    onChangeText={setColor}
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>DIRECCIÓN EXACTA DEL LOCAL</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. Carrera 15 # 85-30, Local 1 Esquina"
                placeholderTextColor="#64748b"
                value={businessAddress}
                onChangeText={setBusinessAddress}
              />

              <Text style={styles.fieldLabel}>TELÉFONO DE EMERGENCIA DEL ENCARGADO</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. +57 310 555 4321 (Atención inmediata)"
                placeholderTextColor="#64748b"
                value={emergencyPhone}
                onChangeText={setEmergencyPhone}
                keyboardType="phone-pad"
              />
            </>
          )}

          {/* E. CAMPOS DE PERSONA / PARIENTE */}
          {selectedType === 'person' && (
            <>
              {/* Tarjeta de estado de Consentimiento Explícito / Anti-Espionaje */}
              <TouchableOpacity
                style={[
                  styles.personConsentBanner,
                  personConsentAccepted && personConsentBasis
                    ? styles.personConsentBannerOk
                    : styles.personConsentBannerWarn,
                ]}
                onPress={() => setShowPersonConsentModal(true)}
                activeOpacity={0.85}>
                <Ionicons
                  name={personConsentAccepted && personConsentBasis ? 'shield-checkmark' : 'warning'}
                  size={20}
                  color={personConsentAccepted && personConsentBasis ? '#16A34A' : '#D97706'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.personConsentBannerTitle}>
                    {personConsentAccepted && personConsentBasis
                      ? '✅ Autorización Legal Certificada'
                      : '⚠️ Consentimiento Explícito Obligatorio'}
                  </Text>
                  <Text style={styles.personConsentBannerSub}>
                    {personConsentBasis === 'explicit_adult_consent'
                      ? 'Base legal: Adulto con consentimiento explícito para ser buscado.'
                      : personConsentBasis === 'parent_legal_guardian_minor'
                      ? 'Base legal: Menor de edad registrado por padre, madre o tutor legal.'
                      : personConsentBasis === 'legal_representative_vulnerable'
                      ? 'Base legal: Adulto mayor o con condición médica registrado por su representante.'
                      : 'Toca aquí para certificar autorización explícita (prohibido espiar a terceros).'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#64748B" />
              </TouchableOpacity>

              <Text style={styles.fieldLabel}>NOMBRES Y APELLIDOS DEL PARIENTE</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. Alberto Ramírez Gómez"
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="words"
              />

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>PARENTESCO</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Abuelo, Hijo, Madre"
                    placeholderTextColor="#64748b"
                    value={kinship}
                    onChangeText={setKinship}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>EDAD (AÑOS)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. 78"
                    placeholderTextColor="#64748b"
                    value={age}
                    onChangeText={setAge}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              {/* Sexo / Género */}
              <Text style={styles.fieldLabel}>SEXO</Text>
              <View style={styles.pillRow}>
                <TouchableOpacity
                  style={[styles.pillOption, personGender === 'male' && styles.pillOptionActive]}
                  onPress={() => setPersonGender('male')}>
                  <Text style={[styles.pillOptionText, personGender === 'male' && styles.pillOptionTextActive]}>
                    Hombre
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pillOption, personGender === 'female' && styles.pillOptionActive]}
                  onPress={() => setPersonGender('female')}>
                  <Text style={[styles.pillOptionText, personGender === 'female' && styles.pillOptionTextActive]}>
                    Mujer
                  </Text>
                </TouchableOpacity>
              </View>

              {/* DOCUMENTO DE IDENTIDAD CONFIDENCIAL */}
              <View style={styles.confidentialBox}>
                <View style={styles.confidentialHeader}>
                  <Text style={styles.confidentialIcon}>🔒</Text>
                  <Text style={styles.confidentialTitle}>DATO PRIVADO Y CONFIDENCIAL</Text>
                </View>
                <Text style={styles.fieldLabel}>NÚMERO DE IDENTIFICACIÓN (DNI / CÉDULA)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Ej. 19.482.901"
                  placeholderTextColor="#64748b"
                  value={nationalIdNumber}
                  onChangeText={setNationalIdNumber}
                />
                <Text style={styles.confidentialDisclaimer}>
                  ⚠️ Este documento NUNCA se mostrará públicamente a los vecinos en el mapa. Solo se utilizará para validación legal ante autoridades o moderadores.
                </Text>
              </View>

              <Text style={styles.fieldLabel}>CONDICIONES MÉDICAS / URGENTES</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. Alzhéimer leve, medicación para hipertensión diaria, no habla..."
                placeholderTextColor="#64748b"
                value={medicalConditions}
                onChangeText={setMedicalConditions}
              />

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>COLOR DE CABELLO / TEZ</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Canoso / Tez clara"
                    placeholderTextColor="#64748b"
                    value={color}
                    onChangeText={setColor}
                  />
                </View>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>DESCRIPCIÓN GENERAL</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Estatura 1.68m"
                    placeholderTextColor="#64748b"
                    value={brandOrBreed}
                    onChangeText={setBrandOrBreed}
                  />
                </View>
              </View>
            </>
          )}

          {/* F. CAMPOS DE CAMIÓN */}
          {selectedType === 'truck' && (
            <>
              <Text style={styles.fieldLabel}>TIPO DE CAMIÓN</Text>
              <View style={styles.pillRow}>
                <TouchableOpacity
                  style={[styles.pillOption, truckSubtype === 'tractor' && styles.pillOptionActive]}
                  onPress={() => setTruckSubtype('tractor')}>
                  <Text style={[styles.pillOptionText, truckSubtype === 'tractor' && styles.pillOptionTextActive]}>
                    🚛 Tractocamión
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pillOption, truckSubtype === 'box_truck' && styles.pillOptionActive]}
                  onPress={() => setTruckSubtype('box_truck')}>
                  <Text style={[styles.pillOptionText, truckSubtype === 'box_truck' && styles.pillOptionTextActive]}>
                    📦 Furgón
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pillOption, truckSubtype === 'dump_truck' && styles.pillOptionActive]}
                  onPress={() => setTruckSubtype('dump_truck')}>
                  <Text style={[styles.pillOptionText, truckSubtype === 'dump_truck' && styles.pillOptionTextActive]}>
                    ⛏️ Volqueta
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>MATRÍCULA / PLACA DE LA CABINA</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Ej. TTM-456"
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="characters"
              />

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>PLACA REMOLQUE / TRAILER</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. REM-8821 (Opcional)"
                    placeholderTextColor="#64748b"
                    value={trailerPlate}
                    onChangeText={setTrailerPlate}
                    autoCapitalize="characters"
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>NÚMERO DE EJES</Text>
                  <View style={styles.axleRow}>
                    {[2, 3, 4, 5].map((axles) => (
                      <TouchableOpacity
                        key={axles}
                        style={[styles.axleBtn, axleCount === axles && styles.axleBtnActive]}
                        onPress={() => setAxleCount(axles)}>
                        <Text style={[styles.axleBtnText, axleCount === axles && styles.axleBtnTextActive]}>
                          {axles === 5 ? '5+' : axles}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.formRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>MARCA Y LÍNEA</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Kenworth T800"
                    placeholderTextColor="#64748b"
                    value={brandOrBreed}
                    onChangeText={setBrandOrBreed}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>COLOR DE CABINA</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Ej. Azul Noche / Blanco"
                    placeholderTextColor="#64748b"
                    value={color}
                    onChangeText={setColor}
                  />
                </View>
              </View>
            </>
          )}

          {/* CARACTERÍSTICAS COMUNES PARA TODOS: SEÑAS PARTICULARES + FOTO EN VIVO */}
          <Text style={styles.fieldLabel}>SEÑAS PARTICULARES / DISTINTIVOS ÚNICOS</Text>
          <View style={styles.distinctiveMarkTipBox}>
            <Ionicons name="sparkles" size={16} color="#FF6500" />
            <Text style={styles.distinctiveMarkTipText}>
              Esta seña particular única es la mejor prueba y ayuda para recuperar lo que te pertenece.
            </Text>
          </View>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            placeholder={
              selectedType === 'person'
                ? 'Usa gafas, cicatriz en ceja, ropa habitual, accesorios...'
                : selectedType === 'truck'
                ? 'Tubos de escape cromados, letrero de empresa, franjas...'
                : 'Cicatrices, manchas, accesorios fijos, rayones, calcomanías...'
            }
            placeholderTextColor="#64748b"
            value={features}
            onChangeText={setFeatures}
            multiline
            numberOfLines={3}
          />

          {/* Foto en vivo de la seña particular (Opcional pero altamente recomendada) */}
          {distinctiveMarkPhotoUri ? (
            <View style={styles.distinctiveMarkPreviewRow}>
              <Image source={{ uri: distinctiveMarkPhotoUri }} style={styles.distinctiveMarkThumb} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.distinctiveMarkPreviewTitle}>
                  ✅ Foto de seña particular guardada
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={styles.actionBtnSmall}
                    onPress={() => handleOpenLiveAssetCamera('distinctive_mark')}
                    activeOpacity={0.8}>
                    <Ionicons name="camera" size={14} color="#FF6500" />
                    <Text style={styles.actionBtnTextSmall}>Cambiar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtnSmall, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                    onPress={() => setDistinctiveMarkPhotoUri(null)}
                    activeOpacity={0.8}>
                    <Ionicons name="trash-outline" size={14} color="#DC2626" />
                    <Text style={[styles.actionBtnTextSmall, { color: '#DC2626' }]}>Quitar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.distinctiveMarkCameraBtn}
              onPress={() => handleOpenLiveAssetCamera('distinctive_mark')}
              activeOpacity={0.85}>
              <Ionicons name="camera-outline" size={18} color="#FF6500" />
              <View style={{ flex: 1 }}>
                <Text style={styles.distinctiveMarkCameraBtnTitle}>
                  📸 Tomar foto en vivo de la seña particular
                </Text>
                <Text style={styles.distinctiveMarkCameraBtnSub}>
                  Ej: una cicatriz, mancha, rayón, grabado o detalle único cercano
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#FF6500" />
            </TouchableOpacity>
          )}
        </View>

        {/* 3. DOCUMENTACIÓN VISUAL Y COMPROBANTES */}
        <Text style={styles.sectionLabel}>3. DOCUMENTACIÓN VISUAL Y RESPALDO EN VIVO</Text>

        {/* Banner de Registro Anti-Fraude Activo (Obligatorio para Todas las Pertenencias) */}
        <View style={styles.highSecurityNoticeBanner}>
          <View style={styles.highSecurityIconWrap}>
            <Ionicons name="shield-checkmark" size={20} color="#FF6500" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.highSecurityNoticeTitle}>Registro Anti-Fraude Activo (Lente en Vivo)</Text>
            <Text style={styles.highSecurityNoticeDesc}>
              Para evitar suplantaciones con fotos de internet o documentos editados en digital, la
              fotografía de la pertenencia y de su documento deben capturarse en tiempo real
              mostrando el original físico ante la cámara.
            </Text>
          </View>
        </View>

        {/* Tarjeta 1: Fotografía Principal de la Pertenencia en Vivo */}
        <View style={styles.uploadCard}>
          <View style={styles.uploadHeader}>
            <View style={styles.uploadIconBadge}>
              <Text style={styles.uploadIconText}>📸</Text>
            </View>
            <View style={styles.uploadTextCol}>
              <Text style={styles.uploadTitle}>
                {selectedType === 'person'
                  ? 'Fotografía Reciente del Familiar en Vivo'
                  : selectedType === 'business'
                  ? 'Fotografía de la Fachada Comercial en Vivo'
                  : selectedType === 'pet'
                  ? 'Fotografía de la Mascota en Vivo'
                  : 'Fotografía de la Pertenencia en Vivo'}
              </Text>
              <Text style={styles.uploadSubtitle}>
                Obligatorio: Captura directa en vivo ({galleryPhotos.length}/4 fotos para mejor reconocimiento)
              </Text>
            </View>
          </View>

          {photoUri ? (
            <View style={styles.imagePreviewContainer}>
              <Image source={{ uri: photoUri }} style={styles.previewImage} />
              {isLiveCaptured && (
                <View style={styles.forensicBadgeRow}>
                  <Ionicons name="finger-print" size={13} color="#10B981" />
                  <Text style={styles.forensicBadgeText}>
                    Lente en Vivo • Sello Forense SHA-256 Inmutable
                  </Text>
                </View>
              )}

              {/* Galería de hasta 4 fotos del objeto o mascota */}
              <View style={styles.gallerySectionBox}>
                <Text style={styles.gallerySectionLabel}>
                  Galería de reconocimiento ({galleryPhotos.length}/4 fotos)
                </Text>
                <View style={styles.galleryThumbGrid}>
                  {galleryPhotos.map((uri, index) => (
                    <View key={`${uri}-${index}`} style={styles.galleryThumbWrap}>
                      <Image source={{ uri }} style={styles.galleryThumbImg} />
                      {index === 0 ? (
                        <View style={styles.galleryPrimaryTag}>
                          <Text style={styles.galleryPrimaryTagText}>Principal</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.galleryRemoveBtn}
                          onPress={() => handleRemoveGalleryPhoto(index)}
                          activeOpacity={0.8}>
                          <Ionicons name="close" size={12} color="#FFFFFF" />
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}

                  {galleryPhotos.length < 4 && (
                    <TouchableOpacity
                      style={styles.galleryAddSlotBtn}
                      onPress={() => handleOpenLiveAssetCamera('gallery_extra')}
                      activeOpacity={0.85}>
                      <Ionicons name="add-circle-outline" size={22} color="#FF6500" />
                      <Text style={styles.galleryAddSlotText}>
                        Añadir ({galleryPhotos.length}/4)
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View style={styles.previewButtonsRow}>
                <TouchableOpacity
                  style={styles.actionBtnSmall}
                  onPress={handleTakePhoto}
                  activeOpacity={0.8}>
                  <Ionicons name="camera" size={15} color="#FF6500" />
                  <Text style={styles.actionBtnTextSmall}>Retomar Foto Principal</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View>
              <TouchableOpacity
                style={styles.btnLiveCameraFull}
                onPress={() => handleOpenLiveAssetCamera('main_photo')}
                activeOpacity={0.85}>
                <View style={styles.btnLiveCameraIconWrap}>
                  <Ionicons name="camera" size={24} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.btnLiveCameraFullText}>Tomar Fotografía en Vivo</Text>
                  <Text style={styles.btnLiveCameraFullSub}>
                    Sensor físico directo • Georreferenciación y huella SHA-256
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#FF6500" />
              </TouchableOpacity>
              <View style={styles.galleryDisabledPill}>
                <Ionicons name="lock-closed" size={12} color="#64748B" />
                <Text style={styles.galleryDisabledPillText}>
                  Galería desactivada para prevenir suplantaciones con fotos de internet
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Tarjeta 2: Documento Físico Original de Respaldo */}
        <View style={styles.uploadCard}>
          <View style={styles.uploadHeader}>
            <View style={styles.uploadIconBadgeDoc}>
              <Text style={styles.uploadIconText}>📄</Text>
            </View>
            <View style={styles.uploadTextCol}>
              <Text style={styles.uploadTitle}>
                {selectedType === 'vehicle' || selectedType === 'truck'
                  ? 'Tarjeta de Propiedad Física Original'
                  : selectedType === 'bicycle'
                  ? 'Factura Original o Registro de Bicicleta'
                  : selectedType === 'business'
                  ? 'RUT o Matrícula Mercantil Original'
                  : selectedType === 'person'
                  ? 'Documento de Identidad Original'
                  : selectedType === 'pet'
                  ? 'Cartilla de Vacunación o Certificado Original'
                  : 'Documento Físico Original de Propiedad'}
              </Text>
              <Text style={styles.uploadSubtitle}>
                {selectedType === 'vehicle' || selectedType === 'truck'
                  ? 'Muestra la tarjeta física: escaneo en vivo de QR / PDF417 para cotejo de placa'
                  : getDocHint()}
              </Text>
            </View>
          </View>

          {documentUri ? (
            <View style={styles.imagePreviewContainer}>
              <Image source={{ uri: documentUri }} style={styles.previewImageDoc} />

              {/* Indicadores de Validación Automática Local */}
              {documentVerificationStatus === 'verified_match' && (
                <View style={styles.docVerifiedBadge}>
                  <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                  <Text style={styles.docVerifiedText}>
                    ✅ Documento Oficial Validado ({documentScannedCode || identifier})
                  </Text>
                </View>
              )}
              {documentVerificationStatus === 'mismatch' && (
                <View style={styles.docMismatchBadge}>
                  <Ionicons name="alert-circle" size={14} color="#F59E0B" />
                  <Text style={styles.docMismatchText}>
                    ⚠️ Código leído ({documentScannedCode}) no coincide con &apos;{identifier}&apos;
                  </Text>
                </View>
              )}
              {documentVerificationStatus === 'manual_review' && (
                <View style={styles.docReviewBadge}>
                  <Ionicons name="eye-outline" size={14} color="#64748B" />
                  <Text style={styles.docReviewText}>
                    📄 Documento Físico Original Capturado (Revisión Visual)
                  </Text>
                </View>
              )}

              <View style={styles.previewButtonsRow}>
                <TouchableOpacity
                  style={[styles.actionBtnSmall, styles.actionBtnSmallDoc]}
                  onPress={handleTakeDocument}
                  activeOpacity={0.8}>
                  <Ionicons name="qr-code-outline" size={15} color="#B45309" />
                  <Text style={styles.actionBtnTextSmallDoc}>Volver a Fotografiar / Escanear</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View>
              <TouchableOpacity
                style={[styles.btnLiveCameraFull, styles.btnLiveScanFull]}
                onPress={handleOpenLiveDocumentScanner}
                activeOpacity={0.85}>
                <View style={[styles.btnLiveCameraIconWrap, styles.btnLiveScanIconWrap]}>
                  <Ionicons name="qr-code-outline" size={24} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.btnLiveCameraFullText}>
                    {selectedType === 'vehicle' || selectedType === 'truck'
                      ? 'Escanear Tarjeta en Vivo (QR / PDF417)'
                      : 'Fotografiar Documento Original en Vivo'}
                  </Text>
                  <Text style={styles.btnLiveCameraFullSub}>
                    Muestra el papel físico original ante la cámara • Sin fotos de pantallas ni galería
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#B45309" />
              </TouchableOpacity>
              <View style={styles.galleryDisabledPill}>
                <Ionicons name="shield-checkmark" size={12} color="#64748B" />
                <Text style={styles.galleryDisabledPillText}>
                  Galería desactivada • Se exige documento original físico contra alteraciones
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* 📡 SECCIÓN OPCIONAL: VINCULAR GPS FÍSICO (SINOTRACK 4G ST-904L / ST-905) */}
        <View style={styles.gpsOptionalCard}>
          <View style={styles.gpsOptionalHeader}>
            <View style={styles.gpsOptionalIconWrap}>
              <Ionicons name="hardware-chip" size={20} color="#FF6500" />
            </View>
            <View style={styles.gpsOptionalTextCol}>
              <View style={styles.gpsBadgeRow}>
                <Text style={styles.gpsOptionalTitle}>GPS Físico SinoTrack 4G</Text>
                <View style={styles.optionalPill}>
                  <Text style={styles.optionalPillText}>OPCIONAL</Text>
                </View>
              </View>
              <Text style={styles.gpsOptionalSub}>
                Compatible con modelos SinoTrack 4G (ST-904L mini, ST-905 y derivados). Si tienes
                un rastreador puedes asociarlo para seguimiento continuo.
              </Text>
              {selectedType === 'person' && (
                <Text style={styles.personGpsEthicsNote}>
                  ⚠️ Uso ético obligatorio: En personas, el GPS solo puede portarse con conocimiento
                  explícito de la persona o bajo representación legal (menor / adulto vulnerable).
                  Está prohibido ocultarlo para vigilancia secreta.
                </Text>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.gpsToggleRow}
            onPress={() => setHasGpsDevice(!hasGpsDevice)}
            activeOpacity={0.8}>
            <Ionicons
              name={hasGpsDevice ? 'checkbox' : 'square-outline'}
              size={22}
              color={hasGpsDevice ? '#FF6500' : '#64748B'}
            />
            <Text style={styles.gpsToggleLabel}>
              {hasGpsDevice
                ? 'GPS activado (ingresa el ID abajo)'
                : 'Quiero vincular mi SinoTrack 4G (ST-904L / ST-905) a este bien'}
            </Text>
          </TouchableOpacity>

          {hasGpsDevice && (
            <View style={styles.gpsInputSection}>
              <Text style={styles.gpsInputLabel}>ID / IMEI del SinoTrack (10 dígitos):</Text>
              <TextInput
                style={styles.gpsInputField}
                placeholder="Ej: 9171234567"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                value={gpsImei}
                onChangeText={setGpsImei}
                maxLength={15}
              />
              <Text style={styles.gpsInputHelp}>
                Viene en la etiqueta del dispositivo. Si aún no te ha llegado el GPS, déjalo sin marcar
                y podrás vincularlo más adelante desde la Bóveda con un solo toque.
              </Text>
            </View>
          )}
        </View>

        {/* Botón Guardar en Bóveda */}
        <TouchableOpacity
          style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={isSubmitting}
          activeOpacity={0.85}>
          {isSubmitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitButtonText}>🔐 Guardar en la Bóveda Segura</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Modal de Declaración Legal y Consentimiento Explícito para Registro de Personas */}
      <Modal
        visible={showPersonConsentModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowPersonConsentModal(false);
          if (!personConsentAccepted || !personConsentBasis) {
            setSelectedType('pet');
          }
        }}>
        <View style={styles.consentModalBackdrop}>
          <View style={styles.consentModalCard}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              <View style={styles.consentModalIconCircle}>
                <Ionicons name="shield-checkmark" size={28} color="#FF6500" />
              </View>
              <Text style={styles.consentModalTitle}>
                Autorización Legal Obligatoria
              </Text>
              <Text style={styles.consentModalIntro}>
                En NOTAPPLONE está <Text style={{ fontWeight: '900', color: '#DC2626' }}>estrictamente prohibido espiar, vigilar o rastrear a personas sin su permiso</Text>.
                Solo puedes registrar a una persona si cumples una de estas 3 condiciones legales:
              </Text>

              {/* Opción 1: Adulto con consentimiento explícito */}
              <TouchableOpacity
                style={[
                  styles.consentOptionCard,
                  personConsentBasis === 'explicit_adult_consent' && styles.consentOptionCardSelected,
                ]}
                onPress={() => setPersonConsentBasis('explicit_adult_consent')}
                activeOpacity={0.85}>
                <Ionicons
                  name={
                    personConsentBasis === 'explicit_adult_consent'
                      ? 'radio-button-on'
                      : 'radio-button-off'
                  }
                  size={20}
                  color={personConsentBasis === 'explicit_adult_consent' ? '#FF6500' : '#94A3B8'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.consentOptionTitle}>Adulto con consentimiento explícito</Text>
                  <Text style={styles.consentOptionSub}>
                    La persona dio su autorización expresa para ser registrada y buscada en caso de emergencia.
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Opción 2: Menor de edad */}
              <TouchableOpacity
                style={[
                  styles.consentOptionCard,
                  personConsentBasis === 'parent_legal_guardian_minor' &&
                    styles.consentOptionCardSelected,
                ]}
                onPress={() => setPersonConsentBasis('parent_legal_guardian_minor')}
                activeOpacity={0.85}>
                <Ionicons
                  name={
                    personConsentBasis === 'parent_legal_guardian_minor'
                      ? 'radio-button-on'
                      : 'radio-button-off'
                  }
                  size={20}
                  color={
                    personConsentBasis === 'parent_legal_guardian_minor' ? '#FF6500' : '#94A3B8'
                  }
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.consentOptionTitle}>
                    Menor de edad (Padre / Madre / Representante)
                  </Text>
                  <Text style={styles.consentOptionSub}>
                    Soy el padre, madre o tutor con patria potestad o custodia legal del menor.
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Opción 3: Adulto mayor o condición médica */}
              <TouchableOpacity
                style={[
                  styles.consentOptionCard,
                  personConsentBasis === 'legal_representative_vulnerable' &&
                    styles.consentOptionCardSelected,
                ]}
                onPress={() => setPersonConsentBasis('legal_representative_vulnerable')}
                activeOpacity={0.85}>
                <Ionicons
                  name={
                    personConsentBasis === 'legal_representative_vulnerable'
                      ? 'radio-button-on'
                      : 'radio-button-off'
                  }
                  size={20}
                  color={
                    personConsentBasis === 'legal_representative_vulnerable'
                      ? '#FF6500'
                      : '#94A3B8'
                  }
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.consentOptionTitle}>
                    Adulto mayor o persona con condición médica
                  </Text>
                  <Text style={styles.consentOptionSub}>
                    Soy el representante legal o cuidador autorizado (ej. Alzheimer, discapacidad o condición cognitiva).
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Checkbox de Declaración Jurada Anti-Stalkerware */}
              <TouchableOpacity
                style={styles.consentCheckboxRow}
                onPress={() => setPersonConsentAccepted(!personConsentAccepted)}
                activeOpacity={0.85}>
                <Ionicons
                  name={personConsentAccepted ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={personConsentAccepted ? '#FF6500' : '#64748B'}
                />
                <Text style={styles.consentCheckboxText}>
                  Declaro bajo mi responsabilidad legal que cuento con autorización explícita o
                  representación legal válida. Entiendo que usar NOTAPPLONE para espiar o seguir a
                  terceros sin permiso está prohibido en los{' '}
                  <Text
                    style={{ color: '#FF6500', fontWeight: '800', textDecorationLine: 'underline' }}
                    onPress={() => Linking.openURL(LEGAL_URLS.termsOfUse)}>
                    Términos de Uso
                  </Text>{' '}
                  y conlleva la suspensión inmediata de la cuenta y reporte a autoridades.
                </Text>
              </TouchableOpacity>

              <View style={styles.consentModalActions}>
                <TouchableOpacity
                  style={styles.consentBtnCancel}
                  onPress={() => {
                    setShowPersonConsentModal(false);
                    setPersonConsentAccepted(false);
                    setPersonConsentBasis(null);
                    setSelectedType('pet');
                  }}
                  activeOpacity={0.85}>
                  <Text style={styles.consentBtnCancelText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.consentBtnConfirm,
                    (!personConsentBasis || !personConsentAccepted) && { opacity: 0.45 },
                  ]}
                  disabled={!personConsentBasis || !personConsentAccepted}
                  onPress={() => {
                    setPersonConsentAcceptedAt(new Date().toISOString());
                    setShowPersonConsentModal(false);
                  }}
                  activeOpacity={0.85}>
                  <Text style={styles.consentBtnConfirmText}>Certifico y Continúo</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal de Cámara en Vivo & Escáner Inteligente de Documentos */}
      <LiveAssetCameraModal
        visible={isCameraModalVisible}
        mode={cameraModalMode}
        expectedIdentifier={identifier}
        assetType={selectedType}
        onCaptureAssetPhoto={handleCaptureAssetPhoto}
        onCaptureDocument={handleCaptureDocument}
        onClose={() => setIsCameraModalVisible(false)}
      />

      {/* Modal de Suscripción NOTAPPLONE Pro (Plan Mensual / Anual) */}
      <ProPaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        limitReason={paywallReason}
        blockedCategory={paywallBlockedCategory}
        usedTotal={userAssets.length}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  backButtonText: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '700',
  },
  vaultPill: {
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  vaultPillText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  mainTitle: {
    color: '#0B192C',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  mainSubtitle: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 4,
    marginBottom: 18,
  },
  sectionLabel: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 10,
    marginTop: 14,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  categoryCard: {
    width: '31%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  categoryCardSelected: {
    borderColor: '#FF6500',
    backgroundColor: '#FFF0E6',
  },
  categoryCardLocked: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.82,
  },
  categoryProBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  categoryProBadgeText: {
    color: '#FF6500',
    fontSize: 8.5,
    fontWeight: '900',
  },
  planQuotaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 8,
  },
  planQuotaBarPro: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  planQuotaTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
  },
  planQuotaSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  planUpgradeChip: {
    backgroundColor: '#FF6500',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  planUpgradeChipText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  categoryEmoji: {
    fontSize: 24,
    marginBottom: 4,
  },
  categoryTitle: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '800',
  },
  categoryTitleSelected: {
    color: '#0B192C',
    fontWeight: '900',
  },
  categorySub: {
    color: '#94A3B8',
    fontSize: 8.5,
    marginTop: 2,
    textAlign: 'center',
  },
  formSection: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderRadius: 24,
    padding: 18,
    gap: 10,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  fieldLabel: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 4,
    marginTop: 4,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    color: '#0B192C',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  textArea: {
    height: 70,
    textAlignVertical: 'top',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 4,
  },
  pillOption: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillOptionActive: {
    backgroundColor: '#0B192C',
    borderColor: '#0B192C',
  },
  pillOptionText: {
    color: '#64748B',
    fontSize: 11.5,
    fontWeight: '700',
  },
  pillOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  highlightFieldBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: 12,
    marginVertical: 4,
  },
  highlightFieldLabel: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  highlightFieldTip: {
    color: '#78350F',
    fontSize: 10.5,
    marginTop: 4,
    lineHeight: 15,
  },
  confidentialBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    padding: 12,
    marginVertical: 6,
  },
  confidentialHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  confidentialIcon: {
    fontSize: 14,
  },
  confidentialTitle: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  confidentialDisclaimer: {
    color: '#991B1B',
    fontSize: 10,
    marginTop: 4,
    lineHeight: 14,
  },
  axleRow: {
    flexDirection: 'row',
    gap: 6,
  },
  axleBtn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center',
  },
  axleBtnActive: {
    backgroundColor: '#0B192C',
    borderColor: '#0B192C',
  },
  axleBtnText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  axleBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  uploadCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderRadius: 24,
    padding: 18,
    marginBottom: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  uploadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  uploadIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadIconBadgeDoc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadIconText: {
    fontSize: 18,
  },
  uploadTextCol: {
    flex: 1,
  },
  uploadTitle: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  uploadSubtitle: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  pickerDualRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pickerDualBtnCamera: {
    flex: 1,
    backgroundColor: '#FFF0E6',
    borderWidth: 1.5,
    borderColor: '#FFD7BE',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pickerDualBtnDocCamera: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  pickerDualBtnCameraText: {
    color: '#FF6500',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  pickerDualBtnDocCameraText: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  pickerDualBtnGallery: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pickerDualBtnDocGallery: {
    borderColor: '#E2E8F0',
  },
  pickerDualBtnGalleryText: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  pickerDualBtnSub: {
    color: '#64748B',
    fontSize: 9.5,
    textAlign: 'center',
  },
  previewButtonsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  actionBtnSmall: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  actionBtnSmallDoc: {
    borderRightColor: '#E2E8F0',
  },
  actionBtnSmallGallery: {
    borderRightWidth: 0,
  },
  actionBtnTextSmall: {
    color: '#FF6500',
    fontSize: 11,
    fontWeight: '800',
  },
  actionBtnTextSmallDoc: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '800',
  },
  actionBtnTextSmallGallery: {
    color: '#0B192C',
    fontSize: 11,
    fontWeight: '700',
  },
  pickerButton: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#FFD7BE',
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerButtonText: {
    color: '#FF6500',
    fontSize: 13,
    fontWeight: '800',
  },
  pickerButtonDoc: {
    borderColor: '#FDE68A',
  },
  pickerButtonDocText: {
    color: '#B45309',
    fontSize: 13,
    fontWeight: '800',
  },
  imagePreviewContainer: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  previewImage: {
    width: '100%',
    height: 180,
  },
  previewImageDoc: {
    width: '100%',
    height: 130,
  },
  changeImageButton: {
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  changeImageText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  gpsOptionalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginTop: 14,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  gpsOptionalHeader: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  gpsOptionalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsOptionalTextCol: {
    flex: 1,
  },
  gpsBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  gpsOptionalTitle: {
    color: '#0B192C',
    fontSize: 13.5,
    fontWeight: '800',
  },
  optionalPill: {
    backgroundColor: '#FFF0E6',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#FFD7BE',
  },
  optionalPillText: {
    color: '#FF6500',
    fontSize: 9,
    fontWeight: '900',
  },
  gpsOptionalSub: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
  },
  gpsToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  gpsToggleLabel: {
    flex: 1,
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '700',
  },
  gpsInputSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  gpsInputLabel: {
    color: '#0B192C',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
  },
  gpsInputField: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    height: 44,
    color: '#0B192C',
    fontSize: 14,
    fontWeight: '700',
  },
  gpsInputHelp: {
    color: '#64748B',
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 5,
  },
  submitButton: {
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
  },

  // 🛡️ Estilos de Seguridad Forense y Anti-Fraude
  highSecurityNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
  },
  highSecurityIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  highSecurityNoticeTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  highSecurityNoticeDesc: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
  },
  btnLiveCameraFull: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B192C',
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  btnLiveScanFull: {
    backgroundColor: '#78350F',
  },
  btnLiveCameraIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FF6500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLiveScanIconWrap: {
    backgroundColor: '#D97706',
  },
  btnLiveCameraFullText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  btnLiveCameraFullSub: {
    color: '#CBD5E1',
    fontSize: 11,
    lineHeight: 14,
  },
  galleryDisabledPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    marginTop: 6,
  },
  galleryDisabledPillText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  forensicBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  forensicBadgeText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '700',
  },
  docVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderTopWidth: 1,
    borderTopColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  docVerifiedText: {
    color: '#059669',
    fontSize: 11.5,
    fontWeight: '800',
  },
  docMismatchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  docMismatchText: {
    color: '#B45309',
    fontSize: 11.5,
    fontWeight: '800',
  },
  docReviewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  docReviewText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  distinctiveMarkTipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#FFD7BE',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  distinctiveMarkTipText: {
    flex: 1,
    color: '#9A3412',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  distinctiveMarkCameraBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#FFD7BE',
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 12,
    marginTop: 10,
  },
  distinctiveMarkCameraBtnTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '800',
  },
  distinctiveMarkCameraBtnSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  distinctiveMarkPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 10,
    marginTop: 10,
  },
  distinctiveMarkThumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  distinctiveMarkPreviewTitle: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '800',
  },
  gallerySectionBox: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 8,
  },
  gallerySectionLabel: {
    color: '#0B192C',
    fontSize: 11.5,
    fontWeight: '800',
  },
  galleryThumbGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  galleryThumbWrap: {
    width: 72,
    height: 72,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  galleryThumbImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  galleryPrimaryTag: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(11, 25, 44, 0.78)',
    paddingVertical: 2,
    alignItems: 'center',
  },
  galleryPrimaryTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  galleryRemoveBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryAddSlotBtn: {
    width: 72,
    height: 72,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FFD7BE',
    borderStyle: 'dashed',
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  galleryAddSlotText: {
    color: '#C2410C',
    fontSize: 9.5,
    fontWeight: '800',
  },
  personConsentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  personConsentBannerOk: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  personConsentBannerWarn: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  personConsentBannerTitle: {
    color: '#0B192C',
    fontSize: 12.5,
    fontWeight: '900',
  },
  personConsentBannerSub: {
    color: '#475569',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  personGpsEthicsNote: {
    color: '#B45309',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    marginTop: 6,
  },
  consentModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 25, 44, 0.65)',
    justifyContent: 'flex-end',
  },
  consentModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '88%',
  },
  consentModalIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFF0E6',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  consentModalTitle: {
    color: '#0B192C',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  consentModalIntro: {
    color: '#475569',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  consentOptionCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 12,
  },
  consentOptionCardSelected: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FF6500',
  },
  consentOptionTitle: {
    color: '#0B192C',
    fontSize: 13,
    fontWeight: '800',
  },
  consentOptionSub: {
    color: '#64748B',
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  consentCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    padding: 12,
  },
  consentCheckboxText: {
    flex: 1,
    color: '#7F1D1D',
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  consentModalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
    paddingBottom: 8,
  },
  consentBtnCancel: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  consentBtnCancelText: {
    color: '#64748B',
    fontSize: 13.5,
    fontWeight: '800',
  },
  consentBtnConfirm: {
    flex: 2,
    backgroundColor: '#0B192C',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  consentBtnConfirmText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
});
