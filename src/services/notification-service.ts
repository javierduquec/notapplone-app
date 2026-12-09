import * as Notifications from 'expo-notifications';
import { Platform, Vibration } from 'react-native';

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

export const NotificationService = {
  async init(): Promise<boolean> {
    if (isInitialized) return true;
    try {
      if (Platform.OS === 'android') {
        // Canal de máxima prioridad para Android (sonido, vibración y heads-up banner)
        await Notifications.setNotificationChannelAsync('emergency_alerts', {
          name: 'Alertas de Emergencia NOTAPPLONE',
          description: 'Notificaciones críticas inmediatas de mascotas y vehículos extraviados',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 500, 250, 500, 250, 500],
          lightColor: '#FF6500',
          sound: 'default',
          enableLights: true,
          enableVibrate: true,
          bypassDnd: true,
          showBadge: true,
        });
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
        trigger: null, // Inmediata
      });
    } catch (err) {
      console.warn('Error enviando notificación de emergencia:', err);
    }
  },
};

