import type { components } from '@daromarket/api-contracts';
export type Problem = components['schemas']['Problem'];
export type ErrorCode =
  | 'ValidationError'
  | 'PermissionDenied'
  | 'ResourceNotFound'
  | 'RateLimited'
  | 'ServiceUnavailable'
  | 'InternalError';
const errors: Record<ErrorCode, { status: number; title: string; detail: string }> = {
  ValidationError: {
    status: 400,
    title: 'Invalid request',
    detail: 'The request does not match the required technical contract.',
  },
  PermissionDenied: {
    status: 403,
    title: 'Request denied',
    detail: 'This request is not allowed.',
  },
  ResourceNotFound: {
    status: 404,
    title: 'Resource not found',
    detail: 'The requested resource is unavailable.',
  },
  RateLimited: { status: 429, title: 'Request limit reached', detail: 'Try again later.' },
  ServiceUnavailable: {
    status: 503,
    title: 'Service unavailable',
    detail: 'The service is not ready to receive traffic.',
  },
  InternalError: {
    status: 500,
    title: 'Internal error',
    detail: 'The service could not complete the request.',
  },
};
export class TechnicalError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly fields?: NonNullable<Problem['errors']>,
  ) {
    super(errors[code].title);
    this.name = 'TechnicalError';
  }
}
export function createProblem(
  code: ErrorCode,
  requestId: string,
  fields?: NonNullable<Problem['errors']>,
  status?: number,
): Problem {
  const base = errors[code];
  return {
    type: 'urn:daromarket:problem:' + code,
    title: base.title,
    status: status ?? base.status,
    code,
    detail: base.detail,
    instance: 'urn:daromarket:request:' + requestId,
    requestId,
    ...(fields?.length ? { errors: fields.slice(0, 20) } : {}),
  };
}
export function errorCodeForStatus(status: number): ErrorCode {
  if ([400, 413, 415, 422].includes(status)) return 'ValidationError';
  if (status === 403) return 'PermissionDenied';
  if (status === 404 || status === 405) return 'ResourceNotFound';
  if (status === 429) return 'RateLimited';
  if (status === 503) return 'ServiceUnavailable';
  return 'InternalError';
}
