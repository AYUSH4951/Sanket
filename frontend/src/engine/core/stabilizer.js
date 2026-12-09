/**
 * Detection stabilizer that filters low-confidence frames, requires consecutive
 * matching detections, and enforces per-ID cooldowns using an injected clock.
 */

/**
 * Create a detection stabilizer instance.
 * @param {object} [options]
 * @param {number} [options.minConfidence=0.6]
 * @param {number} [options.consecutive=2]
 * @param {number} [options.cooldownMs=1500]
 * @param {() => number} [options.now]
 * @returns {{ push: (sample: { id: string, confidence: number } | null | undefined) => { id: string, confidence: number, timestamp: number } | null, reset: () => void }}
 */
export function createStabilizer({
  minConfidence = 0.6,
  consecutive = 2,
  cooldownMs = 1500,
  now = () => Date.now(),
} = {}) {
  let lastId = null;
  let streak = 0;
  /** @type {Map<string, number>} */
  const lastAcceptedAt = new Map();

  function reset() {
    lastId = null;
    streak = 0;
    lastAcceptedAt.clear();
  }

  function push(sample) {
    if (
      !sample ||
      typeof sample.id !== 'string' ||
      sample.id.length === 0 ||
      typeof sample.confidence !== 'number' ||
      !Number.isFinite(sample.confidence) ||
      sample.confidence < minConfidence
    ) {
      lastId = null;
      streak = 0;
      return null;
    }

    if (sample.id === lastId) {
      streak += 1;
    } else {
      lastId = sample.id;
      streak = 1;
    }

    if (streak < consecutive) {
      return null;
    }

    const t = now();
    const prevAccepted = lastAcceptedAt.get(sample.id);
    if (prevAccepted !== undefined && t - prevAccepted < cooldownMs) {
      return null;
    }

    lastAcceptedAt.set(sample.id, t);
    streak = 0;
    return {
      id: sample.id,
      confidence: sample.confidence,
      timestamp: t,
    };
  }

  return { push, reset };
}
