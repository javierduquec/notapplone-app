import React, { useEffect } from 'react';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthStore } from '@/services/auth-store';

/**
 * Ruta de retorno para OAuth (Google / Apple): notapplone:///auth/callback
 * Evita la pantalla "Unmatched Route" y redirige limpiamente al Dashboard.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => {
      if (AuthStore.isLoggedIn()) {
        router.replace('/dashboard' as any);
      } else {
        router.replace('/welcome' as any);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#FF6500" />
      <Text style={styles.text}>Completando inicio de sesión seguro...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  text: {
    color: '#0B192C',
    fontSize: 15,
    fontWeight: '700',
  },
});
