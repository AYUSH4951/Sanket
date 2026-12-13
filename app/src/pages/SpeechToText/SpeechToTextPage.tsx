import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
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
  const sessionRef = useRef<SpeechSessionHandle | null>(null);

  const [permission, setPermission] = useState<PermissionStateValue>('unknown');
  const [listening, setListening] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const supported = isSpeechRecognitionSupported();
  const languageOption = getLanguageOption(settings.language);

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
      setErrorMsg(
        'Browser speech recognition is not supported on this device/browser. Try Chrome or Edge.',
      );
      return;
    }

    try {
      await requestMicrophonePermission();
      setPermission('granted');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Microphone permission error.';
      setErrorMsg(msg);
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
          setErrorMsg(message);
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setPermission('denied');
          }
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to start speech recognition.',
      );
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
          title="Speech to Text"
          subtitle={`Captions in ${languageOption.name}`}
          onBack={() => navigate('talk-mode')}
          backLabel="Back to Talk Mode"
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
          label={
            !supported
              ? 'API Unsupported'
              : listening
                ? 'Listening Live'
                : 'Ready to Listen'
          }
          tone={!supported ? 'danger' : listening ? 'success' : 'neutral'}
          live={listening}
        />
        <StatusBadge
          label={`Mic: ${permission}`}
          tone={
            permission === 'granted'
              ? 'success'
              : permission === 'denied'
                ? 'danger'
                : 'neutral'
          }
        />
        <StatusBadge
          label={isOnline ? 'Online Only (Web Speech)' : 'Offline (STT Paused)'}
          tone={isOnline ? 'neutral' : 'warning'}
        />
      </div>

      {!supported && (
        <div className="feedback-note feedback-note--danger" role="alert">
          Live speech recognition uses the Web Speech API, which is not
          available in this browser. Please use Google Chrome or Microsoft Edge
          on Android or Desktop.
        </div>
      )}

      {supported && !isOnline && (
        <div className="feedback-note feedback-note--warning" role="status">
          You are offline. Most browsers require an internet connection for
          Speech-to-Text unless an on-device language pack is installed. Use
          Quick Phrases anytime offline.
        </div>
      )}

      {errorMsg && (
        <div className="feedback-note feedback-note--danger" role="alert">
          {errorMsg}
        </div>
      )}

      <section
        className="caption-stage"
        aria-label="Live captions"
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
            Tap &ldquo;Start Listening&rdquo; below and hold your phone near the
            speaker. Spoken words will appear here in large text.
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
          <span>{listening ? 'Stop Listening' : 'Start Listening'}</span>
        </ActionButton>

        <ActionButton
          variant="ghost"
          fullWidth
          onClick={handleClear}
          disabled={!hasText}
        >
          <Icon name="trash" size={20} />
          <span>Clear Captions</span>
        </ActionButton>
      </div>
    </AppShell>
  );
}
