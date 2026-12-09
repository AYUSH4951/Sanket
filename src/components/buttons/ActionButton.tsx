import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'teal' | 'coral' | 'danger' | 'outline' | 'ghost';
  fullWidth?: boolean;
  large?: boolean;
  children: ReactNode;
}

export function ActionButton({
  variant = 'primary',
  fullWidth = false,
  large = false,
  className = '',
  children,
  type = 'button',
  ...rest
}: ActionButtonProps) {
  const classes = [
    'btn',
    `btn--${variant}`,
    fullWidth ? 'btn--full' : '',
    large ? 'btn--lg' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
