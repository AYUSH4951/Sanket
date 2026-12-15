import { useTranslation } from 'react-i18next';
import { ModeCard } from '../../components/cards/ModeCard';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { useApp } from '../../hooks/useApp';

export function TalkModePage() {
  const { navigate } = useApp();
  const { t } = useTranslation();

  return (
    <AppShell
      header={
        <TopBar
          title={t('talkMode.title')}
          subtitle={t('talkMode.subtitle')}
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
      <section
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        aria-label={t('talkMode.toolsAria')}
      >
        <ModeCard
          variant="sub"
          icon="sign"
          title={t('talkMode.signToSpeechTitle')}
          description={t('talkMode.signToSpeechDesc')}
          onClick={() => navigate('sign-to-speech')}
        />

        <ModeCard
          variant="sub"
          icon="mic"
          title={t('talkMode.speechToTextTitle')}
          description={t('talkMode.speechToTextDesc')}
          onClick={() => navigate('speech-to-text')}
        />

        <ModeCard
          variant="sub"
          icon="phrases"
          title={t('talkMode.quickPhrasesTitle')}
          description={t('talkMode.quickPhrasesDesc')}
          onClick={() => navigate('quick-phrases')}
        />

        <ModeCard
          variant="sub"
          icon="keyboard"
          title={t('talkMode.typeToTalkTitle')}
          description={t('talkMode.typeToTalkDesc')}
          onClick={() => navigate('type-to-talk')}
        />
      </section>
    </AppShell>
  );
}
