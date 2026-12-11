/**
 * YAMNet sound classifier wrapper & AudioSet-to-Sanket class mapping.
 * Uses self-hosted TF.js model files under `/models/yamnet/` (no CDN).
 * Falls back to a safe no-op mock behind the same interface when TF.js or
 * self-hosted model weights are not yet bundled.
 */

export const DEFAULT_MODEL_URL = '/models/yamnet/model.json';

/**
 * Subset of YAMNet (AudioSet 521-class) indices mapped to Sanket SoundCategoryId.
 * @type {Readonly<Record<number, 'doorbell' | 'baby-cry' | 'vehicle-horn' | 'fire-alarm'>>}
 */
export const YAMNET_CLASS_MAP = Object.freeze({
  // Doorbell
  348: 'doorbell', // Doorbell
  349: 'doorbell', // Ding-dong

  // Baby Cry
  20: 'baby-cry', // Crying, sobbing
  21: 'baby-cry', // Baby cry, infant cry

  // Vehicle Horn
  302: 'vehicle-horn', // Vehicle horn, car horn, honking
  303: 'vehicle-horn', // Toot
  305: 'vehicle-horn', // Air horn, truck horn

  // Fire Alarm
  388: 'fire-alarm', // Smoke detector, smoke alarm
  389: 'fire-alarm', // Fire alarm
  390: 'fire-alarm', // Siren
});

/**
 * Pick the highest-scoring Sanket category from a YAMNet 521-class score vector.
 * @param {ArrayLike<number> | null | undefined} scores
 * @returns {{ soundId: 'doorbell' | 'baby-cry' | 'vehicle-horn' | 'fire-alarm', confidence: number } | null}
 */
export function mapYamnetScores(scores) {
  if (!scores || typeof scores.length !== 'number' || scores.length === 0) {
    return null;
  }

  let bestId = null;
  let bestScore = 0;

  for (const [idxStr, soundId] of Object.entries(YAMNET_CLASS_MAP)) {
    const idx = Number(idxStr);
    if (idx >= scores.length) continue;
    const score = scores[idx];
    if (typeof score === 'number' && Number.isFinite(score) && score > bestScore) {
      bestScore = score;
      bestId = soundId;
    }
  }

  if (!bestId || bestScore <= 0) {
    return null;
  }

  return { soundId: bestId, confidence: bestScore };
}

/**
 * Create a YAMNet classifier instance (real TF.js graph model when available,
 * otherwise a safe mock behind the same interface).
 * @param {object} [options]
 * @param {string} [options.modelUrl='/models/yamnet/model.json']
 * @param {any} [options.tf=null]
 */
export function createYamnetClassifier({ modelUrl = DEFAULT_MODEL_URL, tf = null } = {}) {
  let model = null;
  let isMock = true;
  let initPromise = null;

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (!tf || typeof tf.loadGraphModel !== 'function') {
        isMock = true;
        return;
      }
      try {
        model = await tf.loadGraphModel(modelUrl);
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
    if (isMock || !model || !tf || !chunk || chunk.length === 0) {
      return null;
    }

    const input = tf.tensor1d(chunk);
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
