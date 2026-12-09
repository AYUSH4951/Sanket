import type { ReactNode } from 'react';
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

  return (
    <div className="app-shell">
      {header}
      {!hideOfflineBanner && !isOnline && (
        <div className="offline-banner" role="status" aria-live="polite">
          <Icon name="offline" size={18} />
          <span>
            Offline mode active — Quick Phrases, camera, and local shell remain
            available.
          </span>
        </div>
      )}
      <main className="app-main">{children}</main>
    </div>
  );
}
