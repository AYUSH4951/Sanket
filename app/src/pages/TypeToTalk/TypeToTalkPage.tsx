import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
import { useHindiVoiceMissing } from '../../hooks/useHindiVoiceMissing';
import { resolveServiceError } from '../../i18n/errorMessage';
import { triggerVibration } from '../../services/notifications/alertFeedbackService';
import {
  addCustomPhrase,
  loadCustomPhrases,
} from '../../services/phrases/customPhrasesService';
import {
  isTtsSupported,
  speakText,
  stopSpeaking,
} from '../../services/textToSpeech/ttsService';

type TalkTab = 'speak' | 'reply';

const LISTENER_SHORTCUT_KEYS = [
  'typeToTalk.shortcuts.yes',
  'typeToTalk.shortcuts.no',
  'typeToTalk.shortcuts.wait',
  'typeToTalk.shortcuts.come',
  'typeToTalk.shortcuts.repeat',
] as const;

export function TypeToTalkPage() {
  const { navigate, settings } = useApp();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<TalkTab>('speak');

  const [typedSentence, setTypedSentence] = useState('');
  const [lastSpokenText, setLastSpokenText] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakStatus, setSpeakStatus] = useState<string | null>(null);
  const [ttsFallbackActive, setTtsFallbackActive] = useState(false);
  const [pinnedSaved, setPinnedSaved] = useState(false);

  const [listenerReply, setListenerReply] = useState('');

  const languageOption = getLanguageOption(settings.language);
  const languageLabel = languageOption.nameKey
    ? t(languageOption.nameKey)
    : languageOption.name;
  const ttsSupported = isTtsSupported();
  const hindiVoiceMissing = useHindiVoiceMissing(settings.language);

  const listenerShortcuts = useMemo(
    () => LISTENER_SHORTCUT_KEYS.map((key) => t(key)),
    [t],
  );

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleSpeak = () => {
    const clean = typedSentence.trim();
    if (!clean) {
      setSpeakStatus(t('typeToTalk.typeFirstNotice'));
      return;
    }

    setLastSpokenText(clean);
    if (settings.vibrationAlerts) {
      triggerVibration(40);
    }

    if (!settings.voiceOutput) {
      setIsSpeaking(false);
      setSpeakStatus(t('typeToTalk.mutedNotice'));
      return;
    }

    if (!ttsSupported) {
      setIsSpeaking(false);
      setSpeakStatus(t('typeToTalk.ttsUnavailableNotice'));
      return;
    }

    setTtsFallbackActive(false);
    setSpeakStatus(t('typeToTalk.speakingNow'));
    speakText(clean, {
      lang: languageOption.ttsLang,
      onStart: () => {
        setIsSpeaking(true);
        setSpeakStatus(t('typeToTalk.speakingNow'));
      },
      onEnd: () => {
        setIsSpeaking(false);
        setSpeakStatus(t('typeToTalk.spokenAloud'));
      },
      onVoiceFallback: () => {
        setTtsFallbackActive(true);
      },
      onError: (reason) => {
        setIsSpeaking(false);
        setSpeakStatus(resolveServiceError(t, reason, 'errors.tts.playFailed'));
      },
    });
  };

  const handlePinSentence = () => {
    const clean = typedSentence.trim();
    if (!clean) {
      setSpeakStatus(t('typeToTalk.typeFirstToPinNotice'));
      return;
    }

    const existing = loadCustomPhrases();
    addCustomPhrase(existing, {
      text: clean,
      pinned: true,
    });
    setPinnedSaved(true);
    setSpeakStatus(t('typeToTalk.pinnedNotice'));
  };

  const switchTab = (nextTab: TalkTab) => {
    if (nextTab === 'reply') {
      stopSpeaking();
      setIsSpeaking(false);
    }
    setActiveTab(nextTab);
  };

  const previewText = typedSentence.trim() || lastSpokenText;
  const showHindiVoiceNotice =
    settings.voiceOutput &&
    ttsSupported &&
    (hindiVoiceMissing || (settings.language === 'hi-IN' && ttsFallbackActive));

  return (
    <AppShell
      header={
        <TopBar
          title={t('typeToTalk.title')}
          subtitle={t('typeToTalk.subtitle')}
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
      <div
        className="segmented-tabs"
        role="tablist"
        aria-label={t('typeToTalk.communicationAria')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'speak'}
          className={`segmented-tab ${activeTab === 'speak' ? 'segmented-tab--active' : ''}`}
          onClick={() => switchTab('speak')}
        >
          <Icon name="volume" size={18} />
          <span>{t('typeToTalk.tabSpeak')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reply'}
          className={`segmented-tab ${activeTab === 'reply' ? 'segmented-tab--active' : ''}`}
          onClick={() => switchTab('reply')}
        >
          <Icon name="keyboard" size={18} />
          <span>{t('typeToTalk.tabReply')}</span>
        </button>
      </div>

      {activeTab === 'speak' ? (
        <>
          <section className="phrase-display" aria-live="polite">
            <span className="phrase-display__label">
              {isSpeaking
                ? t('typeToTalk.speakingNowLabel')
                : previewText
                  ? t('typeToTalk.yourMessageLabel')
                  : t('typeToTalk.tabSpeak')}
            </span>
            <p className="phrase-display__text">
              {previewText ?? t('typeToTalk.emptyPrompt')}
            </p>
            {speakStatus && (
              <p style={{ fontSize: '0.875rem', opacity: 0.9 }}>{speakStatus}</p>
            )}
          </section>

          {showHindiVoiceNotice && (
            <div className="feedback-note feedback-note--info" role="status">
              {t('errors.tts.hindiVoiceFallback')}
            </div>
          )}

          <section
            className="surface-card"
            aria-label={t('typeToTalk.speakCardAria')}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label htmlFor="type-to-speak-input" className="field-label">
                  {t('typeToTalk.inputLabel', { language: languageLabel })}
                </label>
                <textarea
                  id="type-to-speak-input"
                  className="text-area"
                  placeholder={t('typeToTalk.inputPlaceholder')}
                  value={typedSentence}
                  onChange={(event) => {
                    setTypedSentence(event.target.value);
                    if (pinnedSaved) setPinnedSaved(false);
                    if (speakStatus) setSpeakStatus(null);
                  }}
                  maxLength={320}
                />
              </div>

              <ActionButton
                variant="primary"
                fullWidth
                onClick={handleSpeak}
                disabled={!typedSentence.trim()}
              >
                <Icon name="volume" size={22} />
                <span>{t('typeToTalk.speakAloud')}</span>
              </ActionButton>

              <div className="row-actions">
                <ActionButton
                  variant="outline"
                  onClick={handlePinSentence}
                  disabled={!typedSentence.trim()}
                >
                  <Icon name="pin" size={18} />
                  <span>
                    {pinnedSaved
                      ? t('typeToTalk.pinned')
                      : t('typeToTalk.pinPhrase')}
                  </span>
                </ActionButton>
                <ActionButton
                  variant="outline"
                  onClick={() => {
                    stopSpeaking();
                    setIsSpeaking(false);
                    setTypedSentence('');
                    setLastSpokenText(null);
                    setSpeakStatus(null);
                    setTtsFallbackActive(false);
                    setPinnedSaved(false);
                  }}
                  disabled={!typedSentence && !lastSpokenText}
                >
                  <Icon name="trash" size={18} />
                  <span>{t('typeToTalk.clear')}</span>
                </ActionButton>
              </div>
            </div>
          </section>

          <section
            className="row-actions"
            aria-label={t('typeToTalk.switchAria')}
          >
            <ActionButton variant="coral" onClick={() => switchTab('reply')}>
              <Icon name="keyboard" size={18} />
              <span>{t('typeToTalk.letThemReply')}</span>
            </ActionButton>
            <ActionButton
              variant="outline"
              onClick={() => navigate('quick-phrases')}
            >
              <Icon name="phrases" size={18} />
              <span>{t('typeToTalk.quickPhrases')}</span>
            </ActionButton>
          </section>
        </>
      ) : (
        <>
          <section className="listener-reply-stage" aria-live="polite">
            <span
              className="phrase-display__label"
              style={{ color: 'var(--color-teal)', opacity: 1 }}
            >
              {t('typeToTalk.listenerReplyHeading')}
            </span>
            {listenerReply.trim() ? (
              <p className="listener-reply-stage__text">{listenerReply}</p>
            ) : (
              <p className="caption-stage__empty">
                {t('typeToTalk.listenerEmptyHint')}
              </p>
            )}
          </section>

          <section
            className="surface-card"
            aria-label={t('typeToTalk.replyCardAria')}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label htmlFor="listener-reply-input" className="field-label">
                  {t('typeToTalk.replyInputLabel')}
                </label>
                <textarea
                  id="listener-reply-input"
                  className="text-area"
                  placeholder={t('typeToTalk.replyPlaceholder')}
                  value={listenerReply}
                  onChange={(event) => setListenerReply(event.target.value)}
                  maxLength={320}
                />
              </div>

              <div
                className="row-wrap"
                aria-label={t('typeToTalk.quickReplyAria')}
              >
                {listenerShortcuts.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      setListenerReply((prev) =>
                        prev.trim() ? `${prev.trim()} ${chip}` : chip,
                      )
                    }
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <div className="row-actions">
                <ActionButton
                  variant="outline"
                  onClick={() => setListenerReply('')}
                  disabled={!listenerReply}
                >
                  <Icon name="trash" size={18} />
                  <span>{t('typeToTalk.clearReply')}</span>
                </ActionButton>
                <ActionButton
                  variant="primary"
                  onClick={() => switchTab('speak')}
                >
                  <Icon name="volume" size={18} />
                  <span>{t('typeToTalk.myTurnSpeak')}</span>
                </ActionButton>
              </div>
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}
