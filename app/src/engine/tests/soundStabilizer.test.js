import { describe, it, expect } from 'vitest';
import { createSoundStabilizer } from '../ml/soundStabilizer.js';

describe('ml/soundStabilizer', () => {
  it('requires consecutive windows above threshold and emits SoundDetectionEvent', () => {
    let time = 1000;
    const stab = createSoundStabilizer({
      minConfidence: 0.6,
      consecutive: 2,
      cooldownMs: 3000,
      now: () => time,
      selectedSounds: ['doorbell', 'fire-alarm'],
    });

    expect(stab.push({ soundId: 'doorbell', confidence: 0.5 })).toBeNull();
    expect(stab.push({ soundId: 'doorbell', confidence: 0.8 })).toBeNull();
    expect(stab.push({ soundId: 'doorbell', confidence: 0.82 })).toEqual({
      soundId: 'doorbell',
      confidence: 0.82,
      timestamp: 1000,
      source: 'model',
    });

    // Cooldown suppresses immediate repeat
    time = 2000;
    expect(stab.push({ soundId: 'doorbell', confidence: 0.9 })).toBeNull();
    expect(stab.push({ soundId: 'doorbell', confidence: 0.9 })).toBeNull();

    // Accepted again after cooldown
    time = 4500;
    expect(stab.push({ soundId: 'doorbell', confidence: 0.9 })).toEqual({
      soundId: 'doorbell',
      confidence: 0.9,
      timestamp: 4500,
      source: 'model',
    });
  });

  it('ignores sounds not in selectedSounds', () => {
    const stab = createSoundStabilizer({
      minConfidence: 0.5,
      consecutive: 1,
      selectedSounds: ['fire-alarm'],
    });

    expect(stab.push({ soundId: 'doorbell', confidence: 0.95 })).toBeNull();
    expect(stab.push({ soundId: 'fire-alarm', confidence: 0.9 })).toMatchObject({
      soundId: 'fire-alarm',
      confidence: 0.9,
      source: 'model',
    });
  });

  it('requires ~2.9s (5 consecutive windows) for baby-cry and fire-alarm, and 2 windows for doorbell/horn', () => {
    let time = 1000;
    const stab = createSoundStabilizer({ now: () => time });

    for (let i = 0; i < 4; i += 1) {
      expect(stab.push({ soundId: 'baby-cry', confidence: 0.45 })).toBeNull();
    }
    expect(stab.push({ soundId: 'baby-cry', confidence: 0.48 })).toEqual({
      soundId: 'baby-cry',
      confidence: 0.48,
      timestamp: 1000,
      source: 'model',
    });

    // Doorbell below 0.42 is ignored; 2 windows >= 0.42 triggers
    expect(stab.push({ soundId: 'doorbell', confidence: 0.38 })).toBeNull();
    expect(stab.push({ soundId: 'doorbell', confidence: 0.45 })).toBeNull();
    expect(stab.push({ soundId: 'doorbell', confidence: 0.46 })).toEqual({
      soundId: 'doorbell',
      confidence: 0.46,
      timestamp: 1000,
      source: 'model',
    });
  });
});
