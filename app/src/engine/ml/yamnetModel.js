/**
 * YAMNet sound classifier wrapper & AudioSet-to-Sanket class mapping.
 * Uses self-hosted TF.js model files under `/models/yamnet/` (no CDN).
 * Falls back to a safe no-op mock behind the same interface when TF.js or
 * self-hosted model weights are unavailable.
 */

export const DEFAULT_MODEL_URL = '/models/yamnet/model.json';
export const MIN_CHUNK_RMS = 0.010;
export const MIN_DOORBELL_PEAK = 0.08;
export const GLASS_BREAK_MIN_RMS = 0.045;
export const GLASS_BREAK_MIN_PEAK = 0.35;
export const GLASS_BREAK_MIN_CONFIDENCE = 0.38;
const DEBUG = false;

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
  // Doorbell / chime / buzzer
  195: 'doorbell', // Bell
  200: 'doorbell', // Chime
  349: 'doorbell', // Doorbell
  350: 'doorbell', // Ding-dong
  392: 'doorbell', // Buzzer
  477: 'doorbell', // Ding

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
  317: 'fire-alarm', // Police car (siren)
  318: 'fire-alarm', // Ambulance (siren)
  319: 'fire-alarm', // Fire engine, fire truck (siren)
  390: 'fire-alarm', // Siren
  391: 'fire-alarm', // Civil defense siren
  393: 'fire-alarm', // Smoke detector
  394: 'fire-alarm', // Fire alarm
});

export const YAMNET_CLASS_WEIGHTS = Object.freeze({
  195: 0.85,
  200: 0.80,
  392: 0.85,
  477: 0.85,
});

/**
 * Exact 0-based YAMNet indices for sudden plate / glass breaking crashes.
 */
export const GLASS_BREAK_INDICES = Object.freeze([
  435, // Glass
  437, // Shatter
  463, // Smash, crash
  464, // Breaking
]);

export function computeRms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    sum += s * s;
  }
  return Math.sqrt(sum / samples.length);
}

export function computePeak(samples) {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > maxAbs) maxAbs = abs;
  }
  return maxAbs;
}

export function normalizePeak(samples) {
  if (!samples || samples.length === 0) return new Float32Array(0);
  const maxAbs = computePeak(samples);
  if (maxAbs <= 1e-6) return new Float32Array(samples);
  const scale = 0.95 / maxAbs;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = samples[i] * scale;
  }
  return out;
}

