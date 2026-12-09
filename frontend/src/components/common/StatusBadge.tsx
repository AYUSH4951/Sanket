interface StatusBadgeProps {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'coral' | 'danger';
  live?: boolean;
}

export function StatusBadge({
  label,
  tone = 'neutral',
  live = false,
}: StatusBadgeProps) {
  return (
    <span className={`status-badge status-badge--${tone}`}>
      <span
        className={`status-dot${live ? ' status-dot--live' : ''}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
