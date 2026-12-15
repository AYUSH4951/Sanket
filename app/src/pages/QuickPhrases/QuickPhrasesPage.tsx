import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { QUICK_PHRASES } from '../../data/phrases';
import { useApp } from '../../hooks/useApp';
import { useHindiVoiceMissing } from '../../hooks/useHindiVoiceMissing';
import { resolveServiceError } from '../../i18n/errorMessage';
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

export function QuickPhrasesPage() {
  const { navigate, settings } = useApp();
  const { t } = useTranslation();
  const [customPhrases, setCustomPhrases] = useState<QuickPhrase[]>(() =>
    loadCustomPhrases(),
  );
  const [selectedPhrase, setSelectedPhrase] = useState<QuickPhrase | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [ttsFallbackActive, setTtsFallbackActive] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');
  const [newUrgent, setNewUrgent] = useState(false);
  const [newPinned, setNewPinned] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const languageOption = getLanguageOption(settings.language);
  const ttsSupported = isTtsSupported();
  const hindiVoiceMissing = useHindiVoiceMissing(settings.language);

  const suggestedStarters = useMemo(
    () => [
      t('quickPhrases.starterLiveAt'),
      t('quickPhrases.starterWriteDown'),
      t('quickPhrases.starterAppointment'),
    ],
    [t],
  );

  const phraseLabel = (phrase: QuickPhrase) =>
    phrase.labelKey ? t(phrase.labelKey) : phrase.label;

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
      setStatusMessage(t('quickPhrases.mutedNotice'));
      return;
    }

    if (!ttsSupported) {
      setIsSpeaking(false);
      setStatusMessage(t('quickPhrases.ttsUnavailableNotice'));
      return;
    }

    const useEnglishFallback =
      settings.language === 'hi-IN' &&
      hindiVoiceMissing &&
      !phrase.custom &&
      Boolean(phrase.spokenText['en-IN']);
    const spokenText = useEnglishFallback
      ? phrase.spokenText['en-IN']
      : text;

    setTtsFallbackActive(false);
    setStatusMessage(t('quickPhrases.speakingNow'));
    speakText(spokenText, {
      lang: useEnglishFallback ? 'en-IN' : languageOption.ttsLang,
      onStart: () => {
        setIsSpeaking(true);
        setStatusMessage(t('quickPhrases.speakingNow'));
      },
      onEnd: () => {
        setIsSpeaking(false);
        setStatusMessage(t('quickPhrases.spokenAloud'));
      },
      onVoiceFallback: () => {
        setTtsFallbackActive(true);
      },
      onError: (reason) => {
        setIsSpeaking(false);
        setStatusMessage(
          resolveServiceError(t, reason, 'errors.tts.playFailed'),
        );
      },
    });
  };

  const handleCreatePhrase = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newText.trim()) {
      setFormError(t('quickPhrases.formEmpty'));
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
    setStatusMessage(t('quickPhrases.customSaved'));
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
      setStatusMessage(t('quickPhrases.customRemoved'));
    }
  };

  const activeText = selectedPhrase
    ? (selectedPhrase.spokenText[settings.language] ??
      selectedPhrase.spokenText['en-IN'])
    : null;

  const showHindiVoiceNotice =
    settings.voiceOutput &&
    ttsSupported &&
    (hindiVoiceMissing || (settings.language === 'hi-IN' && ttsFallbackActive));

  return (
    <AppShell
      header={
        <TopBar
          title={t('quickPhrases.title')}
          subtitle={t('quickPhrases.subtitle')}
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
      <section className="phrase-display" aria-live="polite">
        <span className="phrase-display__label">
          {selectedPhrase
            ? isSpeaking
              ? t('quickPhrases.speakingNowLabel')
              : t('quickPhrases.selectedPhrase')
            : t('quickPhrases.ready')}
        </span>
        <p className="phrase-display__text">
          {activeText ?? t('quickPhrases.tapAnyPhrase')}
        </p>
        {statusMessage && (
          <p style={{ fontSize: '0.875rem', opacity: 0.9 }}>{statusMessage}</p>
        )}
        {showHindiVoiceNotice && (
          <p style={{ fontSize: '0.8125rem', opacity: 0.9 }}>
            {t('errors.tts.hindiVoiceFallback')}
          </p>
        )}
        {selectedPhrase && (
          <div style={{ paddingTop: 4 }}>
            <ActionButton
              variant="coral"
              onClick={() => speakPhrase(selectedPhrase)}
            >
              <Icon name="volume" size={20} />
              <span>{t('quickPhrases.speakAgain')}</span>
            </ActionButton>
          </div>
        )}
      </section>

      <section
        className="row-actions"
        aria-label={t('quickPhrases.toolsAria')}
      >
        <ActionButton
          variant={showAddForm ? 'outline' : 'primary'}
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setFormError(null);
          }}
        >
          <Icon name="plus" size={20} />
          <span>
            {showAddForm
              ? t('quickPhrases.closeForm')
              : t('quickPhrases.newPhrase')}
          </span>
        </ActionButton>
        <ActionButton
          variant="outline"
          onClick={() => navigate('type-to-talk')}
        >
          <Icon name="keyboard" size={20} />
          <span>{t('quickPhrases.typeAndReply')}</span>
        </ActionButton>
      </section>

      {showAddForm && (
        <section
          className="surface-card"
          aria-label={t('quickPhrases.addFormAria')}
        >
          <form
            onSubmit={handleCreatePhrase}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div>
              <label htmlFor="custom-phrase-text" className="field-label">
                {t('quickPhrases.phraseFieldLabel')}
              </label>
              <textarea
                id="custom-phrase-text"
                className="text-area"
                style={{ minHeight: 84 }}
                placeholder={t('quickPhrases.phrasePlaceholder')}
                value={newText}
                onChange={(event) => {
                  setNewText(event.target.value);
                  if (formError) setFormError(null);
                }}
                maxLength={240}
              />
            </div>

            <div
              className="row-wrap"
              aria-label={t('quickPhrases.startersAria')}
            >
              {suggestedStarters.map((starter) => (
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
                {t('quickPhrases.labelFieldLabel')}
              </label>
              <input
                id="custom-phrase-label"
                type="text"
                className="text-input"
                placeholder={t('quickPhrases.labelPlaceholder')}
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
                <span>{t('quickPhrases.pinToTop')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={newUrgent}
                  onChange={(event) => setNewUrgent(event.target.checked)}
                />
                <span>{t('quickPhrases.markUrgent')}</span>
              </label>
            </div>

            {formError && (
              <div className="feedback-note feedback-note--danger" role="alert">
                {formError}
              </div>
            )}

            <ActionButton type="submit" variant="primary" fullWidth>
              <Icon name="check" size={20} />
              <span>{t('quickPhrases.savePhrase')}</span>
            </ActionButton>
          </form>
        </section>
      )}

      <section
        className="phrases-grid"
        aria-label={t('quickPhrases.gridAria')}
      >
        {allPhrases.map((phrase) => {
          const isSelected = selectedPhrase?.id === phrase.id;
          const localizedText =
            phrase.spokenText[settings.language] ?? phrase.spokenText['en-IN'];
          const label = phraseLabel(phrase);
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
                      <span>
                        {phrase.pinned
                          ? t('quickPhrases.pinned')
                          : t('quickPhrases.custom')}
                      </span>
                    </span>
                  </div>
                )}
                <span className="phrase-btn__title">{label}</span>
                <span className="phrase-btn__sub">{localizedText}</span>
              </button>

              {phrase.custom && (
                <div className="phrase-card__actions">
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => handleTogglePin(phrase.id)}
                    aria-label={t(
                      phrase.pinned
                        ? 'quickPhrases.unpinAria'
                        : 'quickPhrases.pinAria',
                      { label },
                    )}
                  >
                    <Icon name="pin" size={14} />
                    <span>
                      {phrase.pinned
                        ? t('quickPhrases.unpin')
                        : t('quickPhrases.pin')}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="mini-action-btn mini-action-btn--danger"
                    onClick={() => handleDelete(phrase.id)}
                    aria-label={t('quickPhrases.deleteAria', { label })}
                  >
                    <Icon name="trash" size={14} />
                    <span>{t('quickPhrases.delete')}</span>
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
