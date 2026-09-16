import type { ComponentProps, ReactNode } from 'react';

export type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  loading?: boolean;
};

/** State belongs to the caller. Native disabled blocks pending duplicate actions. */
export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`ui-button ui-button--${variant} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || props['aria-busy']}
    >
      {children}
    </button>
  );
}

export type IconButtonProps = Omit<ButtonProps, 'children' | 'aria-label' | 'aria-labelledby'> & {
  label: string;
  children: ReactNode;
};

/** For upcoming shell commands; icons are decorative, the command name is required. */
export function IconButton({ label, children, className = '', ...props }: IconButtonProps) {
  if (!label.trim()) throw new Error('IconButton requires an accessible name');
  return (
    <Button {...props} aria-label={label} className={`ui-icon-button ${className}`}>
      <span aria-hidden="true">{children}</span>
    </Button>
  );
}
