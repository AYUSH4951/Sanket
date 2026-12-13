import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { QUICK_PHRASES } from '../../data/phrases';
import { useApp } from '../../hooks/useApp';
import { triggerVibration } from '../../services/notifications/alertFeedbackService';
import {
  addCustomPhrase,
  deleteCustomPhrase,
  loadCustomPhrases,
  sortQuickPhrases,
  togglePinCustomPhrase,
} from '../../services/phrases/customPhrasesService';
import {
  isTtsSupported,
  speakText,
  stopSpeaking,
} from '../../services/textToSpeech/ttsService';
import type { QuickPhrase } from '../../types';

const SUGGESTED_STARTERS = [
  'I live at ',
  'Please write it down.',
  'I have an appointment.',
];

export function QuickPhrasesPage() {
  const { navigate, settings } = useApp();
  const [customPhrases, setCustomPhrases] = useState<QuickPhrase[]>(() =>
    loadCustomPhrases(),
  );
  const [selectedPhrase, setSelectedPhrase] = useState<QuickPhrase | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');
  const [newUrgent, setNewUrgent] = useState(false);
  const [newPinned, setNewPinned] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const languageOption = getLanguageOption(settings.language);
  const ttsSupported = isTtsSupported();

  const allPhrases = useMemo(
    () => sortQuickPhrases(customPhrases, QUICK_PHRASES),
    [customPhrases],
  );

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

  const handleCreatePhrase = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newText.trim()) {
      setFormError('Enter the phrase you want saved and spoken.');
      return;
    }

    const { phrases, created } = addCustomPhrase(customPhrases, {
      label: newLabel,
      text: newText,
      urgent: newUrgent,
      pinned: newPinned,
    });
    setCustomPhrases(phrases);
    setSelectedPhrase(created);
    setNewLabel('');
    setNewText('');
    setNewUrgent(false);
    setNewPinned(true);
    setFormError(null);
    setShowAddForm(false);
    setStatusMessage('Custom phrase saved.');
  };

  const handleTogglePin = (id: string) => {
    const updated = togglePinCustomPhrase(customPhrases, id);
    setCustomPhrases(updated);
    if (selectedPhrase?.id === id) {
      const nextSelected = updated.find((item) => item.id === id) ?? null;
      setSelectedPhrase(nextSelected);
    }
  };

  const handleDelete = (id: string) => {
    const updated = deleteCustomPhrase(customPhrases, id);
    setCustomPhrases(updated);
    if (selectedPhrase?.id === id) {
      setSelectedPhrase(null);
      setStatusMessage('Custom phrase removed.');
    }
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

      <section className="row-actions" aria-label="Custom phrase tools">
        <ActionButton
          variant={showAddForm ? 'outline' : 'primary'}
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setFormError(null);
          }}
        >
          <Icon name="plus" size={20} />
          <span>{showAddForm ? 'Close Form' : 'New Phrase'}</span>
        </ActionButton>
        <ActionButton
          variant="outline"
          onClick={() => navigate('type-to-talk')}
        >
          <Icon name="keyboard" size={20} />
          <span>Type &amp; Reply</span>
        </ActionButton>
      </section>

      {showAddForm && (
        <section className="surface-card" aria-label="Add custom quick phrase">
          <form
            onSubmit={handleCreatePhrase}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div>
              <label htmlFor="custom-phrase-text" className="field-label">
                Phrase to show &amp; speak
              </label>
              <textarea
                id="custom-phrase-text"
                className="text-area"
                style={{ minHeight: 84 }}
                placeholder='e.g. "I live at 24 MG Road" or "Please write it down"'
                value={newText}
                onChange={(event) => {
                  setNewText(event.target.value);
                  if (formError) setFormError(null);
                }}
                maxLength={240}
              />
            </div>

            <div className="row-wrap" aria-label="Example starter phrases">
              {SUGGESTED_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  className="chip-btn"
                  onClick={() => setNewText(starter)}
                >
                  {starter.trim()}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="custom-phrase-label" className="field-label">
                Button title (optional)
              </label>
              <input
                id="custom-phrase-label"
                type="text"
                className="text-input"
                placeholder="e.g. Home Address"
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value)}
                maxLength={40}
              />
            </div>

            <div className="row-wrap" style={{ gap: 16 }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={newPinned}
                  onChange={(event) => setNewPinned(event.target.checked)}
                />
                <span>Pin to top</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={newUrgent}
                  onChange={(event) => setNewUrgent(event.target.checked)}
                />
                <span>Mark urgent</span>
              </label>
            </div>

            {formError && (
              <div className="feedback-note feedback-note--danger" role="alert">
                {formError}
              </div>
            )}

            <ActionButton type="submit" variant="primary" fullWidth>
              <Icon name="check" size={20} />
              <span>Save Quick Phrase</span>
            </ActionButton>
          </form>
        </section>
      )}

      <section className="phrases-grid" aria-label="Quick phrase buttons">
        {allPhrases.map((phrase) => {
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
            <div key={phrase.id} className="phrase-card">
              <button
                type="button"
                className={classes}
                onClick={() => speakPhrase(phrase)}
                aria-pressed={isSelected}
              >
                {phrase.custom && (
                  <div className="phrase-card__badges">
                    <span
                      className={`phrase-badge ${phrase.pinned ? 'phrase-badge--pinned' : ''}`}
                    >
                      <Icon name="pin" size={12} />
                      <span>{phrase.pinned ? 'Pinned' : 'Custom'}</span>
                    </span>
                  </div>
                )}
                <span className="phrase-btn__title">{phrase.label}</span>
                <span className="phrase-btn__sub">{localizedText}</span>
              </button>

              {phrase.custom && (
                <div className="phrase-card__actions">
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => handleTogglePin(phrase.id)}
                    aria-label={`${phrase.pinned ? 'Unpin' : 'Pin'} ${phrase.label}`}
                  >
                    <Icon name="pin" size={14} />
                    <span>{phrase.pinned ? 'Unpin' : 'Pin'}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-action-btn mini-action-btn--danger"
                    onClick={() => handleDelete(phrase.id)}
                    aria-label={`Delete ${phrase.label}`}
                  >
                    <Icon name="trash" size={14} />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </AppShell>
  );
}
