import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlashOverlay } from '../../components/alerts/FlashOverlay';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { getSoundCategoryConfig } from '../../data/soundCategories';
import { useApp } from '../../hooks/useApp';
import {
  ALERT_VIBRATION_TIMEOUT_MS,
  isVibrationSupported,
  stopVibration,
  triggerAlertVibration,
} from '../../services/notifications/alertFeedbackService';
import { getSanketAlertPlugin } from '../../services/notifications/sanketAlertBridge';

export function AlertDetectedPage() {
  const { activeAlert, dismissAlert, settings, navigate } = useApp();
  const { t } = useTranslation();
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    if (!activeAlert) {
      navigate('alert-mode', { replace: true });
      return;
    }

    let cancelled = false;
    const category = getSoundCategoryConfig(activeAlert.soundId);
    const timeoutMs = category.vibrationTimeoutMs ?? ALERT_VIBRATION_TIMEOUT_MS;
    const endAt = activeAlert.detectedAt + timeoutMs;

    let tick = 0;
    const syncCountdown = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) {
        if (tick) window.clearInterval(tick);
        stopVibration();
      }
    };
    syncCountdown();
    tick = window.setInterval(syncCountdown, 1000);

    const startFeedback = async () => {
      if (!settings.vibrationAlerts || !isVibrationSupported()) {
        return;
      }
      const plugin = getSanketAlertPlugin();
      if (plugin) {
        try {
          const status = await plugin.isAlertVibrating();
          if (status.vibrating || cancelled) {
            return;
          }
        } catch {
          // Fall through and trigger alarm vibration directly
        }
      }
      if (!cancelled) {
        triggerAlertVibration(category.vibrationPattern, timeoutMs);
      }
    };

    void startFeedback();

    return () => {
      cancelled = true;
      window.clearInterval(tick);
      stopVibration();
    };
  }, [activeAlert, navigate, settings.vibrationAlerts]);

  if (!activeAlert) {
    return null;
  }

  const severityLabel =
    activeAlert.severity === 'emergency'
      ? t('alertDetected.emergencyAlert')
      : activeAlert.severity === 'warning'
        ? t('alertDetected.urgentSoundAlert')
        : t('alertDetected.soundAlert');

  const screenClass = [
    'alert-detected-screen',
    activeAlert.severity === 'emergency'
      ? 'alert-detected-screen--emergency'
      : activeAlert.severity === 'warning'
        ? 'alert-detected-screen--warning'
        : '',
  ]
    .filter(Boolean)
    .join(' ');

  const detectedTime = new Date(activeAlert.detectedAt).toLocaleTimeString(
    settings.language,
    {
      hour: '2-digit',
      minute: '2-digit',
    },
  );

  const handleDismiss = () => {
    stopVibration();
    dismissAlert();
  };

  return (
    <AppShell hideOfflineBanner>
      <FlashOverlay
        active={settings.flashAlerts}
        severity={activeAlert.severity}
      />

      <section
        className={screenClass}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-detected-heading"
        aria-describedby="alert-detected-guidance"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span
            className={`status-badge ${
              activeAlert.severity === 'emergency'
                ? 'status-badge--danger'
                : activeAlert.severity === 'warning'
                  ? 'status-badge--warning'
                  : 'status-badge--coral'
            }`}
          >
            <Icon name="warning" size={14} />
            <span>{severityLabel}</span>
          </span>

          <span className="status-badge status-badge--neutral">
            {detectedTime} •{' '}
            {activeAlert.source === 'demo'
              ? t('common.demo')
              : `${Math.round(activeAlert.confidence * 100)}%`}
          </span>
        </div>

        <div className="alert-detected-hero">
          <div className="alert-detected-icon" aria-hidden="true">
            <Icon name={activeAlert.soundId} size={56} />
          </div>

          <h1 id="alert-detected-heading" className="alert-detected-title">
            {activeAlert.alertTitle}
          </h1>

          <p
            id="alert-detected-guidance"
            style={{
              fontSize: '1.125rem',
              fontWeight: 600,
              maxWidth: '30ch',
              color: 'var(--color-text)',
            }}
          >
            {activeAlert.guidance}
          </p>

          <div className="row-wrap" style={{ justifyContent: 'center' }}>
            {settings.flashAlerts && (
              <span className="status-badge status-badge--neutral">
                {t('alertDetected.visualFlashOn')}
              </span>
            )}
            {settings.vibrationAlerts && isVibrationSupported() && remainingSec > 0 && (
              <span className="status-badge status-badge--neutral">
                {t('alertDetected.vibrationActive')} ({remainingSec}s)
              </span>
            )}
          </div>
        </div>

        <ActionButton
          variant={activeAlert.severity === 'emergency' ? 'danger' : 'primary'}
          fullWidth
          large
          onClick={handleDismiss}
        >
          <Icon name="check" size={22} />
          <span>{t('alertDetected.dismissAlert')}</span>
        </ActionButton>
      </section>
    </AppShell>
  );
}
