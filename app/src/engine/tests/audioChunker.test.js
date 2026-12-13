import { describe, it, expect, vi } from 'vitest';
import {
  TARGET_SAMPLE_RATE,
  WINDOW_SAMPLES,
  connectAudioChunker,
  createChunkAccumulator,
  resampleLinear,
} from '../ml/audioChunker.js';

describe('ml/audioChunker', () => {
  it('resamples 48 kHz audio down to 16 kHz with 1/3 length', () => {
    const input = new Float32Array(4800);
    for (let i = 0; i < input.length; i += 1) {
      input[i] = Math.sin((2 * Math.PI * 440 * i) / 48000);
    }

    const out = resampleLinear(input, 48000, TARGET_SAMPLE_RATE);
    expect(out).toBeInstanceOf(Float32Array);
    expect(out.length).toBe(1600);
  });

  it('resamples 44.1 kHz audio to 16 kHz accurately', () => {
    const input = new Float32Array(44100).fill(0.5);
    const out = resampleLinear(input, 44100, TARGET_SAMPLE_RATE);
    expect(out.length).toBe(16000);
    expect(out[0]).toBeCloseTo(0.5, 5);
    expect(out[out.length - 1]).toBeCloseTo(0.5, 5);
  });

  it('emits exact 15600-sample windows from accumulated chunks', () => {
    const chunks = [];
    const acc = createChunkAccumulator({
      targetSampleRate: TARGET_SAMPLE_RATE,
      windowSize: WINDOW_SAMPLES,
      onChunk: (chunk) => chunks.push(chunk),
    });

    // Feed 1 second at 48 kHz -> 16000 samples at 16 kHz -> 1 window of 15600 (400 leftover)
    acc.push(new Float32Array(48000), 48000);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBeInstanceOf(Float32Array);
    expect(chunks[0].length).toBe(15600);

    // Feed another 1 second at 48 kHz -> 400 + 16000 = 16400 -> 1 more window (800 leftover)
    acc.push(new Float32Array(48000), 48000);
    expect(chunks).toHaveLength(2);
    expect(chunks[1].length).toBe(15600);
  });

  it('supports 50% overlapping windows with hopSize=7800', () => {
    const chunks = [];
    const acc = createChunkAccumulator({
      targetSampleRate: TARGET_SAMPLE_RATE,
      windowSize: WINDOW_SAMPLES,
      hopSize: 7800,
      onChunk: (chunk) => chunks.push(chunk),
    });

    // Feed 1.5s at 16 kHz (24000 samples): 1st at 15600, remaining 16200 >= 15600 -> 2nd window
    acc.push(new Float32Array(24000), TARGET_SAMPLE_RATE);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].length).toBe(15600);
    expect(chunks[1].length).toBe(15600);
  });

  it('connects downstream of analyser and cleans up on teardown', () => {
    const processor = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      onaudioprocess: null,
    };
    const silentGain = {
      gain: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const ctx = {
      sampleRate: 48000,
      destination: {},
      createScriptProcessor: vi.fn(() => processor),
      createGain: vi.fn(() => silentGain),
    };
    const analyser = {
      context: ctx,
      connect: vi.fn(),
      disconnect: vi.fn(),
    };

    const onChunk = vi.fn();
    const cleanup = connectAudioChunker({ analyser, sampleRate: 48000, onChunk });

    expect(analyser.connect).toHaveBeenCalledWith(processor);
    expect(processor.connect).toHaveBeenCalledWith(silentGain);
    expect(silentGain.gain.value).toBe(0);
    expect(typeof processor.onaudioprocess).toBe('function');

    // Simulate 1s of 48 kHz audio
    processor.onaudioprocess({
      inputBuffer: {
        getChannelData: () => new Float32Array(48000),
      },
    });
    expect(onChunk).toHaveBeenCalledTimes(1);
    expect(onChunk.mock.calls[0][0].length).toBe(15600);

    cleanup();
    expect(processor.onaudioprocess).toBeNull();
    expect(analyser.disconnect).toHaveBeenCalledWith(processor);
    expect(processor.disconnect).toHaveBeenCalledTimes(1);
    expect(silentGain.disconnect).toHaveBeenCalledTimes(1);
  });
});
