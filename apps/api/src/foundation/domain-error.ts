const statuses = {
  ValidationError: 400,
  AuthenticationRequired: 401,
  PermissionDenied: 403,
  ResourceNotFound: 404,
  Conflict: 409,
  InvalidStateTransition: 409,
  InventoryUnavailable: 409,
  IdempotencyConflict: 409,
  RequestInProgress: 409,
  PolicyUnresolved: 409,
  PublishNotReady: 409,
  MediaNotReady: 409,
  PreconditionFailed: 412,
  PreconditionRequired: 428,
  RateLimited: 429,
  ServiceUnavailable: 503,
} as const;
export class DomainError extends Error {
  readonly status: number;
  constructor(
    readonly code: keyof typeof statuses,
    readonly meta?: Record<string, unknown>,
  ) {
    super(code);
    this.status = statuses[code];
  }
}
export function requireVersion(current: string, expected: string | undefined): void {
  if (!expected) throw new DomainError('PreconditionRequired', { requiredHeader: 'If-Match' });
  if (expected !== current)
    throw new DomainError('PreconditionFailed', { currentVersion: current });
}
export function requiredRow<T>(row: T | undefined): T {
  if (!row) throw new DomainError('ResourceNotFound');
  return row;
}
