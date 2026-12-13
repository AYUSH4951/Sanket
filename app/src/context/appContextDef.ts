import { createContext } from 'react';
import type {
  AppSettings,
  DetectedAlert,
  ScreenId,
  SoundCategoryId,
} from '../types';

export interface AppContextValue {
  screen: ScreenId;
  navigate: (next: ScreenId, options?: { replace?: boolean }) => void;
  goBack: (fallback?: ScreenId) => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleSoundCategory: (soundId: SoundCategoryId) => void;
  resetAllData: () => Promise<void>;
  activeAlert: DetectedAlert | null;
  triggerAlert: (alert: DetectedAlert) => void;
  dismissAlert: () => void;
  isOnline: boolean;
  canInstall: boolean;
  isInstalled: boolean;
  promptInstall: () => Promise<boolean>;
}

export const AppContext = createContext<AppContextValue | null>(null);
