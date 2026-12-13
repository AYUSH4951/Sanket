export const METER_MIN_INTERVAL_MS = 60;
export const METER_MIN_DELTA = 0.015;
export const METER_ATTACK = 0.55;
export const METER_DECAY = 0.18;

export interface MeterSmootherOptions {
  minIntervalMs?: number;
  minDelta?: number;
  attack?: number;
  decay?: number;
  now?: () => number;
}

export interface MeterSmoother {
  push: (rawLevel: number) => number | null;
  getSmoothed: () => number;
  reset: () => void;
}

/**
 * Smooths raw mic level with fast attack / slower decay and throttles
 * UI updates to ~15-20 fps while skipping tiny delta changes.
 */
export function createMeterSmoother(
  options: MeterSmootherOptions = {},
): MeterSmoother {
  const minIntervalMs = options.minIntervalMs ?? METER_MIN_INTERVAL_MS;
  const minDelta = options.minDelta ?? METER_MIN_DELTA;
  const attack = options.attack ?? METER_ATTACK;
  const decay = options.decay ?? METER_DECAY;
  const now = options.now ?? (() => performance.now());

  let smoothed = 0;
  let lastEmitted = -1;
  let lastEmitAt = -Infinity;

  function push(rawLevel: number): number | null {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(rawLevel) ? rawLevel : 0));
    const coeff = clamped >= smoothed ? attack : decay;
    smoothed += (clamped - smoothed) * coeff;
    if (clamped === 0 && smoothed < 0.005) {
      smoothed = 0;
    }

    const t = now();
    if (t - lastEmitAt < minIntervalMs) {
      return null;
    }
    if (lastEmitted >= 0 && Math.abs(smoothed - lastEmitted) < minDelta && smoothed !== 0) {
      return null;
    }

    lastEmitted = smoothed;
    lastEmitAt = t;
    return smoothed;
  }

  function reset(): void {
    smoothed = 0;
    lastEmitted = -1;
    lastEmitAt = -Infinity;
  }

  return { push, getSmoothed: () => smoothed, reset };
}
