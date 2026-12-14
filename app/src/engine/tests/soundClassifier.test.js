import { describe, it, expect, vi } from 'vitest';
import { createSoundClassifier } from '../ml/soundClassifier.js';

describe('ml/soundClassifier', () => {
  it('calls onDetect only for selectedSounds after sustained stabilized windows', async () => {
    let capturedOnChunk = null;
    let capturedHopSize = null;
    const disconnect = vi.fn();
    const dispose = vi.fn();

    const predictions = [
      { soundId: 'doorbell', confidence: 0.9 }, // ignored: not in selectedSounds
      { soundId: 'fire-alarm', confidence: 0.8 },
      { soundId: 'fire-alarm', confidence: 0.82 },
      { soundId: 'fire-alarm', confidence: 0.84 },
      { soundId: 'fire-alarm', confidence: 0.83 },
      { soundId: 'fire-alarm', confidence: 0.85 }, // 5th window (~2.9s) -> accepted!
    ];

    const hook = createSoundClassifier({
      classifierFactory: () => ({
        init: async () => {},
        classify: async () => predictions.shift() ?? null,
        dispose,
      }),
      connectChunker: ({ onChunk, hopSize }) => {
        capturedOnChunk = onChunk;
        capturedHopSize = hopSize;
        return disconnect;
      },
    });

    const onDetect = vi.fn();
    const cleanup = hook({}, 48000, ['fire-alarm'], onDetect);
    expect(capturedHopSize).toBe(7800);

    for (let i = 0; i < 5; i += 1) {
      await capturedOnChunk(new Float32Array(15600));
    }
    expect(onDetect).not.toHaveBeenCalled();

    await capturedOnChunk(new Float32Array(15600));
    expect(onDetect).toHaveBeenCalledTimes(1);
    expect(onDetect.mock.calls[0][0]).toMatchObject({
      soundId: 'fire-alarm',
      confidence: 0.85,
      source: 'model',
    });

    cleanup();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('emits category-off via onOtherSound without calling onDetect', async () => {
    let capturedOnChunk = null;
    const onOtherSound = vi.fn();
    const onDetect = vi.fn();

    const predictions = [
      { soundId: 'doorbell', confidence: 0.88 },
      { soundId: 'doorbell', confidence: 0.91 },
      { soundId: 'doorbell', confidence: 0.93 },
    ];

    const hook = createSoundClassifier({
      classifierFactory: () => ({
        init: async () => {},
        classify: async () => predictions.shift() ?? null,
        dispose: vi.fn(),
      }),
      connectChunker: ({ onChunk }) => {
        capturedOnChunk = onChunk;
        return vi.fn();
      },
      onOtherSound,
    });

    const cleanup = hook({}, 48000, ['fire-alarm'], onDetect);

    await capturedOnChunk(new Float32Array(15600));
    await capturedOnChunk(new Float32Array(15600));
    await capturedOnChunk(new Float32Array(15600));

    expect(onDetect).not.toHaveBeenCalled();
    expect(onOtherSound).toHaveBeenCalledTimes(1);
    expect(onOtherSound).toHaveBeenCalledWith({
      kind: 'category-off',
      soundId: 'doorbell',
      label: 'Doorbell',
    });

    cleanup();
  });

  it('ignores late classifications after cleanup is called', async () => {
    let capturedOnChunk = null;
    let resolveClassify = null;

    const hook = createSoundClassifier({
      classifierFactory: () => ({
        init: async () => {},
        classify: () => new Promise((r) => { resolveClassify = r; }),
        dispose: vi.fn(),
      }),
      stabilizerFactory: () => ({
        push: (c) => ({ ...c, timestamp: 1, source: 'model' }),
        reset: vi.fn(),
      }),
      connectChunker: ({ onChunk }) => {
        capturedOnChunk = onChunk;
        return vi.fn();
      },
    });

    const onDetect = vi.fn();
    const cleanup = hook({}, 48000, ['doorbell'], onDetect);

    const pending = capturedOnChunk(new Float32Array(15600));
    cleanup();
    resolveClassify({ soundId: 'doorbell', confidence: 0.95 });
    await pending;

    expect(onDetect).not.toHaveBeenCalled();
  });

  it('forwards sudden glass-break detection via onOtherSound', async () => {
    let capturedOnChunk = null;
    const onOtherSound = vi.fn();
    const onDetect = vi.fn();

    const hook = createSoundClassifier({
      classifierFactory: () => ({
        init: async () => {},
        classifyFrame: async () => ({
          category: null,
          glassBreak: { confidence: 0.64 },
        }),
        dispose: vi.fn(),
      }),
      connectChunker: ({ onChunk }) => {
        capturedOnChunk = onChunk;
        return vi.fn();
      },
      onOtherSound,
    });

    const cleanup = hook({}, 48000, ['fire-alarm'], onDetect);
    await capturedOnChunk(new Float32Array(15600));

    expect(onDetect).not.toHaveBeenCalled();
    expect(onOtherSound).toHaveBeenCalledWith({
      kind: 'glass-break',
      confidence: 0.64,
    });
    cleanup();
  });
});
