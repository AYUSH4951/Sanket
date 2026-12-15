import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon, type IconName } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ToggleSwitch } from '../../components/common/ToggleSwitch';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import {
  SOUND_CATEGORIES,
  getSoundCategoryConfig,
} from '../../data/soundCategories';
import { createMeterSmoother } from '../../engine/ml/meterSmoother';
import { subscribeOtherSound } from '../../engine/ml/otherSoundBus';
import { initSoundClassifierIfAvailable } from '../../engine/register';
import { useApp } from '../../hooks/useApp';
import i18n from '../../i18n';
import { resolveServiceError } from '../../i18n/errorMessage';
import {
  GLASS_BREAK_VIBRATION_PATTERN,
  requestAlertNotificationPermission,
  sendBrowserAlertNotification,
  stopVibration,
  triggerVibration,
} from '../../services/notifications/alertFeedbackService';
import {
  getSanketAlertPlugin,
  isNativeAndroidAlertSupported,
} from '../../services/notifications/sanketAlertBridge';
import { queryMediaPermission } from '../../services/permissions/permissionsService';
import {
  attachNativeAudioListeners,
  getNativeMicPermissionState,
  isBackgroundMonitoringActive,
  isMicrophoneSupported,
  isSoundModelConnected,
  requestMicrophonePermission,
  startListening,
  stopListening,
  subscribeAudioLevel,
  subscribeMonitoringError,
  subscribeMonitoringState,
  updateMonitoringSounds,
} from '../../services/sound/soundAlertService';
import type {
  PermissionStateValue,
  SoundCategoryId,
  SoundDetectionEvent,
} from '../../types';

function getSoundIcon(id: SoundCategoryId): IconName {
  return id;
}

