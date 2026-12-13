import { ModeCard } from '../../components/cards/ModeCard';
import { Icon } from '../../components/common/Icon';
import { AppShell } from '../../components/layout/AppShell';
import { TopBar } from '../../components/navigation/TopBar';
import { useApp } from '../../hooks/useApp';

export function TalkModePage() {
  const { navigate } = useApp();

  return (
    <AppShell
      header={
        <TopBar
          title="Talk Mode"
          subtitle="Choose how you want to communicate"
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
      <section
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        aria-label="Talk Mode tools"
      >
        <ModeCard
          variant="sub"
          icon="sign"
          title="Sign to Speech"
          description="Use your camera to translate Indian Sign Language into text and spoken voice."
          onClick={() => navigate('sign-to-speech')}
        />

        <ModeCard
          variant="sub"
          icon="mic"
          title="Speech to Text"
          description="See large, real-time captions of what people around you are saying."
          onClick={() => navigate('speech-to-text')}
        />

        <ModeCard
          variant="sub"
          icon="phrases"
          title="Quick Phrases"
          description="Tap large buttons for urgent, everyday, or your own pinned custom phrases."
          onClick={() => navigate('quick-phrases')}
        />

        <ModeCard
          variant="sub"
          icon="keyboard"
          title="Type to Speak & Reply"
          description="Type any sentence to speak aloud offline, or let a listener type a large-text reply."
          onClick={() => navigate('type-to-talk')}
        />
      </section>
    </AppShell>
  );
}
