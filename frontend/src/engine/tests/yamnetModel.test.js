import { describe, it, expect, vi } from 'vitest';
import {
  DEFAULT_MODEL_URL,
  YAMNET_CLASS_MAP,
  createYamnetClassifier,
  mapYamnetScores,
} from '../ml/yamnetModel.js';

describe('ml/yamnetModel', () => {
  it('maps YAMNet class indices to Sanket sound IDs', () => {
    const scores = new Float32Array(521);
    scores[348] = 0.78; // Doorbell
    scores[21] = 0.42; // Baby cry
    const r1 = mapYamnetScores(scores);
    expect(r1?.soundId).toBe('doorbell');
    expect(r1?.confidence).toBeCloseTo(0.78, 5);

    scores[389] = 0.91; // Fire alarm
    const r2 = mapYamnetScores(scores);
    expect(r2?.soundId).toBe('fire-alarm');
    expect(r2?.confidence).toBeCloseTo(0.91, 5);

    scores[302] = 0.95; // Vehicle horn
    const r3 = mapYamnetScores(scores);
    expect(r3?.soundId).toBe('vehicle-horn');
    expect(r3?.confidence).toBeCloseTo(0.95, 5);

    expect(Object.values(YAMNET_CLASS_MAP)).toContain('baby-cry');
  });

  it('returns null for empty or zeroed score vectors', () => {
    expect(mapYamnetScores(null)).toBeNull();
    expect(mapYamnetScores(new Float32Array(521))).toBeNull();
  });

  it('falls back to mock mode when TF.js or self-hosted model is unavailable', async () => {
    const clf = createYamnetClassifier();
    await clf.init();
    expect(clf.isMock).toBe(true);
    expect(await clf.classify(new Float32Array(15600))).toBeNull();
    clf.dispose();
  });

  it('runs inference through TF.js graph model when provided', async () => {
    const scores = new Float32Array(521);
    scores[21] = 0.87;
    const disposeTensor = vi.fn();
    const disposeModel = vi.fn();
    const mockTf = {
      loadGraphModel: vi.fn().mockResolvedValue({
        predict: vi.fn(() => ({
          data: vi.fn().mockResolvedValue(scores),
          dispose: disposeTensor,
        })),
        dispose: disposeModel,
      }),
      tensor1d: vi.fn(() => ({ dispose: disposeTensor })),
    };

    const clf = createYamnetClassifier({ modelUrl: DEFAULT_MODEL_URL, tf: mockTf });
    const result = await clf.classify(new Float32Array(15600));

    expect(mockTf.loadGraphModel).toHaveBeenCalledWith(DEFAULT_MODEL_URL);
    expect(clf.isMock).toBe(false);
    expect(result?.soundId).toBe('baby-cry');
    expect(result?.confidence).toBeCloseTo(0.87, 5);

    clf.dispose();
    expect(disposeModel).toHaveBeenCalledTimes(1);
  });
});
