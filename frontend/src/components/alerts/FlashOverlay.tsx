import type { AlertSeverity } from '../../types';

interface FlashOverlayProps {
  active: boolean;
  severity: AlertSeverity;
}

export function FlashOverlay({ active, severity }: FlashOverlayProps) {
  if (!active) return null;
  return (
    <div
      className={`flash-overlay flash-overlay--${severity}`}
      aria-hidden="true"
    />
  );
}
