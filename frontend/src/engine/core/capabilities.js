/**
 * Browser capability detection for Sanket core modules.
 */

/**
 * Detect available Web APIs and secure context status.
 * @param {any} [env=globalThis] Optional global/window environment override for testing
 * @returns {{
 *   vibrate: boolean,
 *   wakeLock: boolean,
 *   speechSynthesis: boolean,
 *   speechRecognition: boolean,
 *   webkitSpeechRecognition: boolean,
 *   getUserMedia: boolean,
 *   audioWorklet: boolean,
 *   secureContext: boolean,
 * }}
 */
export function getCapabilities(env = globalThis) {
  const nav = env?.navigator;
  const hasStandardSR = typeof env?.SpeechRecognition === 'function';
  const hasWebkitSR = typeof env?.webkitSpeechRecognition === 'function';

  return {
    vibrate: typeof nav?.vibrate === 'function',
    wakeLock: typeof nav?.wakeLock?.request === 'function',
    speechSynthesis: Boolean(env?.speechSynthesis && typeof env.speechSynthesis.speak === 'function'),
    speechRecognition: hasStandardSR || hasWebkitSR,
    webkitSpeechRecognition: hasWebkitSR,
    getUserMedia: typeof nav?.mediaDevices?.getUserMedia === 'function',
    audioWorklet: Boolean(
      typeof env?.AudioWorkletNode === 'function' || env?.AudioContext?.prototype?.audioWorklet
    ),
    secureContext: Boolean(env?.isSecureContext),
  };
}
