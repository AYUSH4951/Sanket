import { connectAudioChunker } from './audioChunker.js';
import {
  computeRmsFromTimeDomain,
  computeSpectralCentroidHz,
  createOtherSoundTracker,
} from './otherSoundMonitor.ts';
import { createSoundStabilizer } from './soundStabilizer.js';
import { createYamnetClassifier } from './yamnetModel.js';

const SOUND_LABELS = {
  doorbell: 'Doorbell',
  'baby-cry': 'Baby Cry',
  'fire-alarm': 'Fire Alarm',
  'vehicle-horn': 'Vehicle Horn',
};

const ANALYSER_POLL_MS = 100;

/**
 * Create a SoundClassifierHook compatible with `registerSoundClassifier` in
 * `services/sound/soundAlertService.ts`.
 *
 * @param {object} [deps]
 * @param {() => { init: () => Promise<void>, classify: (chunk: Float32Array) => Promise<any>, classifyFrame?: (chunk: Float32Array) => Promise<any>, dispose: () => void }} [deps.classifierFactory]
 * @param {(opts?: { selectedSounds?: string[] }) => { push: (c: any) => any, reset: () => void }} [deps.stabilizerFactory]
 * @param {typeof connectAudioChunker} [deps.connectChunker]
 * @param {(notice: any) => void} [deps.onOtherSound]
 * @param {() => any} [deps.otherTrackerFactory]
 */
export function createSoundClassifier({
  classifierFactory = createYamnetClassifier,
  stabilizerFactory = createSoundStabilizer,
  connectChunker = connectAudioChunker,
  onOtherSound,
  otherTrackerFactory = createOtherSoundTracker,
} = {}) {
  return function soundClassifierHook(analyser, sampleRate, selectedSounds, onDetect) {
    let stopped = false;
    const selectedSet = new Set(Array.isArray(selectedSounds) ? selectedSounds : []);
    // Stabilize all known classes so off-category sounds also require confirmation.
    const stabilizer = stabilizerFactory({});
    const otherTracker = otherTrackerFactory();
    const model = classifierFactory();
    void model.init();

    let pollTimer = null;
    if (
      onOtherSound &&
      analyser &&
      typeof analyser.getByteTimeDomainData === 'function' &&
      typeof analyser.getByteFrequencyData === 'function'
    ) {
      const fftSize = analyser.fftSize || 1024;
      const freqCount = analyser.frequencyBinCount || fftSize / 2;
      const timeData = new Uint8Array(fftSize);
      const freqData = new Uint8Array(freqCount);

      pollTimer = setInterval(() => {
        if (stopped) return;
        analyser.getByteTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);
        const rms = computeRmsFromTimeDomain(timeData);
        const centroidHz = computeSpectralCentroidHz(freqData, sampleRate || 48000);
        const notice = otherTracker.pushSample({ rms, centroidHz });
        if (notice) {
          onOtherSound(notice);
        }
      }, ANALYSER_POLL_MS);
    }

    let isClassifying = false;
    const disconnect = connectChunker({
      analyser,
      sampleRate,
      hopSize: 7800,
      onChunk: async (chunk) => {
        if (stopped || isClassifying) return;
        isClassifying = true;
        try {
          let candidate = null;
          let glassBreak = null;
          if (typeof model.classifyFrame === 'function') {
            const out = await model.classifyFrame(chunk);
            candidate = out?.category ?? null;
            glassBreak = out?.glassBreak ?? null;
          } else {
            candidate = await model.classify(chunk);
          }

          if (stopped) return;

          if (glassBreak && onOtherSound) {
            const glassNotice = otherTracker.tryGlassBreak(glassBreak.confidence);
            if (glassNotice) {
              onOtherSound(glassNotice);
            }
          }

          const event = stabilizer.push(candidate);
          if (!event) return;

          if (selectedSet.has(event.soundId)) {
            onDetect(event);
          } else if (onOtherSound) {
            const label = SOUND_LABELS[event.soundId] ?? event.soundId;
            const notice = otherTracker.tryCategoryOff(event.soundId, label);
            if (notice) {
              onOtherSound(notice);
            }
          }
        } finally {
          isClassifying = false;
        }
      },
    });

    return () => {
      stopped = true;
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      disconnect();
      model.dispose();
      stabilizer.reset();
      otherTracker.reset();
    };
  };
}
