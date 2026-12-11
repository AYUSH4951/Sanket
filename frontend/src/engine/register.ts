import { registerSoundClassifier } from '../services/sound/soundAlertService.ts';
import { createSoundClassifier } from './ml/soundClassifier.js';

registerSoundClassifier(createSoundClassifier());
