import { describe, it, expect, vi } from 'vitest';
import {
  DEFAULT_MODEL_URL,
  GLASS_BREAK_INDICES,
  MUSIC_INDEX,
  SILENCE_INDEX,
  SPEECH_INDEX,
  YAMNET_CLASS_MAP,
  createYamnetClassifier,
  mapYamnetGlassBreak,
  mapYamnetScores,
  normalizePeak,
} from '../ml/yamnetModel.js';

describe('ml/yamnetModel', () => {
  it('maps exact 0-based YAMNet class indices to Sanket sound IDs', () => {
    const scores = new Float32Array(521);
    scores[349] = 0.78; // Doorbell
    scores[20] = 0.42; // Baby cry
    const r1 = mapYamnetScores(scores);
    expect(r1?.soundId).toBe('doorbell');
    expect(r1?.confidence).toBeCloseTo(0.78, 5);

    scores[394] = 0.91; // Fire alarm
    const r2 = mapYamnetScores(scores);
    expect(r2?.soundId).toBe('fire-alarm');
    expect(r2?.confidence).toBeCloseTo(0.91, 5);

    scores[302] = 0.95; // Vehicle horn
    const r3 = mapYamnetScores(scores);
    expect(r3?.soundId).toBe('vehicle-horn');
    expect(r3?.confidence).toBeCloseTo(0.95, 5);

    expect(YAMNET_CLASS_MAP[20]).toBe('baby-cry');
    expect(YAMNET_CLASS_MAP[393]).toBe('fire-alarm');
    expect(YAMNET_CLASS_MAP[350]).toBe('doorbell');
    expect(YAMNET_CLASS_MAP[195]).toBe('doorbell');

    // Weighted Bell + Ding + Chime sums into doorbell
    const chimeScores = new Float32Array(521);
    chimeScores[195] = 0.25; // Bell (0.85x)
    chimeScores[477] = 0.22; // Ding (0.85x)
    const chimeRes = mapYamnetScores(chimeScores);
    expect(chimeRes?.soundId).toBe('doorbell');
    expect(chimeRes?.confidence).toBeCloseTo(0.25 * 0.85 + 0.22 * 0.85, 5);
  });

  it('rejects silence and speech/music-dominated frames to prevent misfires', () => {
    const silent = new Float32Array(521);
    silent[SILENCE_INDEX] = 0.7;
    silent[349] = 0.4;
    expect(mapYamnetScores(silent)).toBeNull();

    const speechy = new Float32Array(521);
    speechy[SPEECH_INDEX] = 0.8;
    speechy[20] = 0.45; // Baby cry overshadowed by normal speech
    expect(mapYamnetScores(speechy)).toBeNull();

    const musical = new Float32Array(521);
    musical[MUSIC_INDEX] = 0.85;
    musical[349] = 0.5;
    expect(mapYamnetScores(musical)).toBeNull();
  });

  it('normalizes waveform peak without amplifying near-silence', () => {
    const quiet = new Float32Array([0.1, -0.2, 0.05]);
    const norm = normalizePeak(quiet);
    expect(norm[1]).toBeCloseTo(-0.95, 5);
    expect(norm[0]).toBeCloseTo(0.475, 5);

    const silence = new Float32Array([0, 0, 0]);
    expect(Array.from(normalizePeak(silence))).toEqual([0, 0, 0]);
  });

  it('returns null for empty or zeroed score vectors', () => {
    expect(mapYamnetScores(null)).toBeNull();
    expect(mapYamnetScores(new Float32Array(521))).toBeNull();
  });

  it('falls back to mock mode when TF.js is null or model load fails', async () => {
    const clf = createYamnetClassifier({ tf: null });
    await clf.init();
    expect(clf.isMock).toBe(true);
    expect(await clf.classify(new Float32Array(15600))).toBeNull();
    clf.dispose();
  });

  it('skips TF.js inference on quiet chunks below RMS gate', async () => {
    const predict = vi.fn();
    const mockTf = {
      loadGraphModel: vi.fn().mockResolvedValue({ predict, dispose: vi.fn() }),
      tensor1d: vi.fn(),
    };
    const clf = createYamnetClassifier({ modelUrl: DEFAULT_MODEL_URL, tf: mockTf });
    const quiet = new Float32Array(15600).fill(0.001);
    expect(await clf.classify(quiet)).toBeNull();
    expect(predict).not.toHaveBeenCalled();
  });

  it('runs inference through TF.js graph model when audio exceeds RMS gate', async () => {
    const scores = new Float32Array(521);
    scores[20] = 0.87;
    const disposeTensor = vi.fn();
    const disposeModel = vi.fn();
    const mockTf = {
      loadGraphModel: vi.fn().mockResolvedValue({
        predict: vi.fn(() => [
          { data: vi.fn().mockResolvedValue(scores), dispose: disposeTensor },
          { dispose: disposeTensor },
        ]),
        dispose: disposeModel,
      }),
      tensor1d: vi.fn(() => ({ dispose: disposeTensor })),
    };

    const clf = createYamnetClassifier({ modelUrl: DEFAULT_MODEL_URL, tf: mockTf });
    const loud = new Float32Array(15600).fill(0.2);
    const result = await clf.classify(loud);

    expect(mockTf.loadGraphModel).toHaveBeenCalledWith(DEFAULT_MODEL_URL);
    expect(clf.isMock).toBe(false);
    expect(result?.soundId).toBe('baby-cry');
    expect(result?.confidence).toBeCloseTo(0.87, 5);
    expect(disposeTensor).toHaveBeenCalledTimes(3); // input + 2 output tensors

    clf.dispose();
    expect(disposeModel).toHaveBeenCalledTimes(1);
  });

  it('detects sudden glass/plate breaking impacts only when energy is sharp and speech is not dominant', async () => {
    const scores = new Float32Array(521);
    scores[437] = 0.55; // Shatter
    expect(GLASS_BREAK_INDICES).toContain(437);
    expect(mapYamnetGlassBreak(scores)).toEqual({ confidence: expect.closeTo(0.55, 5) });

    scores[SPEECH_INDEX] = 0.8;
    expect(mapYamnetGlassBreak(scores)).toBeNull();

    const okScores = new Float32Array(521);
    okScores[464] = 0.52; // Breaking
    const disposeTensor = vi.fn();
    const mockTf = {
      loadGraphModel: vi.fn().mockResolvedValue({
        predict: vi.fn(() => ({ data: vi.fn().mockResolvedValue(okScores), dispose: disposeTensor })),
        dispose: vi.fn(),
      }),
      tensor1d: vi.fn(() => ({ dispose: disposeTensor })),
    };

    const clf = createYamnetClassifier({ modelUrl: DEFAULT_MODEL_URL, tf: mockTf });
    // Soft background hum (rms 0.02 < 0.045 glass RMS gate) skips glass-break alert
    const soft = new Float32Array(15600).fill(0.02);
    expect((await clf.classifyFrame(soft)).glassBreak).toBeNull();

    // Sharp plate/glass break spike triggers
    const sharp = new Float32Array(15600);
    sharp[200] = 0.7;
    sharp[201] = -0.65;
    expect((await clf.classifyFrame(sharp)).glassBreak?.confidence).toBeCloseTo(0.52, 5);
  });
});
