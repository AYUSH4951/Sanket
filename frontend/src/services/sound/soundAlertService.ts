import type {
  SoundCategoryId,
  SoundClassifierHook,
  SoundDetectionCallback,
} from '../../types';
import { formatMediaError } from '../permissions/permissionsService';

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

export function registerSoundClassifier(
  classifier: SoundClassifierHook | null,
): void {
  registeredClassifier = classifier;
}

export function isSoundModelConnected(): boolean {
  return registeredClassifier !== null;
}

export function subscribeAudioLevel(
  listener: (level: number) => void,
): () => void {
  levelListeners.add(listener);
  return () => {
    levelListeners.delete(listener);
  };
}

function notifyAudioLevel(level: number): void {
  for (const listener of levelListeners) {
    listener(level);
  }
}

export function isMicrophoneSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  );
}

export async function requestMicrophonePermission(): Promise<void> {
  if (!isMicrophoneSupported()) {
    throw new Error('Microphone access is not supported in this browser.');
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

/**
 * Integration interface for environmental sound classification:
 * startListening(selectedSounds, onDetect)
 * stopListening()
 *
 * Captures local microphone audio strictly on-device to measure live ambient
 * level and feed the registered ML classifier when connected.
 */
export async function startListening(
  selectedSounds: SoundCategoryId[],
  onDetect: SoundDetectionCallback,
): Promise<void> {
  stopListening();

  if (!isMicrophoneSupported()) {
    throw new Error('Microphone access is not supported in this browser.');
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
    throw new Error('Web Audio API is not supported in this browser.');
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
  session.rafId = window.requestAnimationFrame(updateMeter);
}

export function stopListening(): void {
  if (!activeSession) {
    notifyAudioLevel(0);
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
