import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon, type IconName } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ToggleSwitch } from '../../components/common/ToggleSwitch';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import {
  getSoundCategoryConfig,
  SOUND_CATEGORIES,
} from '../../data/soundCategories';
import { createMeterSmoother } from '../../engine/ml/meterSmoother';
import { subscribeOtherSound } from '../../engine/ml/otherSoundBus';
import { initSoundClassifierIfAvailable } from '../../engine/register';
import { useApp } from '../../hooks/useApp';
import { useWakeLock } from '../../hooks/useWakeLock';
import {
  requestAlertNotificationPermission,
  sendBrowserAlertNotification,
  triggerVibration,
} from '../../services/notifications/alertFeedbackService';
import { queryMediaPermission } from '../../services/permissions/permissionsService';
import {
  isMicrophoneSupported,
  isSoundModelConnected,
  requestMicrophonePermission,
  startListening,
  stopListening,
  subscribeAudioLevel,
  triggerDemoSoundDetection,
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
  const [permission, setPermission] = useState<PermissionStateValue>('unknown');
  const [monitoring, setMonitoring] = useState(false);
  const [modelConnected, setModelConnected] = useState(() =>
    isSoundModelConnected(),
  );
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
  const { supported: wakeLockSupported, isLocked: wakeLockActive } =
    useWakeLock(monitoring);

  const selectedSounds = useMemo(
    () =>
      SOUND_CATEGORIES.filter((cat) => settings.enabledSounds[cat.id]).map(
        (cat) => cat.id,
      ),
    [settings.enabledSounds],
  );

  const handleDetection = useCallback(
    (event: SoundDetectionEvent) => {
      stopListening();
      setMonitoring(false);
      setOtherNotice(null);
      const category = getSoundCategoryConfig(event.soundId);
      void sendBrowserAlertNotification(
        category.alertTitle,
        category.guidance,
        `sanket-alert-${category.id}`,
      );
      triggerAlert({
        soundId: category.id,
        label: category.label,
        alertTitle: category.alertTitle,
        severity: category.severity,
        confidence: event.confidence,
        detectedAt: event.timestamp,
        source: event.source,
        guidance: category.guidance,
      });
    },
    [triggerAlert],
  );

  useEffect(() => {
    void initSoundClassifierIfAvailable().then((ready) => {
      if (ready || isSoundModelConnected()) {
        setModelConnected(true);
      }
    });
    void queryMediaPermission('microphone').then(setPermission);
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
      const text =
        notice.kind === 'category-off'
          ? `${notice.label} heard (alert off)`
          : notice.brightness === 'high'
            ? 'High-pitched sound detected nearby'
            : 'Loud sound detected nearby';

      setOtherNotice(text);
      if (vibrationEnabledRef.current) {
        triggerVibration([200]);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        setOtherNotice(null);
        noticeTimerRef.current = null;
      }, 5000);
    });

    return () => {
      unsubscribeLevel();
      unsubscribeOther();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      stopListening();
    };
  }, []);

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
      const micState = await queryMediaPermission('microphone');
      setPermission(micState);
      if (micState !== 'granted') return;
      try {
        await startListening(selectedSounds, handleDetection);
        setMonitoring(true);
        setErrorMsg(null);
      } catch {
        // User gesture may be required if browser suspended background audio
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
      setErrorMsg('Select at least one sound category below before monitoring.');
      return;
    }

    try {
      await startListening(selectedSounds, handleDetection);
      updateSettings({ autoMonitorAlerts: true });
      void requestAlertNotificationPermission();
      setMonitoring(true);
      setPermission('granted');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to start sound monitoring.';
      setErrorMsg(msg);
      const state = await queryMediaPermission('microphone');
      setPermission(state);
      setMonitoring(false);
    }
  };

  const handleRequestMic = async () => {
    setErrorMsg(null);
    try {
      await requestMicrophonePermission();
      setPermission('granted');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Microphone permission error.',
      );
      const state = await queryMediaPermission('microphone');
      setPermission(state);
    }
  };

  return (
    <AppShell
      header={
        <TopBar
          title="Alert Mode"
          subtitle="Environmental sound monitoring"
          onBack={() => navigate('home')}
          backLabel="Back to Home"
          rightSlot={
            <button
              type="button"
              className="icon-btn icon-btn--compact"
              onClick={() => navigate('settings')}
              aria-label="Open Settings"
            >
              <Icon name="settings" size={20} />
            </button>
          }
        />
      }
    >
      <div className="row-wrap">
        <StatusBadge
          label={monitoring ? 'Monitoring Active' : 'Monitoring Off'}
          tone={monitoring ? 'success' : 'neutral'}
          live={monitoring}
        />
        <StatusBadge
          label={modelConnected ? 'ML Model Connected' : 'Demo Mode'}
          tone={modelConnected ? 'success' : 'coral'}
        />
        <StatusBadge
          label={`Mic: ${permission}`}
          tone={
            permission === 'granted'
              ? 'success'
              : permission === 'denied'
                ? 'danger'
                : 'warning'
          }
        />
      </div>

      <section
        className="surface-card"
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        aria-label="Monitoring controls"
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
          <span style={{ fontWeight: 700, color: 'var(--color-deep-teal)' }}>
            Ambient Audio Input
          </span>
          <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>
            {monitoring
              ? wakeLockActive
                ? 'Screen kept awake'
                : wakeLockSupported
                  ? 'Listening on-device'
                  : 'Keep screen awake'
              : 'Microphone idle'}
          </span>
        </div>

        <div
          className="level-meter"
          role="meter"
          aria-label="Local microphone input level"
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

        <ActionButton
          variant={monitoring ? 'danger' : 'primary'}
          fullWidth
          large
          onClick={() => void handleToggleMonitoring()}
          disabled={!micSupported}
        >
          <Icon name={monitoring ? 'mic-off' : 'alert'} size={22} />
          <span>{monitoring ? 'Stop Monitoring' : 'Start Monitoring'}</span>
        </ActionButton>

        {permission !== 'granted' && micSupported && (
          <ActionButton
            variant="outline"
            fullWidth
            onClick={() => void handleRequestMic()}
          >
            <Icon name="mic" size={20} />
            <span>Grant Microphone Permission</span>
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

      <div className="feedback-note feedback-note--info" role="note">
        <strong>Keep Sanket open while monitoring.</strong> Your mic permission
        and listening preference are remembered and auto-resume when you reopen
        this screen (with Wake Lock keeping the screen awake). Note that
        browsers pause mic capture if the phone screen turns off or you switch
        to another app.
      </div>

      <section
        className="settings-group"
        aria-label="Sounds to detect"
      >
        <h2 className="settings-group__heading">Sounds to Monitor</h2>
        <div className="sound-toggle-list">
          {SOUND_CATEGORIES.map((category) => {
            const enabled = settings.enabledSounds[category.id];
            return (
              <div key={category.id} className="sound-toggle-item">
                <div className="sound-toggle-item__info">
                  <div className="sound-toggle-item__icon" aria-hidden="true">
                    <Icon name={getSoundIcon(category.id)} size={22} />
                  </div>
                  <div className="setting-row__text">
                    <span className="setting-row__title">{category.label}</span>
                    <span className="setting-row__desc">
                      {category.description}
                    </span>
                  </div>
                </div>
                <ToggleSwitch
                  checked={enabled}
                  onToggle={() => toggleSoundCategory(category.id)}
                  label={`Monitor ${category.label}`}
                />
              </div>
            );
          })}
        </div>
      </section>

      {!modelConnected && (
        <section
          className="surface-card surface-card--coral"
          aria-label="Sound Alert Demo Mode"
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="warning" size={20} />
            <h2 style={{ fontSize: '1rem', fontWeight: 800 }}>
              Demo Mode — Sound Model Not Connected
            </h2>
          </div>
          <p style={{ fontSize: '0.875rem', lineHeight: 1.45 }}>
            Your microphone level is live above, and automatic sound
            classification activates once teammates connect the ML model to{' '}
            <code>startListening(selectedSounds, onDetect)</code>. Preview any
            alert screen below:
          </p>
          <div className="row-wrap">
            {SOUND_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="chip-btn"
                onClick={() =>
                  triggerDemoSoundDetection(cat.id, handleDetection)
                }
              >
                <Icon name={getSoundIcon(cat.id)} size={16} />
                <span>Test {cat.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