export function AlertModePage() {
  const { navigate, settings, updateSettings, toggleSoundCategory, triggerAlert } =
    useApp();
  const { t } = useTranslation();
  const [permission, setPermission] = useState<PermissionStateValue>('unknown');
  const [monitoring, setMonitoring] = useState(false);
  const [starting, setStarting] = useState(false);
  const [alertVibrating, setAlertVibrating] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otherNotice, setOtherNotice] = useState<string | null>(null);
  const autoStartAttemptedRef = useRef(false);
  const monitoringRef = useRef(false);
  const vibrationEnabledRef = useRef(settings.vibrationAlerts);
  const noticeTimerRef = useRef<number | null>(null);
  const meterSmootherRef = useRef(createMeterSmoother());
  const meterFillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    vibrationEnabledRef.current = settings.vibrationAlerts;
  }, [settings.vibrationAlerts]);

  useEffect(() => {
    monitoringRef.current = monitoring;
    if (!monitoring && noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, [monitoring]);

  const micSupported = isMicrophoneSupported();
  const nativeBackground = isNativeAndroidAlertSupported();

  const selectedSounds = useMemo(
    () =>
      SOUND_CATEGORIES.filter((cat) => settings.enabledSounds[cat.id]).map(
        (cat) => cat.id,
      ),
    [settings.enabledSounds],
  );

  const handleDetection = useCallback(
    (event: SoundDetectionEvent) => {
      updateSettings({ autoMonitorAlerts: false });
      stopListening();
      setMonitoring(false);
      setOtherNotice(null);
      const category = getSoundCategoryConfig(event.soundId);
      void sendBrowserAlertNotification(
        i18n.t(category.alertTitleKey),
        i18n.t(category.guidanceKey),
        `sanket-alert-${category.id}`,
      );
      triggerAlert({
        soundId: category.id,
        label: i18n.t(category.labelKey),
        alertTitle: i18n.t(category.alertTitleKey),
        severity: category.severity,
        confidence: event.confidence,
        detectedAt: event.timestamp,
        source: event.source,
        guidance: i18n.t(category.guidanceKey),
      });
    },
    [triggerAlert, updateSettings],
  );

  useEffect(() => {
    void initSoundClassifierIfAvailable();

    if (nativeBackground) {
      void getNativeMicPermissionState().then((s) => {
        if (s) setPermission(s);
      });
      void isBackgroundMonitoringActive().then((active) => {
        setMonitoring(active);
        if (active) {
          void attachNativeAudioListeners();
        }
      });
      const alertPlugin = getSanketAlertPlugin();
      if (alertPlugin) {
        void alertPlugin.isAlertVibrating().then((s) => {
          setAlertVibrating(Boolean(s?.vibrating));
        }).catch(() => {});
      }
    } else {
      void queryMediaPermission('microphone').then(setPermission);
    }

    const unsubscribeMonitoring = subscribeMonitoringState((active) => {
      setMonitoring(active);
    });
    const unsubscribeError = subscribeMonitoringError((msg) => {
      setErrorMsg(resolveServiceError(i18n.t.bind(i18n), msg, 'alertMode.startFailed'));
      setMonitoring(false);
    });
    const smoother = meterSmootherRef.current;
    const unsubscribeLevel = subscribeAudioLevel((raw) => {
      const next = smoother.push(raw);
      if (meterFillRef.current) {
        meterFillRef.current.style.width = `${(smoother.getSmoothed() * 100).toFixed(1)}%`;
      }
      if (next !== null) {
        setAudioLevel(next);
      }
    });
    const unsubscribeOther = subscribeOtherSound((notice) => {
      if (!monitoringRef.current) return;
      if (notice.kind === 'unknown') {
        return;
      }

      let text: string;
      if (notice.kind === 'glass-break') {
        text = i18n.t('alertMode.otherSoundGlassBreak');
        if (vibrationEnabledRef.current) {
          triggerVibration(GLASS_BREAK_VIBRATION_PATTERN);
        }
      } else {
        const category = SOUND_CATEGORIES.find(
          (item) => item.id === notice.soundId,
        );
        text = i18n.t('alertMode.otherSoundCategoryOff', {
          label: category ? i18n.t(category.labelKey) : notice.label,
        });
      }

      setOtherNotice(text);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        setOtherNotice(null);
        noticeTimerRef.current = null;
      }, 5000);
    });

    return () => {
      unsubscribeMonitoring();
      unsubscribeError();
      unsubscribeLevel();
      unsubscribeOther();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      stopListening({ stopBackground: false });
    };
  }, [nativeBackground]);

  useEffect(() => {
    const tryAutoResume = async () => {
      if (
        monitoringRef.current ||
        !settings.autoMonitorAlerts ||
        !micSupported ||
        selectedSounds.length === 0
      ) {
        return;
      }
      const micState = nativeBackground
        ? ((await getNativeMicPermissionState()) ?? 'unknown')
        : await queryMediaPermission('microphone');
      setPermission(micState);
      if (micState !== 'granted') return;
      try {
        await startListening(selectedSounds, handleDetection, {
          notifTitle: i18n.t('alertMode.backgroundNotifTitle'),
          notifBody: i18n.t('alertMode.backgroundNotifBody'),
          stopLabel: i18n.t('alertMode.backgroundStopAction'),
        });
        setMonitoring(true);
        setErrorMsg(null);
      } catch {
        // User gesture may be required
      }
    };

    if (!autoStartAttemptedRef.current) {
      autoStartAttemptedRef.current = true;
      void tryAutoResume();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && settings.autoMonitorAlerts) {
        void tryAutoResume();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    handleDetection,
    micSupported,
    nativeBackground,
    selectedSounds,
    settings.autoMonitorAlerts,
  ]);

  const handleToggleMonitoring = async () => {
    setErrorMsg(null);

    if (monitoring) {
      updateSettings({ autoMonitorAlerts: false });
      stopListening();
      setMonitoring(false);
      setOtherNotice(null);
      return;
    }

    if (selectedSounds.length === 0) {
      setErrorMsg(t('alertMode.selectCategoryFirst'));
      return;
    }

    setStarting(true);
    try {
      await startListening(selectedSounds, handleDetection, {
        notifTitle: t('alertMode.backgroundNotifTitle'),
        notifBody: t('alertMode.backgroundNotifBody'),
        stopLabel: t('alertMode.backgroundStopAction'),
      });
      updateSettings({ autoMonitorAlerts: true });
      if (!nativeBackground) {
        void requestAlertNotificationPermission();
      }
      setMonitoring(true);
      setPermission('granted');
    } catch (err) {
      setErrorMsg(resolveServiceError(t, err, 'alertMode.startFailed'));
      const state = nativeBackground
        ? ((await getNativeMicPermissionState()) ?? 'denied')
        : await queryMediaPermission('microphone');
      setPermission(state);
      setMonitoring(false);
    } finally {
      setStarting(false);
    }
  };

  const handleRequestMic = async () => {
    setErrorMsg(null);
    try {
      await requestMicrophonePermission();
      setPermission('granted');
    } catch (err) {
      setErrorMsg(resolveServiceError(t, err, 'alertMode.micPermissionError'));
      const state = nativeBackground
        ? ((await getNativeMicPermissionState()) ?? 'denied')
        : await queryMediaPermission('microphone');
      setPermission(state);
    }
  };

  const handleToggleCategory = (categoryId: SoundCategoryId) => {
    const nextEnabled = SOUND_CATEGORIES.filter((cat) =>
      cat.id === categoryId
        ? !settings.enabledSounds[cat.id]
        : settings.enabledSounds[cat.id],
    ).map((cat) => cat.id);
    toggleSoundCategory(categoryId);
    if (monitoring) {
      void updateMonitoringSounds(nextEnabled);
    }
  };

  const modelConnected = isSoundModelConnected();

  return (
    <AppShell
      header={
        <TopBar
          title={t('alertMode.title')}
          subtitle={t('alertMode.subtitle')}
          onBack={() => navigate('home')}
          backLabel={t('common.backToHome')}
          rightSlot={
            <button
              type="button"
              className="icon-btn icon-btn--compact"
              onClick={() => navigate('settings')}
              aria-label={t('common.openSettings')}
            >
              <Icon name="settings" size={20} />
            </button>
          }
        />
      }
    >
      {(monitoring || !modelConnected) && (
        <div className="row-wrap">
          {monitoring && (
            <StatusBadge
              label={t('alertMode.monitoringActive')}
              tone="success"
              live
            />
          )}
          {!modelConnected && (
            <StatusBadge label={t('common.demoMode')} tone="coral" />
          )}
        </div>
      )}

      <section
        className="surface-card"
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        aria-label={t('alertMode.monitoringControlsAria')}
      >
        <div
          className="level-meter"
          role="meter"
          aria-label={t('alertMode.levelMeterAria')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(audioLevel * 100)}
        >
          <div
            ref={meterFillRef}
            className="level-meter__fill"
            style={{
              width: `${Math.round(audioLevel * 100)}%`,
              transition: 'none',
            }}
          />
        </div>

        {alertVibrating && (
          <ActionButton
            variant="danger"
            fullWidth
            large
            onClick={() => {
              stopVibration();
              setAlertVibrating(false);
            }}
          >
            <Icon name="warning" size={22} />
            <span>{t('alertDetected.dismissAlert')}</span>
          </ActionButton>
        )}

        <ActionButton
          variant={monitoring ? 'danger' : 'primary'}
          fullWidth
          large
          onClick={() => void handleToggleMonitoring()}
          disabled={starting}
        >
          <Icon name={monitoring ? 'mic-off' : 'alert'} size={22} />
          <span>
            {monitoring
              ? t('alertMode.stopMonitoring')
              : t('alertMode.startMonitoring')}
          </span>
        </ActionButton>

        {permission === 'denied' && micSupported && (
          <ActionButton
            variant="outline"
            fullWidth
            onClick={() => void handleRequestMic()}
          >
            <Icon name="mic" size={20} />
            <span>{t('alertMode.grantMic')}</span>
          </ActionButton>
        )}

        {errorMsg && (
          <div className="feedback-note feedback-note--danger" role="alert">
            {errorMsg}
          </div>
        )}

        {otherNotice && (
          <div
            className="feedback-note feedback-note--warning"
            role="status"
            aria-live="polite"
            style={{ fontSize: '1.125rem', fontWeight: 700 }}
          >
            {otherNotice}
          </div>
        )}
      </section>

      <section
        className="settings-group"
        aria-label={t('alertMode.soundsToDetectAria')}
      >
        <h2 className="settings-group__heading">
          {t('alertMode.soundsToMonitorHeading')}
        </h2>
        <div className="sound-toggle-list">
          {SOUND_CATEGORIES.map((category) => {
            const enabled = settings.enabledSounds[category.id];
            const categoryLabel = t(category.labelKey);
            return (
              <div key={category.id} className="sound-toggle-item">
                <div className="sound-toggle-item__info">
                  <div className="sound-toggle-item__icon" aria-hidden="true">
                    <Icon name={getSoundIcon(category.id)} size={22} />
                  </div>
                  <div className="setting-row__text">
                    <span className="setting-row__title">{categoryLabel}</span>
                  </div>
                </div>
                <ToggleSwitch
                  checked={enabled}
                  onToggle={() => handleToggleCategory(category.id)}
                  label={t('alertMode.monitorCategory', {
                    label: categoryLabel,
                  })}
                />
              </div>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
