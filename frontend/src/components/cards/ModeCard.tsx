import { Icon, type IconName } from '../common/Icon';

interface ModeCardProps {
  title: string;
  description: string;
  icon: IconName;
  variant?: 'talk' | 'alert' | 'sub';
  badgeText?: string;
  onClick: () => void;
}

export function ModeCard({
  title,
  description,
  icon,
  variant = 'sub',
  badgeText,
  onClick,
}: ModeCardProps) {
  return (
    <button
      type="button"
      className={`mode-card mode-card--${variant}`}
      onClick={onClick}
    >
      <div className="mode-card__icon" aria-hidden="true">
        <Icon name={icon} size={28} />
      </div>
      <div className="mode-card__body">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span className="mode-card__title">{title}</span>
          {badgeText && (
            <span className="status-badge status-badge--coral">
              {badgeText}
            </span>
          )}
        </div>
        <span className="mode-card__desc">{description}</span>
      </div>
      <span className="mode-card__arrow" aria-hidden="true">
        <Icon name="arrow-right" size={22} />
      </span>
    </button>
  );
}
