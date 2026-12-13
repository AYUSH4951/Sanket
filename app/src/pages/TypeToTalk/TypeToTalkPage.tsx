import { useEffect, useState } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { getLanguageOption } from '../../data/languages';
import { useApp } from '../../hooks/useApp';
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

const LISTENER_SHORTCUTS = [
  'Yes',
  'No',
  'Wait a moment',
  'Come this way',
  'Please repeat',
];

export function TypeToTalkPage() {
  const { navigate, settings } = useApp();
  const [activeTab, setActiveTab] = useState<TalkTab>('speak');

  const [typedSentence, setTypedSentence] = useState('');
  const [lastSpokenText, setLastSpokenText] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakStatus, setSpeakStatus] = useState<string | null>(null);
  const [pinnedSaved, setPinnedSaved] = useState(false);

  const [listenerReply, setListenerReply] = useState('');

  const languageOption = getLanguageOption(settings.language);
  const ttsSupported = isTtsSupported();

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleSpeak = () => {
    const clean = typedSentence.trim();
    if (!clean) {
      setSpeakStatus('Type a sentence first.');
      return;
    }

    setLastSpokenText(clean);
    if (settings.vibrationAlerts) {
      triggerVibration(40);
    }

    if (!settings.voiceOutput) {
      setIsSpeaking(false);
      setSpeakStatus('Shown on screen (voice output is muted in Settings).');
      return;
    }

    if (!ttsSupported) {
      setIsSpeaking(false);
      setSpeakStatus('Shown on screen (text-to-speech unavailable here).');
      return;
    }

    setSpeakStatus('Speaking aloud...');
    speakText(clean, {
      lang: languageOption.ttsLang,
      onStart: () => {
        setIsSpeaking(true);
        setSpeakStatus('Speaking aloud...');
      },
      onEnd: () => {
        setIsSpeaking(false);
        setSpeakStatus('Spoken aloud');
      },
      onError: (reason) => {
        setIsSpeaking(false);
        setSpeakStatus(reason);
      },
    });
  };

  const handlePinSentence = () => {
    const clean = typedSentence.trim();
    if (!clean) {
      setSpeakStatus('Type a sentence first to pin it.');
      return;
    }

    const existing = loadCustomPhrases();
    addCustomPhrase(existing, {
      text: clean,
      pinned: true,
    });
    setPinnedSaved(true);
    setSpeakStatus('Saved & pinned to Quick Phrases.');
  };

  const switchTab = (nextTab: TalkTab) => {
    if (nextTab === 'reply') {
      stopSpeaking();
      setIsSpeaking(false);
    }
    setActiveTab(nextTab);
  };

  const previewText = typedSentence.trim() || lastSpokenText;

  return (
    <AppShell
      header={
        <TopBar
          title="Type & Reply"
          subtitle="Offline text communication"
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
      <div className="segmented-tabs" role="tablist" aria-label="Communication side">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'speak'}
          className={`segmented-tab ${activeTab === 'speak' ? 'segmented-tab--active' : ''}`}
          onClick={() => switchTab('speak')}
        >
          <Icon name="volume" size={18} />
          <span>Type to Speak</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reply'}
          className={`segmented-tab ${activeTab === 'reply' ? 'segmented-tab--active' : ''}`}
          onClick={() => switchTab('reply')}
        >
          <Icon name="keyboard" size={18} />
          <span>Listener Reply</span>
        </button>
      </div>

      {activeTab === 'speak' ? (
        <>
          <section className="phrase-display" aria-live="polite">
            <span className="phrase-display__label">
              {isSpeaking
                ? 'Speaking Now'
                : previewText
                  ? 'Your Message'
                  : 'Type to Speak'}
            </span>
            <p className="phrase-display__text">
              {previewText ?? 'Type any sentence below to show and speak aloud'}
            </p>
            {speakStatus && (
              <p style={{ fontSize: '0.875rem', opacity: 0.9 }}>{speakStatus}</p>
            )}
          </section>

          <section className="surface-card" aria-label="Type message to speak">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label htmlFor="type-to-speak-input" className="field-label">
                  Type any sentence ({languageOption.name})
                </label>
                <textarea
                  id="type-to-speak-input"
                  className="text-area"
                  placeholder='e.g. "Excuse me, where is platform 3?"'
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
                <span>Speak Aloud</span>
              </ActionButton>

              <div className="row-actions">
                <ActionButton
                  variant="outline"
                  onClick={handlePinSentence}
                  disabled={!typedSentence.trim()}
                >
                  <Icon name="pin" size={18} />
                  <span>{pinnedSaved ? 'Pinned!' : 'Pin Phrase'}</span>
                </ActionButton>
                <ActionButton
                  variant="outline"
                  onClick={() => {
                    stopSpeaking();
                    setIsSpeaking(false);
                    setTypedSentence('');
                    setLastSpokenText(null);
                    setSpeakStatus(null);
                    setPinnedSaved(false);
                  }}
                  disabled={!typedSentence && !lastSpokenText}
                >
                  <Icon name="trash" size={18} />
                  <span>Clear</span>
                </ActionButton>
              </div>
            </div>
          </section>

          <section className="row-actions" aria-label="Switch to reply or saved phrases">
            <ActionButton variant="coral" onClick={() => switchTab('reply')}>
              <Icon name="keyboard" size={18} />
              <span>Let Them Reply</span>
            </ActionButton>
            <ActionButton
              variant="outline"
              onClick={() => navigate('quick-phrases')}
            >
              <Icon name="phrases" size={18} />
              <span>Quick Phrases</span>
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
              Listener Reply (Large Text)
            </span>
            {listenerReply.trim() ? (
              <p className="listener-reply-stage__text">{listenerReply}</p>
            ) : (
              <p className="caption-stage__empty">
                Hand the phone to the other person so they can type or tap a
                reply below. Works 100% offline, even in loud traffic.
              </p>
            )}
          </section>

          <section className="surface-card" aria-label="Listener reply box">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label htmlFor="listener-reply-input" className="field-label">
                  Type your reply here
                </label>
                <textarea
                  id="listener-reply-input"
                  className="text-area"
                  placeholder="Type your reply in plain words..."
                  value={listenerReply}
                  onChange={(event) => setListenerReply(event.target.value)}
                  maxLength={320}
                />
              </div>

              <div className="row-wrap" aria-label="Quick reply buttons">
                {LISTENER_SHORTCUTS.map((chip) => (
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
                  <span>Clear Reply</span>
                </ActionButton>
                <ActionButton
                  variant="primary"
                  onClick={() => switchTab('speak')}
                >
                  <Icon name="volume" size={18} />
                  <span>My Turn (Speak)</span>
                </ActionButton>
              </div>
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}
