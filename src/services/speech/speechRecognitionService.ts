interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onresult:
    | ((
        this: SpeechRecognitionInstanceLike,
        ev: SpeechRecognitionEventLike,
      ) => void)
    | null;
  onerror:
    | ((
        this: SpeechRecognitionInstanceLike,
        ev: SpeechRecognitionErrorEventLike,
      ) => void)
    | null;
  onend: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export interface SpeechTranscriptUpdate {
  finalText: string;
  interimText: string;
}

export interface SpeechSessionCallbacks {
  lang: string;
  onTranscript: (update: SpeechTranscriptUpdate) => void;
  onStateChange: (listening: boolean) => void;
  onError: (message: string, code: string) => void;
}

export interface SpeechSessionHandle {
  stop: () => void;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as SpeechWindow;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'network':
      return 'Speech recognition requires an active internet connection in this browser.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied or blocked by browser settings.';
    case 'audio-capture':
      return 'No microphone was detected. Check your device microphone and try again.';
    case 'no-speech':
      return 'No speech detected yet. Speak clearly near the microphone.';
    case 'aborted':
      return 'Listening stopped.';
    default:
      return 'Speech recognition encountered an issue. Please try again.';
  }
}

export function startSpeechRecognitionSession(
  callbacks: SpeechSessionCallbacks,
): SpeechSessionHandle {
  const Constructor = getSpeechRecognitionConstructor();
  if (!Constructor) {
    throw new Error(
      'Speech-to-Text is not supported in this browser. Try Chrome or Edge on Android or Desktop.',
    );
  }

  const recognition = new Constructor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.lang = callbacks.lang;

  let manuallyStopped = false;

  recognition.onstart = () => {
    callbacks.onStateChange(true);
  };

  recognition.onresult = (event: SpeechRecognitionEventLike) => {
    let finalText = '';
    let interimText = '';

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const transcript = result[0]?.transcript ?? '';
      if (result.isFinal) {
        finalText += transcript;
      } else {
        interimText += transcript;
      }
    }

    callbacks.onTranscript({ finalText, interimText });
  };

  recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
    if (event.error === 'aborted' && manuallyStopped) {
      return;
    }
    callbacks.onError(mapSpeechError(event.error), event.error);
    if (
      event.error === 'not-allowed' ||
      event.error === 'service-not-allowed' ||
      event.error === 'audio-capture' ||
      event.error === 'network'
    ) {
      manuallyStopped = true;
      callbacks.onStateChange(false);
    }
  };

  recognition.onend = () => {
    callbacks.onStateChange(false);
  };

  recognition.start();

  return {
    stop: () => {
      manuallyStopped = true;
      try {
        recognition.stop();
      } catch {
        try {
          recognition.abort();
        } catch {
          // Ignore stop errors when already closed
        }
      }
      callbacks.onStateChange(false);
    },
  };
}
