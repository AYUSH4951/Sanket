import {
  registerSignControls,
  registerSignModelPredictor,
} from '../services/signRecognition/signRecognitionService.ts';
import { registerSoundClassifier } from '../services/sound/soundAlertService.ts';
import { notifyOtherSound } from './ml/otherSoundBus.ts';
import { createSignClient } from './ml/signClient.ts';
import { createSignPredictor } from './ml/signPredictor.ts';
import { createSoundClassifier } from './ml/soundClassifier.js';
import { DEFAULT_MODEL_URL } from './ml/yamnetModel.js';

const signClient = createSignClient();
registerSignModelPredictor(createSignPredictor({ client: signClient }));
registerSignControls({
  undo: () => signClient.undo?.(),
  reset: () => signClient.reset(),
});

let soundInitPromise: Promise<boolean> | null = null;

export function initSoundClassifierIfAvailable(): Promise<boolean> {
  if (soundInitPromise) return soundInitPromise;
  soundInitPromise = (async () => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return false;
    }
    try {
      const res = await fetch(DEFAULT_MODEL_URL, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || !contentType.includes('application/json')) {
        return false;
      }
      registerSoundClassifier(
        createSoundClassifier({ onOtherSound: notifyOtherSound }),
      );
      return true;
    } catch {
      return false;
    }
  })();
  return soundInitPromise;
}

void initSoundClassifierIfAvailable();
