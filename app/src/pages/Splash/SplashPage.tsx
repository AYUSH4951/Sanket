import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/buttons/ActionButton';
import { BrandLogo } from '../../components/common/BrandLogo';
import { AppShell } from '../../components/layout/AppShell';
import { useApp } from '../../hooks/useApp';

export function SplashPage() {
  const { navigate, activeAlert } = useApp();
  const { t } = useTranslation();

  useEffect(() => {
    if (activeAlert) {
      navigate('alert-detected', { replace: true });
      return;
    }
    const timer = window.setTimeout(() => {
      navigate('home', { replace: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeAlert, navigate]);

  return (
    <AppShell hideOfflineBanner>
      <section className="splash-screen" aria-label={t('splash.ariaLabel')}>
        <div className="splash-center">
          <BrandLogo size="lg" showWordmark={false} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 className="splash-title">{t('splash.title')}</h1>
            <p className="splash-tagline">{t('splash.tagline')}</p>
          </div>
          <div
            className="splash-loader-track"
            role="progressbar"
            aria-label={t('splash.loadingLabel')}
          >
            <div className="splash-loader-bar" />
          </div>
        </div>

        <ActionButton
          variant="ghost"
          onClick={() => navigate('home', { replace: true })}
        >
          {t('splash.continue')}
        </ActionButton>
      </section>
    </AppShell>
  );
}
