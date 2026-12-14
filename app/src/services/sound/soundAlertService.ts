import {
  getSanketAlertPlugin,
  isNativeAndroidAlertSupported,
} from '../notifications/sanketAlertBridge';
import { notifyOtherSound } from '../../engine/ml/otherSoundBus';
import type {
  PermissionStateValue,
  SoundCategoryId,
  SoundClassifierHook,
  SoundDetectionCallback,
} from '../../types';
import { formatMediaError } from '../permissions/permissionsService';

export interface StartListeningOptions {
  notifTitle?: string;
  notifBody?: string;
  stopLabel?: string;
}

interface ActiveSoundSession {
  stream: MediaStream;
  audioContext: AudioContext;
  rafId: number | null;
  selectedSounds: SoundCategoryId[];
  onDetect: SoundDetectionCallback;
  cleanupClassifier: (() => void) | null;
}

let activeSession: ActiveSoundSession | null = null;
let registeredClassifier: SoundClassifierHook | null = null;
let levelListeners = new Set<(level: number) => void>();
let monitoringListeners = new Set<(monitoring: boolean) => void>();
let monitoringErrorListeners = new Set<(message: string) => void>();

let nativeCleanupHandles: Array<{ remove: () => Promise<void> }> = [];
let nativeOnDetect: SoundDetectionCallback | null = null;

export function registerSoundClassifier(
  classifier: SoundClassifierHook | null,
): void {
  registeredClassifier = classifier;
}

export function isSoundModelConnected(): boolean {
  return isNativeAndroidAlertSupported() || registeredClassifier !== null;
}

export function subscribeAudioLevel(
  listener: (level: number) => void,
): () => void {
  levelListeners.add(listener);
  return () => {
    levelListeners.delete(listener);
  };
}

export function subscribeMonitoringState(
  listener: (monitoring: boolean) => void,
): () => void {
  monitoringListeners.add(listener);
  return () => {
    monitoringListeners.delete(listener);
  };
}

export function subscribeMonitoringError(
  listener: (message: string) => void,
): () => void {
  monitoringErrorListeners.add(listener);
  return () => {
    monitoringErrorListeners.delete(listener);
  };
}

function notifyAudioLevel(level: number): void {
  for (const listener of levelListeners) {
    listener(level);
  }
}

function notifyMonitoringState(monitoring: boolean): void {
  for (const listener of monitoringListeners) {
    listener(monitoring);
  }
}

function notifyMonitoringError(message: string): void {
  for (const listener of monitoringErrorListeners) {
    listener(message);
  }
}

export function isMicrophoneSupported(): boolean {
  return (
    isNativeAndroidAlertSupported() ||
    (typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia))
  );
}

export async function getNativeMicPermissionState(): Promise<PermissionStateValue | null> {
  const plugin = getSanketAlertPlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.getMicPermissionState();
    return res.state;
  } catch {
    return null;
  }
}

export async function isBackgroundMonitoringActive(): Promise<boolean> {
  const plugin = getSanketAlertPlugin();
  if (plugin) {
    try {
      const res = await plugin.isMonitoring();
      return Boolean(res?.monitoring);
    } catch {
      return false;
    }
  }
  return activeSession !== null;
}

export async function requestMicrophonePermission(): Promise<void> {
  const plugin = getSanketAlertPlugin();
  if (plugin) {
    const res = await plugin.requestMicPermission();
    if (!res?.granted) {
      throw new Error('errors.media.micDenied');
    }
    return;
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    throw new Error('errors.media.micUnsupported');
  }
  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: false,
    });
  } catch (err) {
    throw new Error(formatMediaError(err, 'microphone'));
  } finally {
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  }
}

async function clearNativeListeners(): Promise<void> {
  const handles = nativeCleanupHandles;
  nativeCleanupHandles = [];
  await Promise.all(handles.map((h) => h.remove().catch(() => {})));
}

