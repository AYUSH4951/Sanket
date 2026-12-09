import { useEffect, useState } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { QUICK_PHRASES } from '../../data/phrases';
import { useApp } from '../../hooks/useApp';
import { triggerVibration } from '../../services/notifications/alertFeedbackService';
import {
  isTtsSupported,
  speakText,
  stopSpeaking,
} from '../../services/textToSpeech/ttsService';
import type { QuickPhrase } from '../../types';

export function QuickPhrasesPage() {
  const { navigate, settings } = useApp();
  const [selectedPhrase, setSelectedPhrase] = useState<QuickPhrase | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const languageOption = getLanguageOption(settings.language);
  const ttsSupported = isTtsSupported();

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const speakPhrase = (phrase: QuickPhrase) => {
    const text =
      phrase.spokenText[settings.language] ?? phrase.spokenText['en-IN'];
    setSelectedPhrase(phrase);

    if (settings.vibrationAlerts) {
      triggerVibration(40);
    }

    if (!settings.voiceOutput) {
      setIsSpeaking(false);
      setStatusMessage('Displayed on screen (voice output is muted in Settings).');
      return;
    }

    if (!ttsSupported) {
      setIsSpeaking(false);
      setStatusMessage('Displayed on screen (text-to-speech unavailable here).');
      return;
    }

    setStatusMessage('Speaking aloud...');
    speakText(text, {
      lang: languageOption.ttsLang,
      onStart: () => {
        setIsSpeaking(true);
        setStatusMessage('Speaking aloud...');
      },
      onEnd: () => {
        setIsSpeaking(false);
        setStatusMessage('Spoken aloud');
      },
      onError: (reason) => {
        setIsSpeaking(false);
        setStatusMessage(reason);
      },
    });
  };

  const activeText = selectedPhrase
    ? (selectedPhrase.spokenText[settings.language] ??
      selectedPhrase.spokenText['en-IN'])
    : null;

  return (
    <AppShell
      header={
        <TopBar
          title="Quick Phrases"
          subtitle="Tap a phrase to display & speak"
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
      <section className="phrase-display" aria-live="polite">
        <span className="phrase-display__label">
          {selectedPhrase
            ? isSpeaking
              ? 'Speaking Now'
              : 'Selected Phrase'
            : 'Ready'}
        </span>
        <p className="phrase-display__text">
          {activeText ?? 'Tap any phrase button below'}
        </p>
        {statusMessage && (
          <p style={{ fontSize: '0.875rem', opacity: 0.9 }}>{statusMessage}</p>
        )}
        {selectedPhrase && (
          <div style={{ paddingTop: 4 }}>
            <ActionButton
              variant="coral"
              onClick={() => speakPhrase(selectedPhrase)}
            >
              <Icon name="volume" size={20} />
              <span>Speak Again</span>
            </ActionButton>
          </div>
        )}
      </section>

      <section className="phrases-grid" aria-label="Quick phrase buttons">
        {QUICK_PHRASES.map((phrase) => {
          const isSelected = selectedPhrase?.id === phrase.id;
          const localizedText =
            phrase.spokenText[settings.language] ?? phrase.spokenText['en-IN'];
          const classes = [
            'phrase-btn',
            phrase.urgent ? 'phrase-btn--urgent' : '',
            isSelected ? 'phrase-btn--active' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={phrase.id}
              type="button"
              className={classes}
              onClick={() => speakPhrase(phrase)}
              aria-pressed={isSelected}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span className="phrase-btn__title">{phrase.label}</span>
                <Icon
                  name={phrase.urgent ? 'warning' : 'volume'}
                  size={18}
                />
              </div>
              <span className="phrase-btn__sub">{localizedText}</span>
            </button>
          );
        })}
      </section>
    </AppShell>
  );
}
