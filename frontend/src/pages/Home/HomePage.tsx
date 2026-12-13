import { useTranslation } from 'react-i18next';
import { ModeCard } from '../../components/cards/ModeCard';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Icon } from '../../components/common/Icon';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AppShell } from '../../components/layout/AppShell';
import { useApp } from '../../hooks/useApp';

export function HomePage() {
  const { navigate, isOnline, canInstall, isInstalled, promptInstall } =
    useApp();
  const { t } = useTranslation();

  return (
    <AppShell
      header={
        <header className="home-header">
          <BrandLogo size="sm" />
          <button
            type="button"
            className="icon-btn"
            onClick={() => navigate('settings')}
            aria-label={t('common.openSettings')}
          >
            <Icon name="settings" size={20} />
            <span>{t('common.settings')}</span>
          </button>
        </header>
      }
    >
      <section className="home-welcome" aria-label={t('home.welcomeAria')}>
        <h1 className="home-welcome__title">{t('home.title')}</h1>
        <p className="home-welcome__subtitle">{t('home.subtitle')}</p>

        <div className="home-status-row">
          <StatusBadge
            label={isOnline ? t('common.online') : t('home.offlineReady')}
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
              <span>{t('home.installApp')}</span>
            </button>
          )}
          {isInstalled && (
            <StatusBadge label={t('home.installedPwa')} tone="neutral" />
          )}
        </div>
      </section>

      <section className="home-cards" aria-label={t('home.modesAria')}>
        <ModeCard
          variant="talk"
          icon="talk"
          title={t('home.talkModeTitle')}
          description={t('home.talkModeDesc')}
          onClick={() => navigate('talk-mode')}
        />

        <ModeCard
          variant="alert"
          icon="alert"
          title={t('home.alertModeTitle')}
          description={t('home.alertModeDesc')}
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
          {t('home.privacyNote')}
        </p>
      </div>
    </AppShell>
  );
}
