import { useEffect, useState } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ToggleSwitch } from '../../components/common/ToggleSwitch';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { SUPPORTED_LANGUAGES } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import {
  startCameraStream,
  stopCameraStream,
} from '../../services/camera/cameraService';
import { isVibrationSupported } from '../../services/notifications/alertFeedbackService';
import { getCacheCount } from '../../services/offline/offlineService';
import { queryMediaPermission } from '../../services/permissions/permissionsService';
import { isSignModelConnected } from '../../services/signRecognition/signRecognitionService';
import {
  isSoundModelConnected,
  requestMicrophonePermission,
} from '../../services/sound/soundAlertService';
import type {
  LanguageCode,
  PermissionStateValue,
  SignLanguage,
} from '../../types';

export function SettingsPage() {
  const {
    goBack,
    settings,
    updateSettings,
    resetAllData,
    isOnline,
    canInstall,
    isInstalled,
    promptInstall,
  } = useApp();

  const [cameraPerm, setCameraPerm] = useState<PermissionStateValue>('unknown');
  const [micPerm, setMicPerm] = useState<PermissionStateValue>('unknown');
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      queryMediaPermission('camera'),
      queryMediaPermission('microphone'),
      getCacheCount(),
    ]).then(([cam, mic, count]) => {
      if (!active) return;
      setCameraPerm(cam);
      setMicPerm(mic);
      setCachedCount(count);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCheckCamera = async () => {
    setPermError(null);
    setFeedback(null);
    try {
      const stream = await startCameraStream('user');
      stopCameraStream(stream);
      setCameraPerm('granted');
      setFeedback('Camera permission is granted.');
    } catch (err) {
      setPermError(
        err instanceof Error ? err.message : 'Unable to verify camera access.',
      );
      setCameraPerm(await queryMediaPermission('camera'));
    }
  };

  const handleCheckMic = async () => {
    setPermError(null);
    setFeedback(null);
    try {
      await requestMicrophonePermission();
      setMicPerm('granted');
      setFeedback('Microphone permission is granted.');
    } catch (err) {
      setPermError(
        err instanceof Error
          ? err.message
          : 'Unable to verify microphone access.',
      );
      setMicPerm(await queryMediaPermission('microphone'));
    }
  };

  const handleClearCachedData = async () => {
    setPermError(null);
    await resetAllData();
    setCachedCount(await getCacheCount());
    setFeedback('Saved preferences and offline caches have been cleared.');
  };

  return (
    <AppShell
      header={
        <TopBar
          title="Settings"
          subtitle="Preferences, permissions & offline data"
          onBack={() => goBack('home')}
          backLabel="Back"
        />
      }
    >
      {feedback && (
        <div className="feedback-note feedback-note--success" role="status">
          {feedback}
        </div>
      )}
      {permError && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {permError}
        </div>
      )}

      <section className="settings-group" aria-label="Accessibility preferences">
        <h2 className="settings-group__heading">Communication & Alerts</h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div className="setting-row">
            <div className="setting-row__text">
              <label htmlFor="language-select" className="setting-row__title">
                Language Preference
              </label>
              <span className="setting-row__desc">
                Used for Speech-to-Text and spoken Quick Phrases
              </span>
            </div>
            <select
              id="language-select"
              className="select-input"
              value={settings.language}
              onChange={(e) =>
                updateSettings({ language: e.target.value as LanguageCode })
              }
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">Voice Output</span>
              <span className="setting-row__desc">
                Speak Quick Phrases and Sign predictions aloud
              </span>
            </div>
            <ToggleSwitch
              checked={settings.voiceOutput}
              onToggle={() =>
                updateSettings({ voiceOutput: !settings.voiceOutput })
              }
              label="Toggle voice output"
            />
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">Vibration Alerts</span>
              <span className="setting-row__desc">
                {isVibrationSupported()
                  ? 'Vibrate when environmental sounds are detected'
                  : 'Vibration API is not supported on this browser'}
              </span>
            </div>
            <ToggleSwitch
              checked={settings.vibrationAlerts}
              onToggle={() =>
                updateSettings({ vibrationAlerts: !settings.vibrationAlerts })
              }
              label="Toggle vibration alerts"
            />
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">Flash Screen Alerts</span>
              <span className="setting-row__desc">
                Show a high-visibility pulsing flash on detected alerts
              </span>
            </div>
            <ToggleSwitch
              checked={settings.flashAlerts}
              onToggle={() =>
                updateSettings({ flashAlerts: !settings.flashAlerts })
              }
              label="Toggle flash alerts"
            />
          </div>
        </div>
      </section>

      <section className="settings-group" aria-label="Sign recognition">
        <h2 className="settings-group__heading">Sign Recognition</h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div className="setting-row">
            <div className="setting-row__text">
              <label
                htmlFor="sign-language-select"
                className="setting-row__title"
              >
                Sign Language
              </label>
              <span className="setting-row__desc">
                Preferred sign language for Sign to Speech
              </span>
            </div>
            <select
              id="sign-language-select"
              className="select-input"
              value={settings.signLanguage}
              onChange={(e) =>
                updateSettings({
                  signLanguage: e.target.value as SignLanguage,
                })
              }
            >
              <option value="ISL">ISL — Indian Sign Language</option>
              <option value="ASL">ASL — American Sign Language</option>
            </select>
          </div>
          <p style={{ fontSize: '0.84375rem', color: 'var(--color-text-muted)' }}>
            ISL uses <code>models/isl_model.pt</code> (default). ASL requires
            <code> models/isl_model_asl.pt</code>; server-side ASL switching is
            pending.
          </p>
        </div>
      </section>

      <section className="settings-group" aria-label="Device permissions">
        <h2 className="settings-group__heading">Permissions</h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">Camera Access</span>
              <span className="setting-row__desc">
                Required for Sign to Speech ({cameraPerm})
              </span>
            </div>
            <ActionButton
              variant="outline"
              onClick={() => void handleCheckCamera()}
            >
              Check
            </ActionButton>
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">Microphone Access</span>
              <span className="setting-row__desc">
                Required for Speech to Text & Alert Mode ({micPerm})
              </span>
            </div>
            <ActionButton
              variant="outline"
              onClick={() => void handleCheckMic()}
            >
              Check
            </ActionButton>
          </div>
        </div>
      </section>

      <section className="settings-group" aria-label="Offline and storage">
        <h2 className="settings-group__heading">Offline & Storage</h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="row-wrap">
            <StatusBadge
              label={isOnline ? 'Connection: Online' : 'Connection: Offline'}
              tone={isOnline ? 'success' : 'warning'}
              live={isOnline}
            />
            <StatusBadge
              label={`Cached files: ${cachedCount}`}
              tone="neutral"
            />
            {isInstalled && (
              <StatusBadge label="PWA Installed" tone="success" />
            )}
          </div>

          {canInstall && (
            <ActionButton
              variant="teal"
              fullWidth
              onClick={() => void promptInstall()}
            >
              <Icon name="download" size={20} />
              <span>Install Sanket App</span>
            </ActionButton>
          )}

          <ActionButton
            variant="ghost"
            fullWidth
            onClick={() => void handleClearCachedData()}
          >
            <Icon name="trash" size={20} />
            <span>Clear Cached Data & Reset Preferences</span>
          </ActionButton>
        </div>
      </section>

      <section className="settings-group" aria-label="About Sanket">
        <h2 className="settings-group__heading">About Sanket</h2>
        <div
          className="surface-card surface-card--tinted"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <p style={{ fontWeight: 800, color: 'var(--color-deep-teal)' }}>
            Sanket PWA • v1.0.0
          </p>
          <p style={{ fontSize: '0.9rem' }}>
            Communication without barriers. Built as an offline-first
            accessibility and safety companion for deaf and hard-of-hearing
            users.
          </p>
          <p style={{ fontSize: '0.84375rem', color: 'var(--color-text-muted)' }}>
            {settings.signLanguage} Sign Model:{' '}
            {isSignModelConnected() ? 'Connected' : 'Demo Mode ready'} • Sound
            Alert Model:{' '}
            {isSoundModelConnected() ? 'Connected' : 'Demo Mode ready'}
          </p>
          <p style={{ fontSize: '0.84375rem', color: 'var(--color-text-muted)' }}>
            Camera and microphone data are processed locally on your device and
            never uploaded to external servers.
          </p>
        </div>
      </section>
    </AppShell>
  );
}
