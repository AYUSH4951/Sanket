import { Capacitor } from '@capacitor/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../hooks/useApp';
import { Icon } from '../common/Icon';

interface AppShellProps {
  header?: ReactNode;
  children: ReactNode;
  hideOfflineBanner?: boolean;
}

export function AppShell({
  header,
  children,
  hideOfflineBanner = false,
}: AppShellProps) {
  const { isOnline } = useApp();
  const { t } = useTranslation();

  const showOfflineBanner =
    !hideOfflineBanner && !isOnline && !Capacitor.isNativePlatform();

  return (
    <div className="app-shell">
      {header}
      {showOfflineBanner && (
        <div className="offline-banner" role="status" aria-live="polite">
          <Icon name="offline" size={18} />
          <span>{t('shell.offlineBanner')}</span>
        </div>
      )}
      <main className="app-main">{children}</main>
    </div>
  );
}
