export const LOUD_RMS_THRESHOLD = 0.06;
export const SUSTAINED_LOUD_MS = 2500;
export const HIGH_CENTROID_HZ = 1800;
export const NOTICE_COOLDOWN_MS = 5000;

export type SoundBrightness = 'high' | 'normal';

export type OtherSoundNotice =
  | { kind: 'category-off'; soundId: string; label: string }
  | { kind: 'glass-break'; confidence: number }
  | { kind: 'unknown'; brightness: SoundBrightness };

/**
 * Compute normalized RMS [0..1] from AnalyserNode byte time-domain data.
 */
export function computeRmsFromTimeDomain(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const normalized = (bytes[i] - 128) / 128;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / bytes.length);
}

/**
 * Compute spectral centroid (Hz) from AnalyserNode byte frequency data.
 */
export function computeSpectralCentroidHz(
  freqBins: Uint8Array,
  sampleRate: number,
): number {
  if (freqBins.length === 0 || sampleRate <= 0) return 0;
  const nyquist = sampleRate / 2;
  const binHz = nyquist / freqBins.length;

  let weightedSum = 0;
  let totalMag = 0;
  for (let i = 0; i < freqBins.length; i += 1) {
    const mag = freqBins[i];
    if (mag > 0) {
      const freq = (i + 0.5) * binHz;
      weightedSum += freq * mag;
      totalMag += mag;
    }
  }
  return totalMag > 0 ? weightedSum / totalMag : 0;
}

export interface OtherSoundTrackerOptions {
  rmsThreshold?: number;
  sustainedMs?: number;
  highCentroidHz?: number;
  cooldownMs?: number;
  now?: () => number;
}

export interface OtherSoundTracker {
  pushSample: (sample: { rms: number; centroidHz: number; timestamp?: number }) => OtherSoundNotice | null;
  tryCategoryOff: (soundId: string, label: string, timestamp?: number) => OtherSoundNotice | null;
  tryGlassBreak: (confidence: number, timestamp?: number) => OtherSoundNotice | null;
  reset: () => void;
}

export function createOtherSoundTracker(
  options: OtherSoundTrackerOptions = {},
): OtherSoundTracker {
  const rmsThreshold = options.rmsThreshold ?? LOUD_RMS_THRESHOLD;
  const sustainedMs = options.sustainedMs ?? SUSTAINED_LOUD_MS;
  const highCentroidHz = options.highCentroidHz ?? HIGH_CENTROID_HZ;
  const cooldownMs = options.cooldownMs ?? NOTICE_COOLDOWN_MS;
  const now = options.now ?? (() => Date.now());

  let loudSince: number | null = null;
  let lastNoticeAt: number | null = null;
  let lastGlassBreakAt: number | null = null;

  function isOnCooldown(t: number): boolean {
    return lastNoticeAt !== null && t - lastNoticeAt < cooldownMs;
  }

  function pushSample(sample: {
    rms: number;
    centroidHz: number;
    timestamp?: number;
  }): OtherSoundNotice | null {
    const t = sample.timestamp ?? now();

    if (sample.rms < rmsThreshold || isOnCooldown(t)) {
      loudSince = null;
      return null;
    }

    if (loudSince === null) {
      loudSince = t;
      return null;
    }

    if (t - loudSince < sustainedMs) {
      return null;
    }

    lastNoticeAt = t;
    loudSince = null;
    return {
      kind: 'unknown',
      brightness: sample.centroidHz >= highCentroidHz ? 'high' : 'normal',
    };
  }

  function tryCategoryOff(
    soundId: string,
    label: string,
    timestamp?: number,
  ): OtherSoundNotice | null {
    const t = timestamp ?? now();
    if (isOnCooldown(t)) {
      return null;
    }
    lastNoticeAt = t;
    loudSince = null;
    return { kind: 'category-off', soundId, label };
  }

  function tryGlassBreak(
    confidence: number,
    timestamp?: number,
  ): OtherSoundNotice | null {
    const t = timestamp ?? now();
    if (lastGlassBreakAt !== null && t - lastGlassBreakAt < cooldownMs) {
      return null;
    }
    lastGlassBreakAt = t;
    lastNoticeAt = t;
    loudSince = null;
    return { kind: 'glass-break', confidence };
  }

  function reset(): void {
    loudSince = null;
    lastNoticeAt = null;
    lastGlassBreakAt = null;
  }

  return { pushSample, tryCategoryOff, tryGlassBreak, reset };
}
