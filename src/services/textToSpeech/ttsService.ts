export interface SpeakOptions {
  lang?: string;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synthesis cancel failures on restricted browsers
  }
}

function selectVoiceForLang(
  voices: SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const normalized = lang.toLowerCase();
  const exact = voices.find((v) => v.lang.toLowerCase() === normalized);
  if (exact) return exact;

  const base = normalized.split('-')[0];
  const partial = voices.find((v) => v.lang.toLowerCase().startsWith(base));
  return partial ?? voices[0];
}

export function speakText(text: string, options: SpeakOptions = {}): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  if (!isTtsSupported()) {
    options.onError?.('Text-to-speech is not supported in this browser.');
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
    const matchedVoice = selectVoiceForLang(voices, targetLang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = () => {
      options.onEnd?.();
    };
    utterance.onerror = () => {
      options.onError?.('Unable to play speech output on this device.');
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onError?.('Unable to start speech synthesis.');
    return false;
  }
}
