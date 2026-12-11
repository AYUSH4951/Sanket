import { createStabilizer } from '../core/stabilizer.js';

/**
 * Sound-detection stabilizer built on `engine/core/stabilizer.js`.
 * Filters candidates by `selectedSounds`, confidence threshold, consecutive
 * matching windows, and per-sound cooldown, emitting `SoundDetectionEvent` objects.
 *
 * @param {object} [options]
 * @param {number} [options.minConfidence=0.35]
 * @param {number} [options.consecutive=3]
 * @param {number} [options.cooldownMs=5000]
 * @param {() => number} [options.now]
 * @param {string[]} [options.selectedSounds]
 */
export function createSoundStabilizer({
  minConfidence = 0.35,
  consecutive = 3,
  cooldownMs = 5000,
  now = () => Date.now(),
  selectedSounds,
} = {}) {
  const stabilizer = createStabilizer({
    minConfidence,
    consecutive,
    cooldownMs,
    now,
  });

  let allowed = Array.isArray(selectedSounds) ? new Set(selectedSounds) : null;

  function setSelectedSounds(ids) {
    allowed = Array.isArray(ids) ? new Set(ids) : null;
  }

  function reset() {
    stabilizer.reset();
  }

  /**
   * Push a raw sound candidate (`{ soundId, confidence }` or null).
   * @param {{ soundId: string, confidence: number } | null | undefined} candidate
   * @returns {{ soundId: string, confidence: number, timestamp: number, source: 'model' } | null}
   */
  function push(candidate) {
    if (!candidate || typeof candidate.soundId !== 'string') {
      stabilizer.push(null);
      return null;
    }
    if (allowed && !allowed.has(candidate.soundId)) {
      stabilizer.push(null);
      return null;
    }

    const accepted = stabilizer.push({
      id: candidate.soundId,
      confidence: candidate.confidence,
    });
    if (!accepted) return null;

    return {
      soundId: accepted.id,
      confidence: accepted.confidence,
      timestamp: accepted.timestamp,
      source: 'model',
    };
  }

  return { push, reset, setSelectedSounds };
}
