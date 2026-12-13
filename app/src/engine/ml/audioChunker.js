/**
 * Downstream audio chunker: resamples incoming PCM audio to 16 kHz and emits
 * fixed 15,600-sample (~0.975s) Float32Array windows for YAMNet.
 */

export const TARGET_SAMPLE_RATE = 16000;
export const WINDOW_SAMPLES = 15600;

/**
 * Linearly resample a mono Float32Array from `fromRate` to `toRate`.
 * @param {Float32Array} samples
 * @param {number} fromRate
 * @param {number} [toRate=16000]
 * @returns {Float32Array}
 */
export function resampleLinear(samples, fromRate, toRate = TARGET_SAMPLE_RATE) {
  if (!samples || samples.length === 0) {
    return new Float32Array(0);
  }
  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    throw new RangeError(`Invalid sample rate: fromRate=${fromRate}, toRate=${toRate}`);
  }
  if (fromRate === toRate) {
    return new Float32Array(samples);
  }

  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = samples[Math.min(idx, samples.length - 1)];
    const s1 = samples[Math.min(idx + 1, samples.length - 1)];
    out[i] = s0 + (s1 - s0) * frac;
  }

  return out;
}

/**
 * Accumulate resampled PCM frames and emit fixed-length windows.
 * @param {object} options
 * @param {number} [options.targetSampleRate=16000]
 * @param {number} [options.windowSize=15600]
 * @param {number} [options.hopSize]
 * @param {(chunk: Float32Array) => void} options.onChunk
 */
export function createChunkAccumulator({
  targetSampleRate = TARGET_SAMPLE_RATE,
  windowSize = WINDOW_SAMPLES,
  hopSize = windowSize,
  onChunk,
}) {
  if (typeof onChunk !== 'function') {
    throw new TypeError('onChunk callback must be a function');
  }

  let buffer = new Float32Array(0);

  function push(samples, sourceSampleRate = targetSampleRate) {
    if (!samples || samples.length === 0) return;
    const resampled = resampleLinear(samples, sourceSampleRate, targetSampleRate);
    if (resampled.length === 0) return;

    const merged = new Float32Array(buffer.length + resampled.length);
    merged.set(buffer, 0);
    merged.set(resampled, buffer.length);
    buffer = merged;

    while (buffer.length >= windowSize) {
      const chunk = buffer.slice(0, windowSize);
      onChunk(chunk);
      buffer = buffer.slice(hopSize);
    }
  }

  function reset() {
    buffer = new Float32Array(0);
  }

  return { push, reset };
}

/**
 * Connect a ScriptProcessorNode downstream of `analyser` to emit 15,600-sample
 * 16 kHz windows without playing microphone audio to the speakers.
 * @param {object} options
 * @param {AnalyserNode} options.analyser
 * @param {number} [options.sampleRate]
 * @param {number} [options.targetSampleRate=16000]
 * @param {number} [options.windowSize=15600]
 * @param {number} [options.hopSize]
 * @param {(chunk: Float32Array) => void} options.onChunk
 * @returns {() => void} cleanup function
 */
export function connectAudioChunker({
  analyser,
  sampleRate,
  targetSampleRate = TARGET_SAMPLE_RATE,
  windowSize = WINDOW_SAMPLES,
  hopSize = windowSize,
  onChunk,
}) {
  const ctx = analyser?.context;
  if (!ctx || typeof ctx.createScriptProcessor !== 'function') {
    return () => {};
  }

  const inputRate = sampleRate || ctx.sampleRate || 48000;
  const accumulator = createChunkAccumulator({
    targetSampleRate,
    windowSize,
    hopSize,
    onChunk,
  });

  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;

  processor.onaudioprocess = (event) => {
    const channelData = event.inputBuffer.getChannelData(0);
    accumulator.push(channelData, inputRate);
  };

  analyser.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  return () => {
    processor.onaudioprocess = null;
    try {
      analyser.disconnect(processor);
    } catch {
      // Ignore disconnect errors if already torn down
    }
    try {
      processor.disconnect();
      silentGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    accumulator.reset();
  };
}
