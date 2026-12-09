import { describe, it, expect } from 'vitest';
import { getCapabilities } from '../core/capabilities.js';

describe('core/capabilities', () => {
  it('returns all false on an empty/insecure environment', () => {
    expect(getCapabilities({ isSecureContext: false, navigator: {} })).toEqual({
      vibrate: false,
      wakeLock: false,
      speechSynthesis: false,
      speechRecognition: false,
      webkitSpeechRecognition: false,
      getUserMedia: false,
      audioWorklet: false,
      secureContext: false,
    });
  });

  it('detects all supported APIs when present', () => {
    const env = {
      isSecureContext: true,
      navigator: {
        vibrate: () => true,
        wakeLock: { request: async () => ({}) },
        mediaDevices: { getUserMedia: async () => ({}) },
      },
      speechSynthesis: { speak: () => {} },
      SpeechRecognition: function SpeechRecognition() {},
      AudioWorkletNode: function AudioWorkletNode() {},
    };

    expect(getCapabilities(env)).toEqual({
      vibrate: true,
      wakeLock: true,
      speechSynthesis: true,
      speechRecognition: true,
      webkitSpeechRecognition: false,
      getUserMedia: true,
      audioWorklet: true,
      secureContext: true,
    });
  });

  it('detects webkitSpeechRecognition fallback', () => {
    const env = {
      isSecureContext: true,
      navigator: {},
      webkitSpeechRecognition: function webkitSpeechRecognition() {},
    };

    const caps = getCapabilities(env);
    expect(caps.speechRecognition).toBe(true);
    expect(caps.webkitSpeechRecognition).toBe(true);
  });
});
