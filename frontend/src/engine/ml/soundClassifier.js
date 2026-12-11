import { connectAudioChunker } from './audioChunker.js';
import { createSoundStabilizer } from './soundStabilizer.js';
import { createYamnetClassifier } from './yamnetModel.js';

/**
 * Create a SoundClassifierHook compatible with `registerSoundClassifier` in
 * `services/sound/soundAlertService.ts`.
 *
 * @param {object} [deps]
 * @param {() => { init: () => Promise<void>, classify: (chunk: Float32Array) => Promise<any>, dispose: () => void }} [deps.classifierFactory]
 * @param {(opts: { selectedSounds: string[] }) => { push: (c: any) => any, reset: () => void }} [deps.stabilizerFactory]
 * @param {typeof connectAudioChunker} [deps.connectChunker]
 */
export function createSoundClassifier({
  classifierFactory = createYamnetClassifier,
  stabilizerFactory = createSoundStabilizer,
  connectChunker = connectAudioChunker,
} = {}) {
  return function soundClassifierHook(analyser, sampleRate, selectedSounds, onDetect) {
    let stopped = false;
    const stabilizer = stabilizerFactory({ selectedSounds });
    const model = classifierFactory();
    void model.init();

    const disconnect = connectChunker({
      analyser,
      sampleRate,
      onChunk: async (chunk) => {
        if (stopped) return;
        const candidate = await model.classify(chunk);
        if (stopped || !candidate) return;
        const event = stabilizer.push(candidate);
        if (event) {
          onDetect(event);
        }
      },
    });

    return () => {
      stopped = true;
      disconnect();
      model.dispose();
      stabilizer.reset();
    };
  };
}
