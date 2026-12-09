import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface UserLocationMarkerProps {
  label?: string;
}

export const UserLocationMarker: React.FC<UserLocationMarkerProps> = ({
  label = 'TÚ ESTÁS AQUÍ',
}) => {
  return (
    <View style={styles.container}>
      {/* Halo de pulso del radar del usuario */}
      <View style={styles.pulseRing} />
      <View style={styles.pulseRingInner} />

      {/* Punto central del usuario */}
      <View style={styles.centerDot}>
        <Text style={styles.icon}>📍</Text>
      </View>

      {/* Etiqueta flotante identificadora */}
      <View style={styles.labelBadge}>
        <View style={styles.liveIndicator} />
        <Text style={styles.labelText}>{label}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 120,
    height: 90,
  },
  pulseRing: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.5)',
  },
  pulseRingInner: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(14, 165, 233, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.8)',
  },
  centerDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#0284c7',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 8,
  },
  icon: {
    fontSize: 14,
  },
  labelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderWidth: 1,
    borderColor: '#38bdf8',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 6,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  liveIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#38bdf8',
  },
  labelText: {
    color: '#e0f2fe',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
