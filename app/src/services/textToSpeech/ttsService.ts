import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export interface SpeakOptions {
  lang?: string;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
  onVoiceFallback?: (fallbackLang: string) => void;
}

function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isTtsSupported(): boolean {
  return (
    isNativeCapacitor() ||
    (typeof window !== 'undefined' && 'speechSynthesis' in window)
  );
}

export function hasVoiceForLang(lang: string): boolean | null {
  if (isNativeCapacitor()) return true;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  const normalized = lang.toLowerCase();
  const base = normalized.split('-')[0];
  return voices.some((v) => {
    const vLang = v.lang.toLowerCase();
    return vLang === normalized || vLang.startsWith(base);
  });
}

export function stopSpeaking(): void {
  if (isNativeCapacitor()) {
    void TextToSpeech.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel failures on restricted browsers
    }
  }
}

function selectVoiceForLang(
  voices: SpeechSynthesisVoice[],
  lang: string,
): { voice: SpeechSynthesisVoice | null; usedFallback: boolean } {
  if (voices.length === 0) return { voice: null, usedFallback: false };
  const normalized = lang.toLowerCase();
  const exact = voices.find((v) => v.lang.toLowerCase() === normalized);
  if (exact) return { voice: exact, usedFallback: false };

  const base = normalized.split('-')[0];
  const partial = voices.find((v) => v.lang.toLowerCase().startsWith(base));
  if (partial) return { voice: partial, usedFallback: false };

  const englishFallback =
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
    voices[0];
  return { voice: englishFallback, usedFallback: true };
}

export function speakText(text: string, options: SpeakOptions = {}): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  if (isNativeCapacitor()) {
    options.onStart?.();
    void TextToSpeech.speak({
      text: trimmed,
      lang: options.lang ?? 'en-US',
      rate: options.rate ?? 0.96,
      pitch: options.pitch ?? 1.0,
      volume: 1.0,
    })
      .then(() => {
        options.onEnd?.();
      })
      .catch(() => {
        options.onError?.('errors.tts.playFailed');
      });
    return true;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.('errors.tts.unsupported');
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(trimmed);
    const targetLang = options.lang ?? 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = options.rate ?? 0.96;
    utterance.pitch = options.pitch ?? 1;

    const voices = window.speechSynthesis.getVoices();
    const { voice: matchedVoice, usedFallback } = selectVoiceForLang(
      voices,
      targetLang,
    );
    if (matchedVoice) {
      utterance.voice = matchedVoice;
      if (usedFallback) {
        utterance.lang = matchedVoice.lang || 'en-IN';
      }
    }

    if (usedFallback && targetLang.toLowerCase().startsWith('hi')) {
      options.onVoiceFallback?.(utterance.lang);
    }

    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = () => {
      options.onEnd?.();
    };
    utterance.onerror = () => {
      options.onError?.('errors.tts.playFailed');
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onError?.('errors.tts.startFailed');
    return false;
  }
}
