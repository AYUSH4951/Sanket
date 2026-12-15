import {
  getSanketAlertPlugin,
  isNativeAndroidAlertSupported,
} from './sanketAlertBridge';

export const ALERT_VIBRATION_TIMEOUT_MS = 60_000;
export const GLASS_BREAK_VIBRATION_PATTERN = [450, 150, 450, 150, 450, 150, 450];

let webRepeatTimer: number | null = null;
let webTimeoutTimer: number | null = null;

function clearWebTimers(): void {
  if (typeof window === 'undefined') return;
  if (webRepeatTimer !== null) {
    window.clearInterval(webRepeatTimer);
    webRepeatTimer = null;
  }
  if (webTimeoutTimer !== null) {
    window.clearTimeout(webTimeoutTimer);
    webTimeoutTimer = null;
  }
}

export function isVibrationSupported(): boolean {
  if (isNativeAndroidAlertSupported()) {
    return true;
  }
  return (
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
  );
}

export function triggerVibration(pattern: number | number[]): boolean {
  const arr = Array.isArray(pattern) ? pattern : [pattern];
  const plugin = getSanketAlertPlugin();
  if (plugin) {
    void plugin.vibrateOnce({ pattern: arr }).catch(() => {});
    return true;
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate(arr);
  } catch {
    return false;
  }
}

export function triggerAlertVibration(
  pattern: number | number[],
  timeoutMs: number = ALERT_VIBRATION_TIMEOUT_MS,
): boolean {
  const arr = Array.isArray(pattern) ? pattern : [pattern];
  const plugin = getSanketAlertPlugin();
  if (plugin) {
    void plugin
      .triggerAlertVibration({ pattern: arr, timeoutMs })
      .catch(() => {});
    return true;
  }

  clearWebTimers();
  const ok = triggerVibration(arr);
  if (typeof window !== 'undefined' && ok) {
    const cycleMs = Math.max(
      800,
      arr.reduce((sum, v) => sum + v, 0) + 300,
    );
    webRepeatTimer = window.setInterval(() => {
      try {
        navigator.vibrate(arr);
      } catch {
        // Ignore restricted environments
      }
    }, cycleMs);
    webTimeoutTimer = window.setTimeout(() => {
      stopVibration();
    }, timeoutMs);
  }
  return ok;
}

export function stopVibration(): void {
  clearWebTimers();
  const plugin = getSanketAlertPlugin();
  if (plugin) {
    void plugin.stopVibration().catch(() => {});
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore vibration errors
    }
  }
}

export async function requestAlertNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission !== 'default') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendBrowserAlertNotification(
  title: string,
  body: string,
  tag: string,
): Promise<void> {
  if (isNativeAndroidAlertSupported()) {
    // Native Android alerts are dispatched directly by SoundMonitorService
    return;
  }
  if (
    typeof window === 'undefined' ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, { body, tag, requireInteraction: true });
        return;
      }
    }
    new Notification(title, { body, tag });
  } catch {
    // Ignore browser notification restrictions
  }
}
