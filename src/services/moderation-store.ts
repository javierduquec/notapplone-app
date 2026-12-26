import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

const BLOCKED_USERS_STORAGE_KEY = '@notapplone_blocked_users_v1';

type Listener = () => void;
const listeners = new Set<Listener>();

let blockedUserIds: string[] = [];
let initialized = false;

function notify() {
  listeners.forEach((l) => l());
}

function persistLocal() {
  AsyncStorage.setItem(BLOCKED_USERS_STORAGE_KEY, JSON.stringify(blockedUserIds)).catch(() => {});
}

export const ModerationStore = {
  async init(currentUserId?: string): Promise<void> {
    if (!initialized) {
      initialized = true;
      try {
        const raw = await AsyncStorage.getItem(BLOCKED_USERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            blockedUserIds = parsed.filter((id) => typeof id === 'string');
            notify();
          }
        }
      } catch {
        // fallback silencioso
      }
    }

    if (currentUserId) {
      try {
        const { data, error } = await supabase
          .from('notapplone_user_blocks')
          .select('blocked_user_id')
          .eq('blocker_id', currentUserId);

        if (!error && Array.isArray(data)) {
          const merged = new Set(blockedUserIds);
          data.forEach((row: { blocked_user_id: string }) => {
            if (row.blocked_user_id) merged.add(row.blocked_user_id);
          });
          blockedUserIds = Array.from(merged);
          persistLocal();
          notify();
        }
      } catch {
        // tabla opcional en modo offline
      }
    }
  },

  getBlockedUserIds(): string[] {
    return blockedUserIds;
  },

  isUserBlocked(userId?: string): boolean {
    if (!userId) return false;
    return blockedUserIds.includes(userId);
  },

  async blockUser(blockerId: string, blockedUserId: string): Promise<void> {
    if (!blockedUserId || blockerId === blockedUserId) return;
    if (!blockedUserIds.includes(blockedUserId)) {
      blockedUserIds = [...blockedUserIds, blockedUserId];
      persistLocal();
      notify();
    }

    try {
      await supabase.from('notapplone_user_blocks').upsert(
        {
          blocker_id: blockerId,
          blocked_user_id: blockedUserId,
        },
        { onConflict: 'blocker_id,blocked_user_id' }
      );
    } catch {
      // persistido localmente igualmente
    }
  },

  async reportContent(params: {
    reporterId: string;
    reportedUserId?: string;
    targetType: 'alert' | 'sighting' | 'user';
    targetId: string;
    reason: string;
    details?: string;
  }): Promise<boolean> {
    try {
      const { error } = await supabase.from('notapplone_content_reports').insert({
        reporter_id: params.reporterId,
        reported_user_id: params.reportedUserId || null,
        target_type: params.targetType,
        target_id: params.targetId,
        reason: params.reason,
        details: params.details || null,
      });
      return !error;
    } catch {
      return false;
    }
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