function getTopKClasses(scores, k = 3) {
  const best = [];
  const limit = Math.min(scores?.length ?? 0, NUM_YAMNET_CLASSES);
  for (let i = 0; i < limit; i += 1) {
    const score = scores[i];
    if (typeof score !== 'number' || !Number.isFinite(score)) continue;
    if (best.length < k || score > best[best.length - 1].score) {
      best.push({ index: i, score });
      best.sort((a, b) => b.score - a.score);
      if (best.length > k) best.length = k;
    }
  }
  return best;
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
        const weight = YAMNET_CLASS_WEIGHTS[idx] ?? 1;
        scoresByCategory[soundId] = Math.min(
          1,
          (scoresByCategory[soundId] || 0) + score * weight,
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
    const dominatedBySpeech = speechScore > 0.45 && speechScore > bestScore * 1.25;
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
 * Detect sudden glass / plate breaking impacts across YAMNet frames.
 * Rejects silence and speech-dominated frames.
 * @param {ArrayLike<number> | null | undefined} scores
 * @returns {{ confidence: number } | null}
 */
export function mapYamnetGlassBreak(scores) {
  if (!scores || typeof scores.length !== 'number' || scores.length === 0) {
    return null;
  }

  const numFrames =
    scores.length >= NUM_YAMNET_CLASSES
      ? Math.floor(scores.length / NUM_YAMNET_CLASSES)
      : 1;
  const stride = numFrames > 1 ? NUM_YAMNET_CLASSES : scores.length;

  let bestScore = 0;
  for (let frame = 0; frame < numFrames; frame += 1) {
    const offset = frame * stride;
    const silenceScore =
      SILENCE_INDEX < stride ? scores[offset + SILENCE_INDEX] : 0;
    if (typeof silenceScore === 'number' && silenceScore >= 0.5) {
      continue;
    }

    let frameSum = 0;
    for (const idx of GLASS_BREAK_INDICES) {
      if (idx >= stride) continue;
      const s = scores[offset + idx];
      if (typeof s === 'number' && Number.isFinite(s) && s > 0) {
        frameSum = Math.min(1, frameSum + s);
      }
    }
    if (frameSum < GLASS_BREAK_MIN_CONFIDENCE) continue;

    const speechScore = SPEECH_INDEX < stride ? Number(scores[offset + SPEECH_INDEX] || 0) : 0;
    if (speechScore > 0.45 && speechScore > frameSum * 1.25) {
      continue;
    }

    if (frameSum > bestScore) {
      bestScore = frameSum;
    }
  }

  return bestScore > 0 ? { confidence: bestScore } : null;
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
        if (typeof tfLib.setBackend === 'function') {
          for (const backend of ['webgl', 'wasm']) {
            try {
              const ok = await tfLib.setBackend(backend);
              if (ok) break;
            } catch {
              // Try next backend
            }
          }
        }
        if (typeof tfLib.ready === 'function') {
          await tfLib.ready();
        }
        model = await tfLib.loadGraphModel(modelUrl);
        if (typeof tfLib.zeros === 'function' && typeof model.predict === 'function') {
          const warmupInput = tfLib.zeros([15600]);
          try {
            const warmupOut = model.predict(warmupInput);
            if (Array.isArray(warmupOut)) {
              for (const t of warmupOut) t?.dispose?.();
            } else {
              warmupOut?.dispose?.();
            }
          } finally {
            warmupInput?.dispose?.();
          }
        }
        isMock = false;
      } catch {
        model = null;
        isMock = true;
      }
    })();
    return initPromise;
  }

  async function runScores(chunk) {
    await init();
    if (isMock || !model || !tfLib || !chunk || chunk.length === 0) {
      return null;
    }
    const rms = computeRms(chunk);
    const peak = computePeak(chunk);
    if (rms < MIN_CHUNK_RMS && peak < MIN_DOORBELL_PEAK) {
      return null;
    }

    const normalized = normalizePeak(chunk);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const input = tfLib.tensor1d(normalized);
    try {
      const output = model.predict(input);
      const tensor = Array.isArray(output) ? output[0] : output;
      const scores = await tensor.data();
      if (Array.isArray(output)) {
        for (const t of output) t?.dispose?.();
      } else {
        tensor?.dispose?.();
      }
      if (DEBUG) {
        const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
        const mapped = mapYamnetScores(scores);
        console.debug('[YAMNet]', { rms: +rms.toFixed(4), peak: +peak.toFixed(4), ms: +ms.toFixed(1), mapped, top3: getTopKClasses(scores, 3) });
      }
      return { scores, rms, peak };
    } finally {
      input?.dispose?.();
    }
  }

  /**
   * Classify a 15,600-sample 16 kHz mono Float32Array window.
   * @param {Float32Array} chunk
   * @returns {Promise<{ soundId: 'doorbell' | 'baby-cry' | 'vehicle-horn' | 'fire-alarm', confidence: number } | null>}
   */
  async function classify(chunk) {
    const out = await runScores(chunk);
    if (!out) return null;
    return mapYamnetScores(out.scores);
  }

  /**
   * Classify both standard safety categories and sudden glass/plate breaking impacts.
   * @param {Float32Array} chunk
   */
  async function classifyFrame(chunk) {
    const out = await runScores(chunk);
    if (!out) return { category: null, glassBreak: null };
    const category = mapYamnetScores(out.scores);
    const isSharpEnergy =
      out.rms >= GLASS_BREAK_MIN_RMS || out.peak >= GLASS_BREAK_MIN_PEAK;
    const glassBreak = isSharpEnergy ? mapYamnetGlassBreak(out.scores) : null;
    return { category, glassBreak };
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
    classifyFrame,
    dispose,
    get isMock() {
      return isMock;
    },
  };
}
