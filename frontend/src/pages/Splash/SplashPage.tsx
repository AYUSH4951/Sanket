import { useEffect } from 'react';
import { ActionButton } from '../../components/buttons/ActionButton';
import { BrandLogo } from '../../components/common/BrandLogo';
import { AppShell } from '../../components/layout/AppShell';
import { useApp } from '../../hooks/useApp';

export function SplashPage() {
  const { navigate } = useApp();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      navigate('home', { replace: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [navigate]);

  return (
    <AppShell hideOfflineBanner>
      <section className="splash-screen" aria-label="Sanket welcome screen">
        <div className="splash-center">
          <BrandLogo size="lg" showWordmark={false} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 className="splash-title">SANKET</h1>
            <p className="splash-tagline">Communication without barriers.</p>
          </div>
          <div
            className="splash-loader-track"
            role="progressbar"
            aria-label="Loading Sanket"
          >
            <div className="splash-loader-bar" />
          </div>
        </div>

        <ActionButton
          variant="ghost"
          onClick={() => navigate('home', { replace: true })}
        >
          Continue to Home
        </ActionButton>
      </section>
    </AppShell>
  );
}
