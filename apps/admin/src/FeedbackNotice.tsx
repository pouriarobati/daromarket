export type FeedbackTone = 'success' | 'error' | 'info';

export function FeedbackNotice({
  message,
  tone = 'info',
  compact = false,
  id,
}: {
  message: string;
  tone?: FeedbackTone;
  compact?: boolean;
  id?: string;
}) {
  if (!message) return null;

  const icon = tone === 'success' ? '✓' : tone === 'error' ? '!' : 'i';
  const role = tone === 'error' ? 'alert' : 'status';

  return (
    <span
      id={id}
      className={
        'feedback-notice feedback-notice--' + tone + (compact ? ' feedback-notice--compact' : '')
      }
      role={role}
      aria-atomic="true"
    >
      <span className="feedback-notice__icon" aria-hidden="true">
        {icon}
      </span>
      <span>{message}</span>
    </span>
  );
}
