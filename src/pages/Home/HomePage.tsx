import { ModeCard } from '../../components/cards/ModeCard';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AppShell } from '../../components/layout/AppShell';
import { useApp } from '../../hooks/useApp';

export function HomePage() {
  const { navigate, isOnline, canInstall, isInstalled, promptInstall } =
    useApp();

  return (
    <AppShell
      header={
        <header className="home-header">
          <BrandLogo size="sm" />
          <button
            type="button"
            className="icon-btn"
            onClick={() => navigate('settings')}
            aria-label="Open Settings"
          >
            <Icon name="settings" size={20} />
            <span>Settings</span>
          </button>
        </header>
      }
    >
      <section className="home-welcome" aria-label="Welcome">
        <h1 className="home-welcome__title">Welcome to Sanket</h1>
        <p className="home-welcome__subtitle">
          Choose a mode below to communicate or monitor important sounds around
          you.
        </p>

        <div className="home-status-row">
          <StatusBadge
            label={isOnline ? 'Online' : 'Offline Ready'}
            tone={isOnline ? 'success' : 'warning'}
            live={isOnline}
          />
          {canInstall && (
            <button
              type="button"
              className="chip-btn chip-btn--coral"
              onClick={() => void promptInstall()}
            >
              <Icon name="download" size={16} />
              <span>Install App</span>
            </button>
          )}
          {isInstalled && (
            <StatusBadge label="Installed PWA" tone="neutral" />
          )}
        </div>
      </section>

      <section className="home-cards" aria-label="Primary modes">
        <ModeCard
          variant="talk"
          icon="talk"
          title="Talk Mode"
          description="Sign to Speech, live Speech to Text captions, and one-tap Quick Phrases."
          onClick={() => navigate('talk-mode')}
        />

        <ModeCard
          variant="alert"
          icon="alert"
          title="Alert Mode"
          description="Detect doorbells, baby cry, fire alarms, and vehicle horns with flash & vibration."
          onClick={() => navigate('alert-mode')}
        />
      </section>

      <div
        className="surface-card surface-card--tinted"
        style={{
          marginTop: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Icon name="shield" size={24} />
        <p style={{ fontSize: '0.875rem', fontWeight: 600 }}>
          Private by design: camera and microphone streams stay on your device
          and are never uploaded.
        </p>
      </div>
    </AppShell>
  );
}
