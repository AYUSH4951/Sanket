import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import i18n, { mapSettingsLanguage } from '../i18n';
import {
  clearCachedAppData,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from '../services/offline/offlineService';
import type {
  AppSettings,
  DetectedAlert,
  ScreenId,
  SoundCategoryId,
} from '../types';
import { AppContext } from './appContextDef';

const VALID_SCREENS = new Set<ScreenId>([
  'splash',
  'home',
  'talk-mode',
  'sign-to-speech',
  'speech-to-text',
  'quick-phrases',
  'type-to-talk',
  'alert-mode',
  'alert-detected',
  'settings',
]);

function parseHashScreen(): ScreenId {
  if (typeof window === 'undefined') return 'splash';
  const raw = window.location.hash.replace(/^#\/?/, '') as ScreenId;
  if (VALID_SCREENS.has(raw) && raw !== 'alert-detected') {
    return raw;
  }
  return 'splash';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<ScreenId>(() => parseHashScreen());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeAlert, setActiveAlert] = useState<DetectedAlert | null>(null);
  const isOnline = useOnlineStatus();
  const { canInstall, isInstalled, promptInstall } = useInstallPrompt();

  useEffect(() => {
    const lng = mapSettingsLanguage(settings.language);
    if (i18n.language !== lng) {
      void i18n.changeLanguage(lng);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = settings.language;
    }
  }, [settings.language]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashScreen();
      setScreen(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback(
    (next: ScreenId, options?: { replace?: boolean }) => {
      setScreen(next);
      if (typeof window === 'undefined') return;
      const targetHash = `#/${next}`;
      if (window.location.hash !== targetHash) {
        if (options?.replace) {
          window.history.replaceState(null, '', targetHash);
        } else {
          window.location.hash = targetHash;
        }
      }
    },
    [],
  );

  const goBack = useCallback(
    (fallback: ScreenId = 'home') => {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
        return;
      }
      navigate(fallback, { replace: true });
    },
    [navigate],
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...patch,
        enabledSounds: {
          ...prev.enabledSounds,
          ...(patch.enabledSounds ?? {}),
        },
      };
      saveSettings(next);
      return next;
    });
  }, []);

  const toggleSoundCategory = useCallback((soundId: SoundCategoryId) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        enabledSounds: {
          ...prev.enabledSounds,
          [soundId]: !prev.enabledSounds[soundId],
        },
      };
      saveSettings(next);
      return next;
    });
  }, []);

  const resetAllData = useCallback(async () => {
    await clearCachedAppData();
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const triggerAlert = useCallback(
    (alert: DetectedAlert) => {
      setActiveAlert(alert);
      navigate('alert-detected');
    },
    [navigate],
  );

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
    navigate('alert-mode', { replace: true });
  }, [navigate]);

  const value = useMemo(
    () => ({
      screen,
      navigate,
      goBack,
      settings,
      updateSettings,
      toggleSoundCategory,
      resetAllData,
      activeAlert,
      triggerAlert,
      dismissAlert,
      isOnline,
      canInstall,
      isInstalled,
      promptInstall,
    }),
    [
      screen,
      navigate,
      goBack,
      settings,
      updateSettings,
      toggleSoundCategory,
      resetAllData,
      activeAlert,
      triggerAlert,
      dismissAlert,
      isOnline,
      canInstall,
      isInstalled,
      promptInstall,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
