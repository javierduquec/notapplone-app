import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { Platform, Vibration } from 'react-native';
import { supabase } from '@/lib/supabase';

// Configura el comportamiento cuando la app está abierta en primer plano
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let isInitialized = false;
let cachedExpoPushToken: string | null = null;
let lastLocationSyncMs = 0;

export const NotificationService = {
  async init(): Promise<boolean> {
    if (isInitialized) return true;
    try {
      if (Platform.OS === 'android') {
        try {
          // Canal de máxima prioridad para Android (sonido, vibración y heads-up banner)
          await Notifications.setNotificationChannelAsync('emergency_alerts', {
            name: 'Alertas de Emergencia NOTAPPLONE',
            description: 'Notificaciones críticas inmediatas de mascotas y vehículos extraviados',
            importance: AndroidImportance.MAX,
            vibrationPattern: [0, 500, 250, 500, 250, 500],
            lightColor: '#FF6500',
            sound: 'default',
            enableLights: true,
            enableVibrate: true,
            bypassDnd: true,
            showBadge: true,
          });
        } catch {
          // En Expo Go Android SDK 53+ la creación de canales puede rechazarse; continuamos igual
        }
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      isInitialized = finalStatus === 'granted';
      return isInitialized;
    } catch (err) {
      console.warn('Error inicializando NotificationService:', err);
      return false;
    }
  },

  triggerEmergencyVibration() {
    try {
      // Patrón de alerta vecinal: 3 pulsaciones intensas
      Vibration.vibrate([0, 500, 200, 500, 200, 700]);
    } catch {}
  },

  stopVibration() {
    try {
      Vibration.cancel();
    } catch {}
  },

  async triggerEmergencyNotification(
    title: string,
    body: string,
    alertId: string,
    photoUri?: string
  ) {
    try {
      // 1. Vibración háptica en el dispositivo
      this.triggerEmergencyVibration();

      // 2. Notificación en barra de estado con sonido
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `🚨 ¡ALERTA VECINAL NOTAPPLONE!`,
          body: `${title} • ${body}`,
          sound: 'default',
          vibrate: [0, 500, 250, 500, 250, 500],
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { alertId, photoUri },
          color: '#FF6500',
        },
        trigger: null,
      });
    } catch (err) {
      console.warn('Error enviando notificación de emergencia:', err);
    }
  },

  async triggerSightingNotification(
    alertTitle: string,
    reporterName: string,
    alertId: string,
    sightingId: string
  ) {
    try {
      this.triggerEmergencyVibration();

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `👁️ ¡Nuevo Avistamiento de ${alertTitle}!`,
          body: `${reporterName} envió una foto con GPS. Toca para verificar y actualizar la ubicación en el mapa.`,
          sound: 'default',
          vibrate: [0, 400, 200, 400],
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { alertId, sightingId, type: 'sighting' },
          color: '#16A34A',
        },
        trigger: null,
      });
    } catch (err) {
      console.warn('Error enviando notificación de avistamiento:', err);
    }
  },

  // 📲 Registra el ExpoPushToken real del dispositivo (FCM Android / APNs iOS) en Supabase
  async registerAndSyncPushToken(userId: string, userName?: string): Promise<string | null> {
    if (!userId || Platform.OS === 'web') return null;
    try {
      const granted = await this.init();
      if (!granted) return null;
      if (!Device.isDevice) return null;

      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ||
        Constants.easConfig?.projectId ||
        '68ba136c-d157-41c3-a6eb-2d203a851ef4';

      const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
      const expoPushToken = tokenResponse?.data;
      if (!expoPushToken) return null;

      cachedExpoPushToken = expoPushToken;

      // Intentar obtener última posición GPS conocida sin bloquear el arranque
      let lastLatitude: number | null = null;
      let lastLongitude: number | null = null;
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const lastPos = await Location.getLastKnownPositionAsync();
          if (lastPos?.coords) {
            lastLatitude = lastPos.coords.latitude;
            lastLongitude = lastPos.coords.longitude;
          }
        }
      } catch {
        // Opcional: si no hay ubicación aún, el token igual queda registrado
      }

      const { error } = await supabase.from('notapplone_push_tokens').upsert(
        {
          expo_push_token: expoPushToken,
          user_id: userId,
          user_name: userName || 'Vecino NOTAPPLONE',
          platform: Platform.OS,
          last_latitude: lastLatitude,
          last_longitude: lastLongitude,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'expo_push_token' }
      );

      if (error) {
        console.warn('[NotificationService] Error guardando ExpoPushToken:', error.message);
      }

      return expoPushToken;
    } catch (err) {
      console.warn('[NotificationService] No se pudo obtener ExpoPushToken:', err);
      return null;
    }
  },

  // 📍 Actualiza la última ubicación del dispositivo en notapplone_push_tokens (máx. cada 2 min)
  async updateUserPushLocation(latitude: number, longitude: number): Promise<void> {
    if (!cachedExpoPushToken) return;
    const now = Date.now();
    if (now - lastLocationSyncMs < 120000) return;
    lastLocationSyncMs = now;

    try {
      await supabase
        .from('notapplone_push_tokens')
        .update({
          last_latitude: latitude,
          last_longitude: longitude,
          updated_at: new Date().toISOString(),
        })
        .eq('expo_push_token', cachedExpoPushToken);
    } catch {
      // Silencioso en caso de modo offline
    }
  },
};

