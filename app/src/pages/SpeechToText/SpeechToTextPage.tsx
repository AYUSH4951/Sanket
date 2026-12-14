import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import { resolveServiceError } from '../../i18n/errorMessage';
import { requestMicrophonePermission } from '../../services/sound/soundAlertService';
import {
  isSpeechRecognitionSupported,
  startSpeechRecognitionSession,
  type SpeechSessionHandle,
} from '../../services/speech/speechRecognitionService';

export function SpeechToTextPage() {
  const { navigate, settings, isOnline } = useApp();
  const { t } = useTranslation();
  const sessionRef = useRef<SpeechSessionHandle | null>(null);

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
    } catch (err) {
      setErrorMsg(
        resolveServiceError(t, err, 'speechToText.micPermissionError'),
      );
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
        onError: (message) => {
          setErrorMsg(
            resolveServiceError(t, message, 'speechToText.startFailed'),
          );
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
      {supported && !isOnline && (
        <div className="feedback-note feedback-note--warning" role="status">
          {t('speechToText.offlineNotice')}
        </div>
      )}

      {!supported && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {t('speechToText.unsupportedNotice')}
        </div>
      )}

      {errorMsg && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {errorMsg}
        </div>
      )}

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
