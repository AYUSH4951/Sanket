import { stopListening } from '../sound/soundAlertService';

const DEBUG = false;
const RESTART_DELAY_MS = 250;
const IMMEDIATE_END_MS = 1000;
const MAX_IMMEDIATE_ENDS = 3;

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
      return 'Speech recognition needs internet';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied or blocked by browser settings.';
    case 'audio-capture':
      return 'No microphone found or it is in use';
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

  // Ensure no Alert Mode mic stream or AudioContext remains open before starting STT.
  stopListening();

  let recognition: SpeechRecognitionInstanceLike | null = null;
  let manuallyStopped = false;
  let isRunning = false;
  let restartTimer: number | null = null;
  let sessionStartMs = 0;
  let receivedResultInRun = false;
  let immediateEndCount = 0;
  let lastFinalIndex = -1;

  const clearRestartTimer = () => {
    if (restartTimer !== null) {
      window.clearTimeout(restartTimer);
      restartTimer = null;
    }
  };

  const startInstance = () => {
    if (manuallyStopped || isRunning) return;

    const instance = new Constructor();
    instance.continuous = true;
    instance.interimResults = true;
    instance.maxAlternatives = 1;
    instance.lang = callbacks.lang;
    recognition = instance;
    lastFinalIndex = -1;
    receivedResultInRun = false;

    instance.onstart = () => {
      isRunning = true;
      sessionStartMs = Date.now();
      callbacks.onStateChange(true);
    };

    instance.onresult = (event: SpeechRecognitionEventLike) => {
      receivedResultInRun = true;
      immediateEndCount = 0;

      let finalText = '';
      let interimText = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const alt = result[0];
        const transcript = alt?.transcript ?? '';

        if (DEBUG) {
          console.debug('[STT]', {
            isFinal: result.isFinal,
            transcript,
            confidence: alt?.confidence ?? 0,
          });
        }

        if (result.isFinal) {
          if (i > lastFinalIndex) {
            finalText += transcript;
            lastFinalIndex = i;
          }
        } else {
          interimText += transcript;
        }
      }

      callbacks.onTranscript({ finalText, interimText });
    };

    instance.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        // Restart quietly on onend when not manually stopped.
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
        isRunning = false;
        clearRestartTimer();
        callbacks.onStateChange(false);
      }
    };

    instance.onend = () => {
      isRunning = false;
      if (manuallyStopped) {
        callbacks.onStateChange(false);
        return;
      }

      const elapsed = Date.now() - sessionStartMs;
      if (!receivedResultInRun && elapsed < IMMEDIATE_END_MS) {
        immediateEndCount += 1;
      } else {
        immediateEndCount = 0;
      }

      if (immediateEndCount >= MAX_IMMEDIATE_ENDS) {
        manuallyStopped = true;
        callbacks.onError(
          'Speech recognition ended repeatedly. Tap Start Listening to try again.',
          'restart-loop',
        );
        callbacks.onStateChange(false);
        return;
      }

      clearRestartTimer();
      restartTimer = window.setTimeout(() => {
        restartTimer = null;
        startInstance();
      }, RESTART_DELAY_MS);
    };

    try {
      instance.start();
    } catch (err) {
      if (err instanceof Error && err.name === 'InvalidStateError') {
        // Guard against double-start
        return;
      }
      isRunning = false;
      throw err;
    }
  };

  startInstance();

  return {
    stop: () => {
      manuallyStopped = true;
      clearRestartTimer();
      if (recognition) {
        try {
          recognition.stop();
        } catch {
          try {
            recognition.abort();
          } catch {
            // Ignore stop errors when already closed
          }
        }
      }
      isRunning = false;
      callbacks.onStateChange(false);
    },
  };
}
