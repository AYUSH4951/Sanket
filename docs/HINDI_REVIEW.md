# Hindi Translation Review Checklist

Please have a native Hindi speaker review the keys below in [`frontend/src/i18n/hi.json`](../frontend/src/i18n/hi.json) for clarity, tone, and everyday accessibility phrasing before merging `ISL-app` to `main`.

## 1. High-Priority Safety & Alert Strings
- `sounds.doorbell.*` (`label`, `alertTitle`, `description`, `guidance`)
- `sounds.babyCry.*` (`label`, `alertTitle`, `description`, `guidance`)
- `sounds.fireAlarm.*` (`label`, `alertTitle`, `description`, `guidance`)
- `sounds.vehicleHorn.*` (`label`, `alertTitle`, `description`, `guidance`)
- `alertDetected.emergencyAlert`, `alertDetected.urgentSoundAlert`, `alertDetected.soundAlert`, `alertDetected.dismissAlert`
- `alertMode.otherSoundCategoryOff`, `alertMode.otherSoundHighPitch`, `alertMode.otherSoundLoud`
- `alertMode.keepOpenTitle`, `alertMode.keepOpenBody`

## 2. Permissions, Speech & Service Errors
- `errors.media.*` (`cameraInsecureContext`, `micInsecureContext`, `cameraDenied`, `micDenied`, `cameraBusy`, `micBusy`, `cameraOverconstrained`, `micOverconstrained`, `cameraSecurity`, `micSecurity`, `cameraUnsupported`, `micUnsupported`, `webAudioUnsupported`)
- `errors.speech.*` (`network`, `permissionDenied`, `audioCapture`, `generic`, `unsupported`, `restartLoop`)
- `errors.tts.*` (`unsupported`, `playFailed`, `startFailed`, `hindiVoiceFallback`)
- `errors.sign.*` (`modelNotConnected`, `serverUnreachable`)
- `permissions.*` (`granted`, `denied`, `prompt`, `unsupported`, `unknown`)
- `speechToText.unsupportedNotice`, `speechToText.offlineNotice`, `speechToText.languageFollowNote`

## 3. Core Communication Screens
- `common.appName` (`संकेत` vs keeping `SANKET` in header wordmark)
- `home.talkModeDesc`, `home.alertModeDesc`, `home.privacyNote`
- `talkMode.*` (`signToSpeechTitle`, `speechToTextTitle`, `quickPhrasesTitle`, `typeToTalkTitle`, and descriptions)
- `quickPhrases.*` (`starterLiveAt`, `starterWriteDown`, `starterAppointment`, `phrasePlaceholder`, `pin`, `unpin`)
- `typeToTalk.*` (`title`, `tabSpeak`, `tabReply`, `listenerEmptyHint`, `letThemReply`, `myTurnSpeak`, `shortcuts.*`)
- `signToSpeech.*` (`demoTitle`, `demoFallbackTitle`, `demoBodyPrefix`, `demoBodySuffix`, `rawGlosses`, `topGuess`)
- `settings.*` (`aboutDesc`, `aslAttributionPrefix`, `aslAttributionSuffix`, `privacyDesc`, `clearCachedData`)

## 4. Sign Word Mappings (`signWords.*`)
Verify natural single-word Hindi equivalents for ASL/ISL glosses, especially context-sensitive or shortened glosses:
- Pronoun & verb glosses: `signWords.minemy`, `signWords.yourself`, `signWords.weus`, `signWords.hesheit`, `signWords.haveto`, `signWords.callonphone`, `signWords.can`, `signWords.will`
- Polysemous words: `signWords.fine` (`ठीक`), `signWords.light` (`हल्का`), `signWords.mad` (`गुस्सा`), `signWords.cold` (`ठंडा`), `signWords.warm` (`गुनगुना`), `signWords.hard`, `signWords.potty` (`शौचालय`)
- Family & greetings: `signWords.grandma`, `signWords.grandpa`, `signWords.goodmorning`, `signWords.goodafternoon`, `signWords.goodevening`, `signWords.goodnight`, `signWords.howareyou`
- Compound ISL/ASL tags: `signWords.biglarge`, `signWords.smalllittle`, `signWords.trainticket`, `signWords.trainstation`, `signWords.tshirt`
