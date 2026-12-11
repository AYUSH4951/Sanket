/**
 * YAMNet sound classifier wrapper & AudioSet-to-Sanket class mapping.
 * Uses self-hosted TF.js model files under `/models/yamnet/` (no CDN).
 * Falls back to a safe no-op mock behind the same interface when TF.js or
 * self-hosted model weights are unavailable.
 */

export const DEFAULT_MODEL_URL = '/models/yamnet/model.json';
export const MIN_CHUNK_RMS = 0.008;

export const SPEECH_INDEX = 0;
export const MUSIC_INDEX = 132;
export const SILENCE_INDEX = 494;
const NUM_YAMNET_CLASSES = 521;

/**
 * Exact 0-based YAMNet (`labels_yamnet.txt`) indices mapped to Sanket SoundCategoryId.
 * Narrowly scoped to avoid everyday speech/door-knock/alarm-clock misfires.
 * @type {Readonly<Record<number, 'doorbell' | 'baby-cry' | 'vehicle-horn' | 'fire-alarm'>>}
 */
export const YAMNET_CLASS_MAP = Object.freeze({
  // Doorbell
  349: 'doorbell', // Doorbell
  350: 'doorbell', // Ding-dong

  // Baby Cry / Infant Distress
  19: 'baby-cry', // Crying, sobbing
  20: 'baby-cry', // Baby cry
  21: 'baby-cry', // Whimper
  22: 'baby-cry', // Wail

  // Vehicle Horn
  302: 'vehicle-horn', // Vehicle horn
  312: 'vehicle-horn', // Air horn
  325: 'vehicle-horn', // Train horn

  // Fire Alarm / Emergency Siren
  390: 'fire-alarm', // Siren
  391: 'fire-alarm', // Civil defense siren
  393: 'fire-alarm', // Smoke detector
  394: 'fire-alarm', // Fire alarm
});

function computeRms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    sum += s * s;
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Pick the highest-scoring Sanket category from a YAMNet 521-class score vector,
 * rejecting silence and frames dominated by speech or music.
 * @param {ArrayLike<number> | null | undefined} scores
 * @returns {{ soundId: 'doorbell' | 'baby-cry' | 'vehicle-horn' | 'fire-alarm', confidence: number } | null}
 */
export function mapYamnetScores(scores) {
  if (!scores || typeof scores.length !== 'number' || scores.length === 0) {
    return null;
  }

  const numFrames =
    scores.length >= NUM_YAMNET_CLASSES
      ? Math.floor(scores.length / NUM_YAMNET_CLASSES)
      : 1;
  const stride = numFrames > 1 ? NUM_YAMNET_CLASSES : scores.length;

  let bestGlobal = null;

  for (let frame = 0; frame < numFrames; frame += 1) {
    const offset = frame * stride;
    const silenceScore =
      SILENCE_INDEX < stride ? scores[offset + SILENCE_INDEX] : 0;
    if (typeof silenceScore === 'number' && silenceScore >= 0.5) {
      continue;
    }

    const scoresByCategory = Object.create(null);
    for (const [idxStr, soundId] of Object.entries(YAMNET_CLASS_MAP)) {
      const idx = Number(idxStr);
      if (idx >= stride) continue;
      const score = scores[offset + idx];
      if (typeof score === 'number' && Number.isFinite(score) && score > 0) {
        scoresByCategory[soundId] = Math.min(
          1,
          (scoresByCategory[soundId] || 0) + score,
        );
      }
    }

    let bestId = null;
    let bestScore = 0;
    for (const [soundId, combinedScore] of Object.entries(scoresByCategory)) {
      if (combinedScore > bestScore) {
        bestScore = combinedScore;
        bestId = soundId;
      }
    }

    if (!bestId || bestScore <= 0) {
      continue;
    }

    const speechScore = SPEECH_INDEX < stride ? Number(scores[offset + SPEECH_INDEX] || 0) : 0;
    const musicScore = MUSIC_INDEX < stride ? Number(scores[offset + MUSIC_INDEX] || 0) : 0;
    const dominatedBySpeech = speechScore > 0.5 && speechScore > bestScore * 1.35;
    const dominatedByMusic = musicScore > 0.5 && musicScore > bestScore * 1.35;
    if (dominatedBySpeech || dominatedByMusic) {
      continue;
    }

    if (!bestGlobal || bestScore > bestGlobal.confidence) {
      bestGlobal = { soundId: bestId, confidence: bestScore };
    }
  }

  return bestGlobal;
}

/**
 * Create a YAMNet classifier instance (real TF.js graph model when available,
 * otherwise a safe mock behind the same interface).
 * @param {object} [options]
 * @param {string} [options.modelUrl='/models/yamnet/model.json']
 * @param {any} [options.tf]
 */
export function createYamnetClassifier({ modelUrl = DEFAULT_MODEL_URL, tf } = {}) {
  let tfLib = tf ?? null;
  let model = null;
  let isMock = true;
  let initPromise = null;

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (tf === null) {
        isMock = true;
        return;
      }
      if (!tfLib && typeof window !== 'undefined') {
        try {
          tfLib = await import('@tensorflow/tfjs');
        } catch {
          tfLib = null;
        }
      }
      if (!tfLib || typeof tfLib.loadGraphModel !== 'function') {
        isMock = true;
        return;
      }
      try {
        model = await tfLib.loadGraphModel(modelUrl);
        isMock = false;
      } catch {
        model = null;
        isMock = true;
      }
    })();
    return initPromise;
  }

  /**
   * Classify a 15,600-sample 16 kHz mono Float32Array window.
   * @param {Float32Array} chunk
   * @returns {Promise<{ soundId: 'doorbell' | 'baby-cry' | 'vehicle-horn' | 'fire-alarm', confidence: number } | null>}
   */
  async function classify(chunk) {
    await init();
    if (isMock || !model || !tfLib || !chunk || chunk.length === 0) {
      return null;
    }
    if (computeRms(chunk) < MIN_CHUNK_RMS) {
      return null;
    }

    const input = tfLib.tensor1d(chunk);
    try {
      const output = model.predict(input);
      const tensor = Array.isArray(output) ? output[0] : output;
      const scores = await tensor.data();
      if (Array.isArray(output)) {
        for (const t of output) t?.dispose?.();
      } else {
        tensor?.dispose?.();
      }
      return mapYamnetScores(scores);
    } finally {
      input?.dispose?.();
    }
  }

  function dispose() {
    if (model && typeof model.dispose === 'function') {
      model.dispose();
    }
    model = null;
    isMock = true;
    initPromise = null;
  }

  return {
    init,
    classify,
    dispose,
    get isMock() {
      return isMock;
    },
  };
}
