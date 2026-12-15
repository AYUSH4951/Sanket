import { useTranslation } from 'react-i18next';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export function BrandLogo({
  size = 'md',
  showWordmark = true,
}: BrandLogoProps) {
  const { t } = useTranslation();
  const iconSize = size === 'lg' ? 88 : size === 'sm' ? 36 : 44;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: size === 'lg' ? 14 : 10,
      }}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="sanketBrandGrad"
            x1="0"
            y1="0"
            x2="64"
            y2="64"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#124C50" />
            <stop offset="100%" stopColor="#168C88" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#sanketBrandGrad)" />
        <path
          d="M15 24C15 18.477 19.477 14 25 14H37C42.523 14 47 18.477 47 24V34C47 39.523 42.523 44 37 44H24L16 50V39.5C15.35 37.85 15 35.97 15 34V24Z"
          fill="#FFFFFF"
        />
        <rect x="23" y="24" width="3.5" height="11" rx="1.75" fill="#168C88" />
        <rect x="29.25" y="20" width="3.5" height="15" rx="1.75" fill="#124C50" />
        <rect x="35.5" y="25" width="3.5" height="10" rx="1.75" fill="#168C88" />
        <circle cx="48" cy="17" r="4.5" fill="#FF806B" />
        <path
          d="M46 9.5C50.694 9.5 54.5 13.306 54.5 18"
          stroke="#FF806B"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && (
        <span
          style={{
            fontWeight: 800,
            fontSize: size === 'sm' ? '1.15rem' : '1.35rem',
            letterSpacing: '0.03em',
            color: 'var(--color-deep-teal)',
          }}
        >
          {t('common.appName')}
        </span>
      )}
    </div>
  );
}
