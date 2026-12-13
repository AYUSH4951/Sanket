import { describe, it, expect } from 'vitest';
import {
  HIGH_CENTROID_HZ,
  NOTICE_COOLDOWN_MS,
  SUSTAINED_LOUD_MS,
  computeRmsFromTimeDomain,
  computeSpectralCentroidHz,
  createOtherSoundTracker,
} from '../ml/otherSoundMonitor.ts';

describe('ml/otherSoundMonitor', () => {
  it('computes RMS and spectral centroid from analyser byte arrays', () => {
    const silence = new Uint8Array(64).fill(128);
    expect(computeRmsFromTimeDomain(silence)).toBe(0);

    const loud = new Uint8Array(64).fill(192); // (192-128)/128 = 0.5
    expect(computeRmsFromTimeDomain(loud)).toBeCloseTo(0.5, 5);

    const highBins = new Uint8Array(128).fill(0);
    highBins[100] = 200; // high frequency bin
    expect(computeSpectralCentroidHz(highBins, 48000)).toBeGreaterThan(HIGH_CENTROID_HZ);

    const lowBins = new Uint8Array(128).fill(0);
    lowBins[2] = 200; // low frequency bin
    expect(computeSpectralCentroidHz(lowBins, 48000)).toBeLessThan(HIGH_CENTROID_HZ);
  });

  it('requires sustained loudness >= 300ms and resets on quiet drop', () => {
    let t = 1000;
    const tracker = createOtherSoundTracker({
      rmsThreshold: 0.1,
      sustainedMs: SUSTAINED_LOUD_MS,
      cooldownMs: NOTICE_COOLDOWN_MS,
      now: () => t,
    });

    expect(tracker.pushSample({ rms: 0.2, centroidHz: 2500 })).toBeNull();
    t = 1100; // 100ms < 200ms
    expect(tracker.pushSample({ rms: 0.2, centroidHz: 2500 })).toBeNull();

    // Drops below threshold -> resets timer
    t = 1250;
    expect(tracker.pushSample({ rms: 0.02, centroidHz: 2500 })).toBeNull();

    t = 1300;
    expect(tracker.pushSample({ rms: 0.2, centroidHz: 2500 })).toBeNull();
    t = 1600; // 300ms sustained
    expect(tracker.pushSample({ rms: 0.2, centroidHz: 2500 })).toEqual({
      kind: 'unknown',
      brightness: 'high',
    });
  });

  it('enforces 4s cooldown between unknown and category-off notices', () => {
    let t = 1000;
    const tracker = createOtherSoundTracker({ now: () => t });

    expect(tracker.tryCategoryOff('doorbell', 'Doorbell')).toEqual({
      kind: 'category-off',
      soundId: 'doorbell',
      label: 'Doorbell',
    });

    // Within 4s cooldown -> suppressed
    t = 3000;
    expect(tracker.tryCategoryOff('doorbell', 'Doorbell')).toBeNull();
    expect(tracker.pushSample({ rms: 0.3, centroidHz: 500 })).toBeNull();

    // After 4s cooldown -> unknown normal sound fires after 300ms sustained
    t = 5000;
    expect(tracker.pushSample({ rms: 0.3, centroidHz: 500 })).toBeNull();
    t = 5300;
    expect(tracker.pushSample({ rms: 0.3, centroidHz: 500 })).toEqual({
      kind: 'unknown',
      brightness: 'normal',
    });
  });
});
