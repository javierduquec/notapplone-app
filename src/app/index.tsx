import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Animated,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AuthStore } from '@/services/auth-store';
import { InteractivePressable, EMIL_EASING } from '@/components/ui/InteractivePressable';

const { width } = Dimensions.get('window');

export default function SplashScreen() {
  const router = useRouter();

  // Animaciones basadas en principios de Emil Kowalski
  const [logoScale] = useState(() => new Animated.Value(0.7));
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [haloScale] = useState(() => new Animated.Value(0.9));
  const [haloOpacity] = useState(() => new Animated.Value(0.5));
  const [contentTranslateY] = useState(() => new Animated.Value(24));
  const [progressWidth] = useState(() => new Animated.Value(0));

  const [loadingStep, setLoadingStep] = useState('Iniciando red vecinal NOTAPPLONE...');

  useEffect(() => {
    // 1. Entrada suave y reactiva del logo
    Animated.parallel([
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 900,
        easing: EMIL_EASING.outExpo,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 700,
        easing: EMIL_EASING.outExpo,
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslateY, {
        toValue: 0,
        duration: 850,
        easing: EMIL_EASING.outExpo,
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Halo respiratorio continuo de protección
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 1.4,
            duration: 1400,
            easing: EMIL_EASING.outExpo,
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.08,
            duration: 1400,
            easing: EMIL_EASING.easeIn,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 0.95,
            duration: 0,
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.5,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    haloLoop.start();

    // 3. Barra de progreso dinámica
    Animated.timing(progressWidth, {
      toValue: 1,
      duration: 1800,
      easing: EMIL_EASING.outExpo,
      useNativeDriver: false,
    }).start();

    // Textos de estado dinámicos
    const timer1 = setTimeout(() => {
      setLoadingStep('Verificando credenciales ciudadanas...');
    }, 600);

    const timer2 = setTimeout(() => {
      setLoadingStep('Sincronizando cuadrantes hiperlocales de 1.0 km...');
    }, 1200);

    // 4. Decisión de navegación automática según estado de sesión
    const navTimer = setTimeout(() => {
      const loggedIn = AuthStore.isLoggedIn();
      if (loggedIn) {
        router.replace('/dashboard' as any);
      } else {
        router.replace('/welcome' as any);
      }
    }, 1900);

    return () => {
      haloLoop.stop();
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(navTimer);
    };
  }, [
    logoScale,
    logoOpacity,
    haloScale,
    haloOpacity,
    contentTranslateY,
    progressWidth,
    router,
  ]);

  const handleManualSkip = () => {
    const loggedIn = AuthStore.isLoggedIn();
    if (loggedIn) {
      router.replace('/dashboard' as any);
    } else {
      router.replace('/welcome' as any);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Fondo estético con sutil glow ambiental */}
      <View style={styles.backgroundGlow} />

      {/* Contenedor Central del Logo y Animación */}
      <View style={styles.centerSection}>
        <View style={styles.logoWrapper}>
          {/* Halo expansivo cálido */}
          <Animated.View
            style={[
              styles.radarHaloRing,
              {
                transform: [{ scale: haloScale }],
                opacity: haloOpacity,
              },
            ]}
          />

          {/* Logo oficial NOTAPPLONE */}
          <Animated.View
            style={[
              styles.logoBox,
              {
                transform: [{ scale: logoScale }],
                opacity: logoOpacity,
              },
            ]}>
            <Image
              source={require('../../assets/images/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </Animated.View>
        </View>

        {/* Tipografía y Marca con animación ascendente */}
        <Animated.View
          style={[
            styles.brandingBox,
            {
              transform: [{ translateY: contentTranslateY }],
              opacity: logoOpacity,
            },
          ]}>
          <View style={styles.badgeRow}>
            <View style={styles.liveDot} />
            <Text style={styles.badgeText}>SISTEMA DE SEGURIDAD VECINAL</Text>
          </View>

          <Text style={styles.appTitle}>NOTAPPLONE</Text>
          <Text style={styles.appSubtitle}>
            Red comunitaria de alerta inmediata en radio de 1.0 km ante robos y extravíos.
          </Text>

          {/* Barra de progreso de carga */}
          <View style={styles.progressBarTrack}>
            <Animated.View
              style={[
                styles.progressBarFill,
                {
                  width: progressWidth.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>

          {/* Estado de conexión */}
          <View style={styles.statusRow}>
            <Ionicons name="shield-checkmark" size={14} color="#FF6500" />
            <Text style={styles.statusText}>{loadingStep}</Text>
          </View>
        </Animated.View>
      </View>

      {/* Pie con botón de acceso rápido */}
      <View style={styles.footerSection}>
        <InteractivePressable
          style={styles.skipBtn}
          onPress={handleManualSkip}
          activeScale={0.95}
          activeTranslateY={2}
          feedbackMode="spring">
          <Text style={styles.skipBtnText}>Entrar a NOTAPPLONE ➔</Text>
        </InteractivePressable>
        <Text style={styles.versionText}>NOTAPPLONE v1.0 • Comunidad hiperlocal protegida</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 18,
  },
  backgroundGlow: {
    position: 'absolute',
    top: '22%',
    left: '10%',
    width: width * 0.8,
    height: width * 0.8,
    borderRadius: (width * 0.8) / 2,
    backgroundColor: 'rgba(255, 101, 0, 0.04)',
  },
  centerSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrapper: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 28,
  },
  radarHaloRing: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 2,
    borderColor: '#FFD7BE',
    backgroundColor: 'rgba(255, 101, 0, 0.08)',
  },
  logoBox: {
    width: 110,
    height: 110,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  logoImage: {
    width: 86,
    height: 86,
  },
  brandingBox: {
    alignItems: 'center',
    width: '100%',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0E6',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFD7BE',
    marginBottom: 12,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF6500',
  },
  badgeText: {
    color: '#FF6500',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  appTitle: {
    color: '#0B192C',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  appSubtitle: {
    color: '#64748B',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 16,
  },
  progressBarTrack: {
    width: 180,
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 26,
    marginBottom: 12,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#FF6500',
    borderRadius: 999,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    color: '#64748B',
    fontSize: 11.5,
    fontWeight: '600',
  },
  footerSection: {
    alignItems: 'center',
    paddingBottom: 12,
  },
  skipBtn: {
    backgroundColor: '#0B192C',
    paddingVertical: 13,
    paddingHorizontal: 26,
    borderRadius: 999,
    marginBottom: 12,
    shadowColor: '#0B192C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  skipBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  versionText: {
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
  },
});
