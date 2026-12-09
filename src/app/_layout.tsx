import React, { useEffect, useSyncExternalStore } from 'react';
import { Stack, DefaultTheme, ThemeProvider, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EmergencyBroadcastModal } from '@/components/radar/EmergencyBroadcastModal';
import { EmergencyBroadcastStore } from '@/services/emergency-broadcast-store';
import { NotificationService } from '@/services/notification-service';
import { AuthStore } from '@/services/auth-store';
import { VaultStore } from '@/services/vault-store';

export default function RootLayout() {
  const router = useRouter();
  const emergencyState = useSyncExternalStore(
    EmergencyBroadcastStore.subscribe,
    EmergencyBroadcastStore.getSnapshot
  );

  useEffect(() => {
    // Inicializar canal de notificaciones, restaurar sesión/perfil y bóveda personal
    NotificationService.init();
    AuthStore.init().then(() => {
      const user = AuthStore.getCurrentUser();
      VaultStore.init(user?.id);
    });
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={DefaultTheme}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#F8FAFC' },
            animation: 'fade',
          }}>
          <Stack.Screen
            name="index"
            options={{
              title: 'Carga • NOTAPPLONE',
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="welcome"
            options={{
              title: 'Inicio • NOTAPPLONE',
              headerShown: false,
              animation: 'fade',
            }}
          />
          <Stack.Screen
            name="dashboard"
            options={{
              title: 'Panel Ciudadano • NOTAPPLONE',
              headerShown: false,
              animation: 'fade',
            }}
          />
          <Stack.Screen
            name="radar"
            options={{
              title: 'Radar Hiperlocal • NOTAPPLONE',
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="camara"
            options={{
              title: 'Avistamiento • NOTAPPLONE',
              headerShown: false,
              presentation: 'fullScreenModal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="(auth)/registro"
            options={{
              title: 'Registro Ciudadano • NOTAPPLONE',
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="(tabs)/boveda"
            options={{
              title: 'Bóveda de Bienes • NOTAPPLONE',
              headerShown: false,
              animation: 'fade',
            }}
          />
          <Stack.Screen
            name="(tabs)/mapa"
            options={{
              title: 'Mapa • NOTAPPLONE',
              headerShown: false,
              animation: 'fade',
            }}
          />
          <Stack.Screen
            name="completar-perfil"
            options={{
              title: 'Completar Perfil • NOTAPPLONE',
              headerShown: false,
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="registrar-objeto"
            options={{
              title: 'Registrar Pertenencia • NOTAPPLONE',
              headerShown: false,
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="(admin)/dashboard"
            options={{
              title: 'Panel Moderador • NOTAPPLONE',
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
        </Stack>

        {/* Modal de Alerta de Emergencia Inmediata (Parpadeo, Foto, Datos y Acciones) */}
        <EmergencyBroadcastModal
          visible={emergencyState.isVisible}
          alert={emergencyState.activeAlert}
          onDismiss={EmergencyBroadcastStore.dismiss}
          onViewOnMap={(alert) => {
            EmergencyBroadcastStore.dismiss();
            router.push({
              pathname: '/radar',
              params: { focusAlertId: alert.id },
            });
          }}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
