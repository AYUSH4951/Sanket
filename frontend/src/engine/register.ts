import { registerSignModelPredictor } from '../services/signRecognition/signRecognitionService.ts';
import { registerSoundClassifier } from '../services/sound/soundAlertService.ts';
import { createSignPredictor } from './ml/signPredictor.ts';
import { createSoundClassifier } from './ml/soundClassifier.js';

registerSoundClassifier(createSoundClassifier());
registerSignModelPredictor(createSignPredictor());
