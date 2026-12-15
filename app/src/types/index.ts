export type ScreenId =
  | 'splash'
  | 'home'
  | 'talk-mode'
  | 'sign-to-speech'
  | 'speech-to-text'
  | 'quick-phrases'
  | 'type-to-talk'
  | 'alert-mode'
  | 'alert-detected'
  | 'settings';

export type LanguageCode = 'en-IN' | 'hi-IN' | 'en-US';

export type SoundCategoryId =
  | 'doorbell'
  | 'baby-cry'
  | 'fire-alarm'
  | 'vehicle-horn';

export type AlertSeverity = 'info' | 'warning' | 'emergency';

export interface SoundCategoryConfig {
  id: SoundCategoryId;
  labelKey: string;
  alertTitleKey: string;
  descriptionKey: string;
  guidanceKey: string;
  severity: AlertSeverity;
  vibrationPattern: number[];
  vibrationTimeoutMs?: number;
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
  labelKey?: string;
  spokenText: Record<LanguageCode, string>;
  category: 'emergency' | 'medical' | 'daily';
  urgent?: boolean;
  custom?: boolean;
  pinned?: boolean;
  createdAt?: number;
}

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nameKey?: string;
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
  voiceOutput: boolean;
  vibrationAlerts: boolean;
  flashAlerts: boolean;
  autoMonitorAlerts: boolean;
  enabledSounds: Record<SoundCategoryId, boolean>;
}

export interface SignFrameInput {
  imageData?: ImageData;
  width: number;
  height: number;
  timestamp: number;
  demoLabel?: string;
}

export interface SignCandidate {
  label: string;
  confidence: number;
}

export interface SignDetectionInfo {
  lh: boolean;
  rh: boolean;
  pose: boolean;
}

export interface SignDebugInfo {
  frames: number;
  trim_len: number;
  hands_detected: number;
  hand_ratio: number;
  raw_top5: SignCandidate[];
  vocab_mass: number;
  restricted_top3: SignCandidate[];
  reason: string;
}

export interface SignPrediction {
  label: string;
  confidence: number;
  isFinal?: boolean;
  committed?: boolean;
  rejected?: boolean;
  segmentId?: number;
  glosses?: string[];
  top3?: SignCandidate[];
  detection?: SignDetectionInfo;
  debug?: SignDebugInfo;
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
