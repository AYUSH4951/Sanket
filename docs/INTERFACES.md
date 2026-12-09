// core/bus.js — on(event, fn) → unsubscribe, emit(event, payload)
// Events: 'alert', 'alert:clear', 'sign:state', 'sign:word', 'sign:sentence',
//         'caption:partial', 'caption:final', 'speech:speaking', 'perm:change', 'error'

// core/alerts.js
triggerAlert({ id: 'doorbell', label: 'DOORBELL', severity: 'high' })
clearAlert()

// core/speech.js
speak(text, { lang = 'en-IN' })      stopSpeaking()      getVoices()
startCaptions({ lang, onPartial, onFinal, onError }) → { stop() }
sttCapabilities() → { available, onDevice, note }

// ml/soundDetector.js
createSoundDetector({ enabledIds, onDetect }) → { start(), stop() }
// onDetect({ id, label, confidence })   (already stabilized)

// ml/signSession.js   (replaces predictSign(frame))
createSignSession({ videoEl, onState, onWord, onSentence }) → { start(), stop(), clear(), undo() }
// onState: 'IDLE' | 'SIGNING' | 'PROCESSING'
// onWord({ word, confidence })   onSentence({ text, words })
// The mock emits fake words on a timer. The real one wraps the Python backend.

// core/storage.js
getSettings() → { enabledSounds, lang, theme, textScale, schemaVersion }
updateSettings(patch)