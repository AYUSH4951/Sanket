import { describe, it, expect } from 'vitest';
import { createMeterSmoother } from '../ml/meterSmoother.ts';

describe('ml/meterSmoother', () => {
  it('throttles updates to ~15-20 fps and skips small delta changes', () => {
    let t = 0;
    const smoother = createMeterSmoother({
      minIntervalMs: 60,
      minDelta: 0.02,
      attack: 0.5,
      decay: 0.2,
      now: () => t,
    });

    // First sample emits immediately
    const first = smoother.push(0.4);
    expect(first).toBeCloseTo(0.2, 5);

    // Within 60ms -> throttled
    t = 20;
    expect(smoother.push(0.8)).toBeNull();

    // Past 60ms with significant change -> emits
    t = 65;
    const second = smoother.push(0.8);
    expect(second).not.toBeNull();

    // Past another 60ms with tiny change -> skipped by minDelta
    t = 130;
    expect(smoother.push(second!)).toBeNull();
  });

  it('applies faster attack than decay', () => {
    let t = 0;
    const smoother = createMeterSmoother({
      minIntervalMs: 0,
      minDelta: 0,
      attack: 0.6,
      decay: 0.2,
      now: () => t,
    });

    const rising = smoother.push(1.0)!;
    expect(rising).toBeCloseTo(0.6, 5);

    t = 100;
    const falling = smoother.push(0)!;
    // 0.6 + (0 - 0.6) * 0.2 = 0.48
    expect(falling).toBeCloseTo(0.48, 5);
  });
});
