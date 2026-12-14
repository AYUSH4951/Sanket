import { useEffect, useState } from 'react';
import {
  hasVoiceForLang,
  isTtsSupported,
} from '../services/textToSpeech/ttsService';

/**
 * Returns true when Hindi (`hi-IN`) is active, browser TTS voices are loaded,
 * and no Hindi voice is available on the device.
 */
export function useHindiVoiceMissing(language: string): boolean {
  const [hasHindiVoice, setHasHindiVoice] = useState<boolean | null>(() =>
    hasVoiceForLang('hi-IN'),
  );

  useEffect(() => {
    if (language !== 'hi-IN' || !isTtsSupported()) {
      return;
    }

    const update = () => {
      setHasHindiVoice(hasVoiceForLang('hi-IN'));
    };

    update();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', update);
      return () => {
        synth.removeEventListener('voiceschanged', update);
      };
    }
    return undefined;
  }, [language]);

  return language === 'hi-IN' && hasHindiVoice === false;
}
