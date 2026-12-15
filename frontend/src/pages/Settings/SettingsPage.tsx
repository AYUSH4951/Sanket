import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ToggleSwitch } from '../../components/common/ToggleSwitch';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { SUPPORTED_LANGUAGES } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import { resolveServiceError } from '../../i18n/errorMessage';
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
import type { LanguageCode, PermissionStateValue } from '../../types';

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
  const { t } = useTranslation();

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
      setFeedback(t('settings.cameraGranted'));
    } catch (err) {
      setPermError(resolveServiceError(t, err, 'settings.cameraVerifyError'));
      setCameraPerm(await queryMediaPermission('camera'));
    }
  };

  const handleCheckMic = async () => {
    setPermError(null);
    setFeedback(null);
    try {
      await requestMicrophonePermission();
      setMicPerm('granted');
      setFeedback(t('settings.micGranted'));
    } catch (err) {
      setPermError(resolveServiceError(t, err, 'settings.micVerifyError'));
      setMicPerm(await queryMediaPermission('microphone'));
    }
  };

  const handleClearCachedData = async () => {
    setPermError(null);
    await resetAllData();
    setCachedCount(await getCacheCount());
    setFeedback(t('settings.dataCleared'));
  };

  const signStatus = isSignModelConnected()
    ? t('common.connected')
    : t('common.demoModeReady');
  const soundStatus = isSoundModelConnected()
    ? t('common.connected')
    : t('common.demoModeReady');

  return (
    <AppShell
      header={
        <TopBar
          title={t('settings.title')}
          subtitle={t('settings.subtitle')}
          onBack={() => goBack('home')}
          backLabel={t('common.back')}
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

      <section
        className="settings-group"
        aria-label={t('settings.communicationAria')}
      >
        <h2 className="settings-group__heading">
          {t('settings.communicationHeading')}
        </h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div className="setting-row">
            <div className="setting-row__text">
              <label htmlFor="language-select" className="setting-row__title">
                {t('settings.languageLabel')}
              </label>
              <span className="setting-row__desc">
                {t('settings.languageDesc')}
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
              <span className="setting-row__title">
                {t('settings.voiceOutputLabel')}
              </span>
              <span className="setting-row__desc">
                {t('settings.voiceOutputDesc')}
              </span>
            </div>
            <ToggleSwitch
              checked={settings.voiceOutput}
              onToggle={() =>
                updateSettings({ voiceOutput: !settings.voiceOutput })
              }
              label={t('settings.voiceOutputAria')}
            />
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">
                {t('settings.vibrationLabel')}
              </span>
              <span className="setting-row__desc">
                {isVibrationSupported()
                  ? t('settings.vibrationSupportedDesc')
                  : t('settings.vibrationUnsupportedDesc')}
              </span>
            </div>
            <ToggleSwitch
              checked={settings.vibrationAlerts}
              onToggle={() =>
                updateSettings({ vibrationAlerts: !settings.vibrationAlerts })
              }
              label={t('settings.vibrationAria')}
            />
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">
                {t('settings.flashLabel')}
              </span>
              <span className="setting-row__desc">
                {t('settings.flashDesc')}
              </span>
            </div>
            <ToggleSwitch
              checked={settings.flashAlerts}
              onToggle={() =>
                updateSettings({ flashAlerts: !settings.flashAlerts })
              }
              label={t('settings.flashAria')}
            />
          </div>
        </div>
      </section>

      <section
        className="settings-group"
        aria-label={t('settings.permissionsAria')}
      >
        <h2 className="settings-group__heading">
          {t('settings.permissionsHeading')}
        </h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">
                {t('settings.cameraAccess')}
              </span>
              <span className="setting-row__desc">
                {t('settings.cameraDesc', {
                  perm: t(`permissions.${cameraPerm}`),
                })}
              </span>
            </div>
            <ActionButton
              variant="outline"
              onClick={() => void handleCheckCamera()}
            >
              {t('common.check')}
            </ActionButton>
          </div>

          <div className="setting-row">
            <div className="setting-row__text">
              <span className="setting-row__title">
                {t('settings.micAccess')}
              </span>
              <span className="setting-row__desc">
                {t('settings.micDesc', {
                  perm: t(`permissions.${micPerm}`),
                })}
              </span>
            </div>
            <ActionButton
              variant="outline"
              onClick={() => void handleCheckMic()}
            >
              {t('common.check')}
            </ActionButton>
          </div>
        </div>
      </section>

      <section
        className="settings-group"
        aria-label={t('settings.offlineStorageAria')}
      >
        <h2 className="settings-group__heading">
          {t('settings.offlineStorageHeading')}
        </h2>
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="row-wrap">
            <StatusBadge
              label={t('settings.connectionStatus', {
                status: isOnline ? t('common.online') : t('common.offline'),
              })}
              tone={isOnline ? 'success' : 'warning'}
              live={isOnline}
            />
            <StatusBadge
              label={t('settings.cachedFiles', { count: cachedCount })}
              tone="neutral"
            />
            {isInstalled && (
              <StatusBadge label={t('settings.pwaInstalled')} tone="success" />
            )}
          </div>

          {canInstall && (
            <ActionButton
              variant="teal"
              fullWidth
              onClick={() => void promptInstall()}
            >
              <Icon name="download" size={20} />
              <span>{t('settings.installSanketApp')}</span>
            </ActionButton>
          )}

          <ActionButton
            variant="ghost"
            fullWidth
            onClick={() => void handleClearCachedData()}
          >
            <Icon name="trash" size={20} />
            <span>{t('settings.clearCachedData')}</span>
          </ActionButton>
        </div>
      </section>

      <section
        className="settings-group"
        aria-label={t('settings.aboutAria')}
      >
        <h2 className="settings-group__heading">
          {t('settings.aboutHeading')}
        </h2>
        <div
          className="surface-card surface-card--tinted"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <p style={{ fontWeight: 800, color: 'var(--color-deep-teal)' }}>
            {t('settings.versionTitle')}
          </p>
          <p style={{ fontSize: '0.9rem' }}>{t('settings.aboutDesc')}</p>
          <p style={{ fontSize: '0.84375rem', color: 'var(--color-text-muted)' }}>
            {t('settings.modelStatusLine', { signStatus, soundStatus })}
          </p>
          <p style={{ fontSize: '0.84375rem', color: 'var(--color-text-muted)' }}>
            {t('settings.aslAttributionPrefix')} <code>asl-signs</code>{' '}
            {t('settings.aslAttributionSuffix')}
          </p>
          <p style={{ fontSize: '0.84375rem', color: 'var(--color-text-muted)' }}>
            {t('settings.privacyDesc')}
          </p>
        </div>
      </section>
    </AppShell>
  );
}
