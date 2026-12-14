import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { ToggleSwitch } from '../../components/common/ToggleSwitch';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { SUPPORTED_LANGUAGES } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import { isVibrationSupported } from '../../services/notifications/alertFeedbackService';
import type { LanguageCode } from '../../types';

export function SettingsPage() {
  const { goBack, settings, updateSettings, resetAllData } = useApp();
  const { t } = useTranslation();
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleClearCachedData = async () => {
    await resetAllData();
    setFeedback(t('settings.dataCleared'));
  };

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

      <section
        className="settings-group"
        aria-label={t('settings.communicationAria')}
      >
        <div
          className="surface-card"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div className="setting-row">
            <div className="setting-row__text">
              <label htmlFor="language-select" className="setting-row__title">
                {t('settings.languageLabel')}
              </label>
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
              {!isVibrationSupported() && (
                <span className="setting-row__desc">
                  {t('settings.vibrationUnsupportedDesc')}
                </span>
              )}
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
            </div>
            <ToggleSwitch
              checked={settings.flashAlerts}
              onToggle={() =>
                updateSettings({ flashAlerts: !settings.flashAlerts })
              }
              label={t('settings.flashAria')}
            />
          </div>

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
        <div
          className="surface-card surface-card--tinted"
          style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <p style={{ fontWeight: 800, color: 'var(--color-deep-teal)' }}>
            {t('settings.versionTitle')}
          </p>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            {t('settings.aboutDesc')}
          </p>
        </div>
      </section>
    </AppShell>
  );
}
