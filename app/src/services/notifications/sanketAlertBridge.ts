import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SoundCategoryId } from '../../types';

export interface NativePendingAlert {
  hasAlert: boolean;
  soundId?: SoundCategoryId;
  confidence?: number;
  timestamp?: number;
  vibrating?: boolean;
}

export interface SanketAlertPlugin {
  requestMicPermission(): Promise<{ granted: boolean }>;
  getMicPermissionState(): Promise<{ state: 'granted' | 'denied' | 'prompt' }>;
  startMonitoring(options: {
    enabledSounds: SoundCategoryId[];
    notifTitle?: string;
    notifBody?: string;
    stopLabel?: string;
  }): Promise<{ started: boolean }>;
  stopMonitoring(): Promise<{ stopped: boolean }>;
  isMonitoring(): Promise<{ monitoring: boolean }>;
  updateEnabledSounds(options: {
    enabledSounds: SoundCategoryId[];
  }): Promise<{ ok: boolean }>;
  consumePendingAlert(): Promise<NativePendingAlert>;
  triggerAlertVibration(options: {
    pattern: number[];
    timeoutMs: number;
  }): Promise<{ ok: boolean }>;
  vibrateOnce(options: { pattern: number[] }): Promise<{ ok: boolean }>;
  stopVibration(): Promise<{ ok: boolean }>;
  isAlertVibrating(): Promise<{ vibrating: boolean }>;
  addListener(
    eventName: 'audioLevel',
    listenerFunc: (event: { level: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'alertDetected',
    listenerFunc: (event: {
      soundId: SoundCategoryId;
      confidence: number;
      timestamp: number;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'alertDismissed',
    listenerFunc: () => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'glassBreakDetected',
    listenerFunc: (event: {
      soundId: 'glass-break';
      confidence: number;
      timestamp: number;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'monitoringChanged',
    listenerFunc: (event: { monitoring: boolean }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'monitoringError',
    listenerFunc: (event: { message: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const SanketAlertNative = registerPlugin<SanketAlertPlugin>('SanketAlert');

export function isNativeAndroidAlertSupported(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getSanketAlertPlugin(): SanketAlertPlugin | null {
  return isNativeAndroidAlertSupported() ? SanketAlertNative : null;
}
