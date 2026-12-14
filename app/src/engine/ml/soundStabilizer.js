export const MIN_CONFIDENCE = 0.35;
export const CONSECUTIVE_WINDOWS = 5;
export const COOLDOWN_MS = 5000;

/**
 * Per-category gating so continuous alarms/cries (~2.93s = 5 overlapping 0.4875s hops)
 * do not misfire on brief noises, while shorter doorbells/horns (~1.46s) remain responsive.
 */
export const CATEGORY_STABILIZER_RULES = Object.freeze({
  'fire-alarm': { minConfidence: 0.35, consecutive: 5 },
  'baby-cry': { minConfidence: 0.35, consecutive: 5 },
  doorbell: { minConfidence: 0.34, consecutive: 1 },
  'vehicle-horn': { minConfidence: 0.40, consecutive: 2 },
});

/**
 * Sound-detection stabilizer enforcing per-category confidence, sustained
 * consecutive windows, and per-sound cooldowns.
 *
 * @param {object} [options]
 * @param {number} [options.minConfidence]
 * @param {number} [options.consecutive]
 * @param {number} [options.cooldownMs=5000]
 * @param {() => number} [options.now]
 * @param {string[]} [options.selectedSounds]
 */
export function createSoundStabilizer({
  minConfidence,
  consecutive,
  cooldownMs = COOLDOWN_MS,
  now = () => Date.now(),
  selectedSounds,
} = {}) {
  const useCategoryRules = minConfidence === undefined && consecutive === undefined;
  const fallbackConf = minConfidence ?? MIN_CONFIDENCE;
  const fallbackConsecutive = consecutive ?? CONSECUTIVE_WINDOWS;

  let allowed = Array.isArray(selectedSounds) ? new Set(selectedSounds) : null;
  let lastId = null;
  let streak = 0;
  const lastAcceptedAt = new Map();

  function setSelectedSounds(ids) {
    allowed = Array.isArray(ids) ? new Set(ids) : null;
  }

  function reset() {
    lastId = null;
    streak = 0;
    lastAcceptedAt.clear();
  }

  /**
   * Push a raw sound candidate (`{ soundId, confidence }` or null).
   * @param {{ soundId: string, confidence: number } | null | undefined} candidate
   * @returns {{ soundId: string, confidence: number, timestamp: number, source: 'model' } | null}
   */
  function push(candidate) {
    if (
      !candidate ||
      typeof candidate.soundId !== 'string' ||
      candidate.soundId.length === 0 ||
      typeof candidate.confidence !== 'number' ||
      !Number.isFinite(candidate.confidence)
    ) {
      lastId = null;
      streak = 0;
      return null;
    }

    if (allowed && !allowed.has(candidate.soundId)) {
      lastId = null;
      streak = 0;
      return null;
    }

    const rule = useCategoryRules ? CATEGORY_STABILIZER_RULES[candidate.soundId] : null;
    const reqConf = rule ? rule.minConfidence : fallbackConf;
    const reqConsecutive = rule ? rule.consecutive : fallbackConsecutive;

    if (candidate.confidence < reqConf) {
      lastId = null;
      streak = 0;
      return null;
    }

    if (candidate.soundId === lastId) {
      streak += 1;
    } else {
      lastId = candidate.soundId;
      streak = 1;
    }

    if (streak < reqConsecutive) {
      return null;
    }

    const t = now();
    const prevAccepted = lastAcceptedAt.get(candidate.soundId);
    if (prevAccepted !== undefined && t - prevAccepted < cooldownMs) {
      return null;
    }

    lastAcceptedAt.set(candidate.soundId, t);
    streak = 0;
    lastId = null;
    return {
      soundId: candidate.soundId,
      confidence: candidate.confidence,
      timestamp: t,
      source: 'model',
    };
  }

  return { push, reset, setSelectedSounds };
}
