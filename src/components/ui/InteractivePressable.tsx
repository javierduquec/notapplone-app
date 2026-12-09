import React, { useState, useEffect } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
  StyleSheet,
  View,
} from 'react-native';

/**
 * Curvas Easing de Emil Kowalski
 * - outExpo (0.16, 1, 0.3, 1): Respuesta instantánea que desacelera orgánicamente (curva insignia de Emil).
 * - overshoot (0.34, 1.4, 0.64, 1): Micro-rebote sutil al soltar el toque.
 * - easeIn (0.7, 0, 0.84, 0): Salidas dinámicas controladas.
 */
export const EMIL_EASING = {
  outExpo: Easing.bezier(0.16, 1, 0.3, 1),
  overshoot: Easing.bezier(0.34, 1.4, 0.64, 1),
  easeIn: Easing.bezier(0.7, 0, 0.84, 0),
};

export interface InteractivePressableProps extends PressableProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * Factor de escala al presionar (por defecto 0.96 para botones, 0.98 para tarjetas grandes, 0.92 para botones pequeños)
   */
  activeScale?: number;
  /**
   * Opacidad al presionar (por defecto 0.92)
   */
  activeOpacity?: number;
  /**
   * Desplazamiento sutil en el eje Y al presionar (en px, ej. 1.5 para efecto físico de profundidad)
   */
  activeTranslateY?: number;
  /**
   * Tipo de física para el retorno: 'spring' (física natural de muelle con damping/stiffness) o 'timing' (curva bezier controlada)
   */
  feedbackMode?: 'spring' | 'timing';
  /**
   * Si es true, desactiva la animación
   */
  disableAnimation?: boolean;
}

/**
 * Componente interactivo base con principios de Design Engineering (Emil Kowalski)
 * - Micro-interacción reactiva en menos de 90ms.
 * - Transformaciones en el hilo nativo (GPU/compositor) a 60-120fps.
 * - Física elástica (spring damping) al soltar el dedo.
 */
export const InteractivePressable: React.FC<InteractivePressableProps> = ({
  children,
  style,
  activeScale = 0.96,
  activeOpacity = 0.92,
  activeTranslateY = 1.5,
  feedbackMode = 'spring',
  disableAnimation = false,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}) => {
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(1));
  const [translateYAnim] = useState(() => new Animated.Value(0));

  const handlePressIn = (e: any) => {
    if (disabled || disableAnimation) {
      onPressIn?.(e);
      return;
    }

    // Compresión táctil con curva outExpo de Emil
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: activeScale,
        duration: 85,
        easing: EMIL_EASING.outExpo,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: activeOpacity,
        duration: 85,
        easing: EMIL_EASING.outExpo,
        useNativeDriver: true,
      }),
      Animated.timing(translateYAnim, {
        toValue: activeTranslateY,
        duration: 85,
        easing: EMIL_EASING.outExpo,
        useNativeDriver: true,
      }),
    ]).start();

    onPressIn?.(e);
  };

  const handlePressOut = (e: any) => {
    if (disabled || disableAnimation) {
      onPressOut?.(e);
      return;
    }

    if (feedbackMode === 'spring') {
      // Física de muelle: alta tensión y amortiguación precisa
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 290,
          friction: 13,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 130,
          easing: EMIL_EASING.outExpo,
          useNativeDriver: true,
        }),
        Animated.spring(translateYAnim, {
          toValue: 0,
          tension: 270,
          friction: 14,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 170,
          easing: EMIL_EASING.overshoot,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 130,
          easing: EMIL_EASING.outExpo,
          useNativeDriver: true,
        }),
        Animated.timing(translateYAnim, {
          toValue: 0,
          duration: 170,
          easing: EMIL_EASING.overshoot,
          useNativeDriver: true,
        }),
      ]).start();
    }

    onPressOut?.(e);
  };

  const flattened = (StyleSheet.flatten(style) || {}) as ViewStyle;
  const hasFlex = flattened.flex !== undefined || flattened.flexGrow !== undefined;

  const outerPressableStyle: StyleProp<ViewStyle> = hasFlex
    ? {
        flex: flattened.flex,
        flexGrow: flattened.flexGrow,
        flexShrink: flattened.flexShrink,
        alignSelf: flattened.alignSelf,
      }
    : undefined;

  const innerAnimatedStyle: StyleProp<ViewStyle> = hasFlex
    ? [
        style,
        {
          flex: undefined,
          flexGrow: undefined,
          flexShrink: undefined,
          width: '100%',
        },
      ]
    : style;

  return (
    <Pressable
      style={outerPressableStyle}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      {...props}>
      <Animated.View
        style={[
          innerAnimatedStyle,
          !disableAnimation && {
            transform: [{ scale: scaleAnim }, { translateY: translateYAnim }],
            opacity: opacityAnim,
          },
        ]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

/**
 * Microinteracción: Halo de pulso continuo con amortiguación orgánica
 */
export const PulseBeacon: React.FC<{
  color?: string;
  size?: number;
  glowSize?: number;
}> = ({ color = '#38bdf8', size = 8, glowSize = 22 }) => {
  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [haloScale] = useState(() => new Animated.Value(1));
  const [haloOpacity] = useState(() => new Animated.Value(0.7));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 900,
            easing: EMIL_EASING.outExpo,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 900,
            easing: EMIL_EASING.outExpo,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(haloScale, {
            toValue: 2.2,
            duration: 1800,
            easing: EMIL_EASING.outExpo,
            useNativeDriver: true,
          }),
          Animated.timing(haloScale, {
            toValue: 1,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(haloOpacity, {
            toValue: 0,
            duration: 1800,
            easing: EMIL_EASING.easeIn,
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.7,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    loop.start();
    return () => loop.stop();
  }, [pulseAnim, haloScale, haloOpacity]);

  return (
    <View style={[styles.beaconContainer, { width: glowSize, height: glowSize }]}>
      <Animated.View
        style={[
          styles.beaconHalo,
          {
            backgroundColor: color,
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: haloScale }],
            opacity: haloOpacity,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.beaconDot,
          {
            backgroundColor: color,
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: pulseAnim }],
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  beaconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  beaconHalo: {
    position: 'absolute',
  },
  beaconDot: {
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 3,
  },
});

export default InteractivePressable;
