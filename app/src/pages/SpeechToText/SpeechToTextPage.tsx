import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import { resolveServiceError } from '../../i18n/errorMessage';
import { queryMediaPermission } from '../../services/permissions/permissionsService';
import { requestMicrophonePermission } from '../../services/sound/soundAlertService';
import {
  isSpeechRecognitionSupported,
  startSpeechRecognitionSession,
  type SpeechSessionHandle,
} from '../../services/speech/speechRecognitionService';
import type { PermissionStateValue } from '../../types';

export function SpeechToTextPage() {
  const { navigate, settings, isOnline } = useApp();
  const { t } = useTranslation();
  const sessionRef = useRef<SpeechSessionHandle | null>(null);

  const [permission, setPermission] = useState<PermissionStateValue>('unknown');
  const [listening, setListening] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const supported = isSpeechRecognitionSupported();
  const languageOption = getLanguageOption(settings.language);
  const languageLabel = languageOption.nameKey
    ? t(languageOption.nameKey)
    : languageOption.name;

  const stopListeningSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.stop();
      sessionRef.current = null;
    }
    setListening(false);
    setInterimTranscript('');
  }, []);

  useEffect(() => {
    void queryMediaPermission('microphone').then(setPermission);
    return () => {
      stopListeningSession();
    };
  }, [stopListeningSession]);

  const handleToggleListening = async () => {
    setErrorMsg(null);
    if (listening) {
      stopListeningSession();
      return;
    }

    if (!supported) {
      setErrorMsg(t('speechToText.unsupportedNotice'));
      return;
    }

    try {
      await requestMicrophonePermission();
      setPermission('granted');
    } catch (err) {
      setErrorMsg(
        resolveServiceError(t, err, 'speechToText.micPermissionError'),
      );
      const state = await queryMediaPermission('microphone');
      setPermission(state);
      return;
    }

    try {
      sessionRef.current = startSpeechRecognitionSession({
        lang: languageOption.speechLang,
        onTranscript: ({ finalText, interimText }) => {
          if (finalText) {
            setFinalTranscript((prev) =>
              prev ? `${prev.trimEnd()} ${finalText.trim()}` : finalText.trim(),
            );
          }
          setInterimTranscript(interimText);
        },
        onStateChange: (active) => {
          setListening(active);
          if (!active) {
            setInterimTranscript('');
          }
        },
        onError: (message, code) => {
          setErrorMsg(
            resolveServiceError(t, message, 'speechToText.startFailed'),
          );
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setPermission('denied');
          }
        },
      });
    } catch (err) {
      setErrorMsg(resolveServiceError(t, err, 'speechToText.startFailed'));
    }
  };

  const handleClear = () => {
    setFinalTranscript('');
    setInterimTranscript('');
    setErrorMsg(null);
  };

  const hasText = Boolean(finalTranscript || interimTranscript);

  return (
    <AppShell
      header={
        <TopBar
          title={t('speechToText.title')}
          subtitle={t('speechToText.subtitle', {
            language: languageLabel,
          })}
          onBack={() => navigate('talk-mode')}
          backLabel={t('common.backToTalkMode')}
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
      <div className="row-wrap">
        <StatusBadge
          label={
            !supported
              ? t('speechToText.apiUnsupported')
              : listening
                ? t('speechToText.listeningLive')
                : t('speechToText.readyToListen')
          }
          tone={!supported ? 'danger' : listening ? 'success' : 'neutral'}
          live={listening}
        />
        <StatusBadge
          label={t('common.micStatus', {
            state: t(`permissions.${permission}`),
          })}
          tone={
            permission === 'granted'
              ? 'success'
              : permission === 'denied'
                ? 'danger'
                : 'neutral'
          }
        />
        <StatusBadge
          label={
            isOnline
              ? t('speechToText.onlineOnly')
              : t('speechToText.offlinePaused')
          }
          tone={isOnline ? 'neutral' : 'warning'}
        />
      </div>

      {!supported && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {t('speechToText.unsupportedNotice')}
        </div>
      )}

      {supported && !isOnline && (
        <div className="feedback-note feedback-note--warning" role="status">
          {t('speechToText.offlineNotice')}
        </div>
      )}

      {errorMsg && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {errorMsg}
        </div>
      )}

      <div className="feedback-note feedback-note--info" role="note">
        {t('speechToText.languageFollowNote', { language: languageLabel })}
      </div>

      <section
        className="caption-stage"
        aria-label={t('speechToText.captionsAria')}
        aria-live="polite"
      >
        {hasText ? (
          <p className="caption-stage__text">
            {finalTranscript}
            {interimTranscript ? (
              <span className="caption-stage__interim">
                {finalTranscript ? ` ${interimTranscript}` : interimTranscript}
              </span>
            ) : null}
          </p>
        ) : (
          <p className="caption-stage__empty">
            {t('speechToText.emptyHint')}
          </p>
        )}
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ActionButton
          variant={listening ? 'danger' : 'primary'}
          fullWidth
          large
          onClick={() => void handleToggleListening()}
          disabled={!supported}
        >
          <Icon name={listening ? 'mic-off' : 'mic'} size={24} />
          <span>
            {listening
              ? t('speechToText.stopListening')
              : t('speechToText.startListening')}
          </span>
        </ActionButton>

        <ActionButton
          variant="ghost"
          fullWidth
          onClick={handleClear}
          disabled={!hasText}
        >
          <Icon name="trash" size={20} />
          <span>{t('speechToText.clearCaptions')}</span>
        </ActionButton>
      </div>
    </AppShell>
  );
}
