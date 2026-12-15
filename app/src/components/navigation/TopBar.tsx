import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../common/Icon';

interface TopBarProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  rightSlot?: ReactNode;
}

export function TopBar({
  title,
  subtitle,
  onBack,
  backLabel,
  rightSlot,
}: TopBarProps) {
  const { t } = useTranslation();

  return (
    <header className="top-bar">
      <div className="top-bar__left">
        {onBack && (
          <button
            type="button"
            className="icon-btn icon-btn--compact"
            onClick={onBack}
            aria-label={backLabel ?? t('common.back')}
          >
            <Icon name="arrow-left" size={22} />
          </button>
        )}
        <div style={{ minWidth: 0 }}>
          <h1 className="top-bar__title">{title}</h1>
          {subtitle && <p className="top-bar__subtitle">{subtitle}</p>}
        </div>
      </div>

      {rightSlot && <div className="top-bar__actions">{rightSlot}</div>}
    </header>
  );
}
