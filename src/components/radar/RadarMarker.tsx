import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AlertItem } from '@/types/radar';

interface RadarMarkerProps {
  alert: AlertItem;
  isSelected?: boolean;
}

export const RadarMarker: React.FC<RadarMarkerProps> = ({ alert, isSelected }) => {
  const isPet = alert.type === 'pet';

  return (
    <View style={styles.container}>
      {/* Etiqueta superior del punto de extravío y usuario */}
      <View style={[styles.topLabel, isSelected && styles.topLabelSelected]}>
        <Text style={styles.topLabelType}>
          {isPet ? '🐕 MASCOTA PERDIDA' : '🚗 VEHÍCULO EXTRAVIADO'}
        </Text>
        {alert.reportedBy ? (
          <Text style={styles.topLabelUser} numberOfLines={1}>
            👤 {alert.reportedBy}
          </Text>
        ) : null}
      </View>

      {/* Halo de pulso exterior */}
      <View style={[styles.pulseRing, isSelected && styles.pulseRingSelected]} />

      {/* Pin central táctico */}
      <View style={[styles.pinBody, isSelected && styles.pinBodySelected]}>
        <Text style={styles.pinIcon}>{isPet ? '🐕' : '🚗'}</Text>
      </View>

      {/* Badge de radio de búsqueda */}
      <View style={styles.badge}>
        <Text style={styles.badgeText}>RADIO 1 KM</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 140,
    height: 105,
  },
  topLabel: {
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 4,
    alignItems: 'center',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
    maxWidth: 130,
  },
  topLabelSelected: {
    borderColor: '#ffffff',
    backgroundColor: '#b91c1c',
  },
  topLabelType: {
    color: '#ffffff',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  topLabelUser: {
    color: '#cbd5e1',
    fontSize: 7.5,
    fontWeight: '600',
  },
  pulseRing: {
    position: 'absolute',
    top: 36,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.6)',
  },
  pulseRingSelected: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderColor: '#ef4444',
    backgroundColor: 'rgba(239, 68, 68, 0.4)',
  },
  pinBody: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
  },
  pinBodySelected: {
    backgroundColor: '#b91c1c',
    transform: [{ scale: 1.15 }],
  },
  pinIcon: {
    fontSize: 18,
  },
  badge: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ef4444',
    marginTop: 4,
  },
  badgeText: {
    color: '#f87171',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
