import { Platform } from 'react-native';

/** Lightweight, safe iOS/Android haptic feedback helpers (no-op on web/tests). */
function getHaptics(): typeof import('expo-haptics') | null {
  if (!Platform || Platform.OS === 'web') return null;
  try {
    return require('expo-haptics') as typeof import('expo-haptics');
  } catch {
    return null;
  }
}

export function hapticSelection(): void {
  const h = getHaptics();
  if (h?.selectionAsync) void h.selectionAsync().catch(() => {});
}

export function hapticLight(): void {
  const h = getHaptics();
  if (h?.impactAsync && h.ImpactFeedbackStyle) {
    void h.impactAsync(h.ImpactFeedbackStyle.Light).catch(() => {});
  }
}

export function hapticSuccess(): void {
  const h = getHaptics();
  if (h?.notificationAsync && h.NotificationFeedbackType) {
    void h.notificationAsync(h.NotificationFeedbackType.Success).catch(() => {});
  }
}

export function hapticWarning(): void {
  const h = getHaptics();
  if (h?.notificationAsync && h.NotificationFeedbackType) {
    void h.notificationAsync(h.NotificationFeedbackType.Warning).catch(() => {});
  }
}
