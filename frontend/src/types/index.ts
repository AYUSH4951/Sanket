export type ScreenId =
  | 'splash'
  | 'home'
  | 'talk-mode'
  | 'sign-to-speech'
  | 'speech-to-text'
  | 'quick-phrases'
  | 'alert-mode'
  | 'alert-detected'
  | 'settings';

export type LanguageCode = 'en-IN' | 'hi-IN' | 'en-US';

export type SignLanguage = 'ISL' | 'ASL';

export type SoundCategoryId =
  | 'doorbell'
  | 'baby-cry'
  | 'fire-alarm'
  | 'vehicle-horn';

export type AlertSeverity = 'info' | 'warning' | 'emergency';

export interface SoundCategoryConfig {
  id: SoundCategoryId;
  label: string;
  alertTitle: string;
  description: string;
  guidance: string;
  severity: AlertSeverity;
  vibrationPattern: number[];
}

export interface DetectedAlert {
  soundId: SoundCategoryId;
  label: string;
  alertTitle: string;
  severity: AlertSeverity;
  confidence: number;
  detectedAt: number;
  source: 'model' | 'demo';
  guidance: string;
}

export interface QuickPhrase {
  id: string;
  label: string;
  spokenText: Record<LanguageCode, string>;
  category: 'emergency' | 'medical' | 'daily';
  urgent?: boolean;
}

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  ttsLang: string;
  speechLang: string;
}

export type PermissionStateValue =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported'
  | 'unknown';

export interface AppSettings {
  language: LanguageCode;
  signLanguage: SignLanguage;
  voiceOutput: boolean;
  vibrationAlerts: boolean;
  flashAlerts: boolean;
  enabledSounds: Record<SoundCategoryId, boolean>;
}

export interface SignFrameInput {
  imageData?: ImageData;
  width: number;
  height: number;
  timestamp: number;
  demoLabel?: string;
}

export interface SignPrediction {
  label: string;
  confidence: number;
}

export type SignModelPredictor = (
  frame: SignFrameInput,
) => Promise<SignPrediction>;

export interface SoundDetectionEvent {
  soundId: SoundCategoryId;
  confidence: number;
  timestamp: number;
  source: 'model' | 'demo';
}

export type SoundDetectionCallback = (event: SoundDetectionEvent) => void;

export type SoundClassifierHook = (
  analyser: AnalyserNode,
  sampleRate: number,
  selectedSounds: SoundCategoryId[],
  onDetect: SoundDetectionCallback,
) => () => void;
