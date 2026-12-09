import { AlertItem } from '@/types/radar';
import { NotificationService } from './notification-service';

export interface EmergencyBroadcastState {
  activeAlert: AlertItem | null;
  isVisible: boolean;
}

type Listener = () => void;

let state: EmergencyBroadcastState = {
  activeAlert: null,
  isVisible: false,
};

const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export const EmergencyBroadcastStore = {
  getSnapshot(): EmergencyBroadcastState {
    return state;
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  // Dispara una alerta de emergencia en pantalla completa con sonido y vibración
  triggerIncomingAlert(alert: AlertItem) {
    state = {
      activeAlert: alert,
      isVisible: true,
    };
    notify();

    // 1. Notificación del sistema y vibración
    NotificationService.triggerEmergencyNotification(
      alert.title,
      alert.description || 'Nuevo objeto o mascota perdida reportada a menos de 1 km.',
      alert.id,
      alert.photoUri
    );
  },

  // Cierra el modal de emergencia y detiene la vibración
  dismiss() {
    state = {
      ...state,
      isVisible: false,
    };
    notify();
    NotificationService.stopVibration();
  },
};