export async function attachNativeAudioListeners(
  onDetect?: SoundDetectionCallback,
): Promise<void> {
  if (onDetect) {
    nativeOnDetect = onDetect;
  }
  const plugin = getSanketAlertPlugin();
  if (!plugin || nativeCleanupHandles.length > 0) return;

  const h1 = await plugin.addListener('audioLevel', (ev) => {
    notifyAudioLevel(typeof ev.level === 'number' ? ev.level : 0);
  });
  const h2 = await plugin.addListener('alertDetected', (ev) => {
    if (nativeOnDetect) {
      nativeOnDetect({
        soundId: ev.soundId,
        confidence: ev.confidence,
        timestamp: ev.timestamp,
        source: 'model',
      });
    }
  });
  const h3 = await plugin.addListener('glassBreakDetected', (ev) => {
    notifyOtherSound({ kind: 'glass-break', confidence: ev.confidence });
  });
  const h4 = await plugin.addListener('monitoringChanged', (ev) => {
    const active = Boolean(ev.monitoring);
    notifyMonitoringState(active);
    if (!active) {
      notifyAudioLevel(0);
    }
  });
  const h5 = await plugin.addListener('monitoringError', (ev) => {
    if (ev?.message) {
      notifyMonitoringError(ev.message);
    }
  });

  nativeCleanupHandles = [h1, h2, h3, h4, h5];
}

/**
 * Integration interface for environmental sound classification:
 * startListening(selectedSounds, onDetect, options)
 * stopListening()
 */
export async function startListening(
  selectedSounds: SoundCategoryId[],
  onDetect: SoundDetectionCallback,
  options: StartListeningOptions = {},
): Promise<void> {
  const plugin = getSanketAlertPlugin();
  if (plugin) {
    await attachNativeAudioListeners(onDetect);
    await plugin.startMonitoring({
      enabledSounds: [...selectedSounds],
      notifTitle: options.notifTitle,
      notifBody: options.notifBody,
      stopLabel: options.stopLabel,
    });
    notifyMonitoringState(true);
    return;
  }

  stopListening();

  if (!isMicrophoneSupported()) {
    throw new Error('errors.media.micUnsupported');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });
  } catch (err) {
    throw new Error(formatMediaError(err, 'microphone'));
  }

  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    for (const track of stream.getTracks()) {
      track.stop();
    }
    throw new Error('errors.media.webAudioUnsupported');
  }

  const audioContext = new AudioCtx();
  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.75;
  source.connect(analyser);

  const timeDomainData = new Uint8Array(analyser.fftSize);

  const session: ActiveSoundSession = {
    stream,
    audioContext,
    rafId: null,
    selectedSounds: [...selectedSounds],
    onDetect,
    cleanupClassifier: null,
  };

  if (registeredClassifier) {
    session.cleanupClassifier = registeredClassifier(
      analyser,
      audioContext.sampleRate,
      session.selectedSounds,
      onDetect,
    );
  }

  const updateMeter = () => {
    if (activeSession !== session) return;
    analyser.getByteTimeDomainData(timeDomainData);
    let sumSquares = 0;
    for (let i = 0; i < timeDomainData.length; i += 1) {
      const normalized = (timeDomainData[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / timeDomainData.length);
    const scaled = Math.min(1, rms * 3.4);
    notifyAudioLevel(scaled);
    session.rafId = window.requestAnimationFrame(updateMeter);
  };

  activeSession = session;
  notifyMonitoringState(true);
  session.rafId = window.requestAnimationFrame(updateMeter);
}

export function stopListening(
  options: { stopBackground?: boolean } = {},
): void {
  const stopBg = options.stopBackground ?? true;
  const plugin = getSanketAlertPlugin();
  if (plugin && stopBg) {
    nativeOnDetect = null;
    void clearNativeListeners();
    void plugin.stopMonitoring().catch(() => {});
    notifyMonitoringState(false);
    notifyAudioLevel(0);
  }

  if (!activeSession) {
    if (!plugin || stopBg) {
      notifyAudioLevel(0);
    }
    return;
  }

  const session = activeSession;
  activeSession = null;

  if (session.rafId !== null) {
    window.cancelAnimationFrame(session.rafId);
  }

  if (session.cleanupClassifier) {
    try {
      session.cleanupClassifier();
    } catch {
      // Ignore cleanup errors from external classifier
    }
  }

  for (const track of session.stream.getTracks()) {
    track.stop();
  }

  void session.audioContext.close().catch(() => {
    // Ignore close errors
  });

  notifyMonitoringState(false);
  notifyAudioLevel(0);
}

export function triggerDemoSoundDetection(
  soundId: SoundCategoryId,
  onDetect?: SoundDetectionCallback,
): void {
  const event = {
    soundId,
    confidence: 0.95,
    timestamp: Date.now(),
    source: 'demo' as const,
  };

  if (onDetect) {
    onDetect(event);
    return;
  }

  if (activeSession) {
    activeSession.onDetect(event);
  }
}
