import type { AppSettings } from '../../types';
import { CUSTOM_PHRASES_STORAGE_KEY } from '../phrases/customPhrasesService';

const SETTINGS_STORAGE_KEY = 'sanket.settings.v1';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'en-IN',
  voiceOutput: true,
  vibrationAlerts: true,
  flashAlerts: true,
  autoMonitorAlerts: false,
  enabledSounds: {
    doorbell: true,
    'baby-cry': true,
    'fire-alarm': true,
    'vehicle-horn': true,
  },
};

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      language:
        parsed.language === 'hi-IN' ||
        parsed.language === 'en-US' ||
        parsed.language === 'en-IN'
          ? parsed.language
          : DEFAULT_SETTINGS.language,
      voiceOutput:
        typeof parsed.voiceOutput === 'boolean'
          ? parsed.voiceOutput
          : DEFAULT_SETTINGS.voiceOutput,
      vibrationAlerts:
        typeof parsed.vibrationAlerts === 'boolean'
          ? parsed.vibrationAlerts
          : DEFAULT_SETTINGS.vibrationAlerts,
      flashAlerts:
        typeof parsed.flashAlerts === 'boolean'
          ? parsed.flashAlerts
          : DEFAULT_SETTINGS.flashAlerts,
      autoMonitorAlerts:
        typeof parsed.autoMonitorAlerts === 'boolean'
          ? parsed.autoMonitorAlerts
          : DEFAULT_SETTINGS.autoMonitorAlerts,
      enabledSounds: {
        ...DEFAULT_SETTINGS.enabledSounds,
        ...(parsed.enabledSounds ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function clearCachedAppData(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
      window.localStorage.removeItem(CUSTOM_PHRASES_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {
      // Ignore cache API errors
    }
  }
}

export function isServiceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isServiceWorkerSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });
    return registration;
  } catch {
    return null;
  }
}

export async function getCacheCount(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  try {
    const names = await caches.keys();
    let total = 0;
    for (const name of names) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      total += requests.length;
    }
    return total;
  } catch {
    return 0;
  }
}
