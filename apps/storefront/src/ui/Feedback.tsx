import type { ComponentProps, CSSProperties, ReactNode } from 'react';

export function Alert({
  tone = 'info',
  announcement = 'off',
  className = '',
  ...props
}: Omit<ComponentProps<'div'>, 'role' | 'aria-live'> & {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  /** Off for SSR/persistent context; assertive only for a newly urgent failure. */
  announcement?: 'off' | 'polite' | 'assertive';
}) {
  return (
    <div
      {...props}
      className={`ui-alert ui-alert--${tone} ${className}`}
      role={announcement === 'off' ? undefined : announcement === 'assertive' ? 'alert' : 'status'}
    />
  );
}

export function LoadingIndicator({ label }: { label: string }) {
  return (
    <span role="status" className="ui-loading" aria-live="polite">
      <span className="ui-loading__spinner" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/** Match the pending content's geometry. One parent owns busy/status semantics. */
export function Skeleton({
  inlineSize,
  blockSize,
}: Required<Pick<CSSProperties, 'inlineSize' | 'blockSize'>>) {
  return <span aria-hidden="true" className="ui-skeleton" style={{ inlineSize, blockSize }} />;
}

type StateProps = {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  headingLevel?: 2 | 3;
};

export function EmptyState({ title, children, action, headingLevel = 2 }: StateProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className="ui-stack ui-empty-state">
      <Heading>{title}</Heading>
      <div className="ui-empty-state__body">{children}</div>
      {action && <div className="ui-empty-state__action">{action}</div>}
    </div>
  );
}

export function ErrorState({
  announcement = 'off',
  ...props
}: StateProps & {
  announcement?: 'off' | 'polite' | 'assertive';
}) {
  return (
    <Alert tone="danger" announcement={announcement}>
      <EmptyState {...props} />
    </Alert>
  );
}
