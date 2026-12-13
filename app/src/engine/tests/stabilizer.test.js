import { describe, it, expect } from 'vitest';
import { createStabilizer } from '../core/stabilizer.js';

describe('core/stabilizer', () => {
  it('rejects detections below minConfidence threshold', () => {
    let time = 1000;
    const stab = createStabilizer({ minConfidence: 0.7, consecutive: 2, cooldownMs: 500, now: () => time });

    expect(stab.push({ id: 'doorbell', confidence: 0.69 })).toBeNull();
    expect(stab.push({ id: 'doorbell', confidence: 0.69 })).toBeNull();
    expect(stab.push({ id: 'doorbell', confidence: 0.85 })).toBeNull();
    expect(stab.push({ id: 'doorbell', confidence: 0.85 })).toEqual({
      id: 'doorbell',
      confidence: 0.85,
      timestamp: 1000,
    });
  });

  it('suppresses single-frame flicker and resets streak on null/below-threshold', () => {
    let time = 1000;
    const stab = createStabilizer({ minConfidence: 0.6, consecutive: 3, cooldownMs: 500, now: () => time });

    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toBeNull();
    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toBeNull();
    // Flicker drops below threshold -> resets streak
    expect(stab.push({ id: 'alarm', confidence: 0.2 })).toBeNull();

    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toBeNull();
    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toBeNull();
    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toEqual({
      id: 'alarm',
      confidence: 0.9,
      timestamp: 1000,
    });
  });

  it('enforces cooldownMs before accepting the same id again', () => {
    let time = 1000;
    const stab = createStabilizer({ minConfidence: 0.5, consecutive: 2, cooldownMs: 1000, now: () => time });

    expect(stab.push({ id: 'knock', confidence: 0.8 })).toBeNull();
    expect(stab.push({ id: 'knock', confidence: 0.8 })).toEqual({
      id: 'knock',
      confidence: 0.8,
      timestamp: 1000,
    });

    // Within cooldown (time = 1500, elapsed = 500 < 1000)
    time = 1500;
    expect(stab.push({ id: 'knock', confidence: 0.9 })).toBeNull();
    expect(stab.push({ id: 'knock', confidence: 0.9 })).toBeNull();

    // Past cooldown (time = 2000, elapsed = 1000 >= 1000)
    time = 2000;
    expect(stab.push({ id: 'knock', confidence: 0.9 })).toEqual({
      id: 'knock',
      confidence: 0.9,
      timestamp: 2000,
    });
  });

  it('resets streak on id change and allows a different id during cooldown', () => {
    let time = 1000;
    const stab = createStabilizer({ minConfidence: 0.6, consecutive: 2, cooldownMs: 2000, now: () => time });

    expect(stab.push({ id: 'doorbell', confidence: 0.9 })).toBeNull();
    // ID changes before consecutive=2 is reached
    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toBeNull();
    expect(stab.push({ id: 'alarm', confidence: 0.9 })).toEqual({
      id: 'alarm',
      confidence: 0.9,
      timestamp: 1000,
    });

    // Different ID ('doorbell') is not blocked by 'alarm' cooldown
    time = 1200;
    expect(stab.push({ id: 'doorbell', confidence: 0.85 })).toBeNull();
    expect(stab.push({ id: 'doorbell', confidence: 0.85 })).toEqual({
      id: 'doorbell',
      confidence: 0.85,
      timestamp: 1200,
    });
  });
});
