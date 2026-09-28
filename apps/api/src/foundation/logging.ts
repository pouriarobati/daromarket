import type { BackendConfig, LogLevel } from '../config/environment.js';
export type LogEvent =
  | 'Startup'
  | 'Shutdown'
  | 'RequestCompleted'
  | 'RequestFailed'
  | 'DependencyUnavailable'
  | 'QueueError'
  | 'ConfigurationInvalid'
  | 'AuthenticationFailed'
  | 'MfaFailed'
  | 'AuthorizationDenied'
  | 'CsrfRejected'
  | 'RateLimitExceeded';
export interface LogFields {
  eventId?: string;
  deliveryId?: string;
  consumerCode?: string;
  requestId?: string;
  traceId?: string;
  route?: string;
  code?: string;
  durationMs?: number;
  status?: number;
}
export type Logger = (level: LogLevel, event: LogEvent, fields?: LogFields) => void;
const rank = { debug: 10, info: 20, warn: 30, error: 40 };
const safeToken = (value: string | undefined, max: number) =>
  value && value.length <= max && /^[a-zA-Z0-9_.:/ -]+$/.test(value) ? value : undefined;
export function createLogger(
  config: Pick<BackendConfig, 'environment' | 'release' | 'logLevel'>,
  service: 'api' | 'worker' | 'tooling',
  sink: (line: string) => void = (line) => {
    process.stdout.write(line + '\n');
  },
): Logger {
  return (level, event, fields = {}) => {
    if (rank[level] < rank[config.logLevel]) return;
    const record = {
      time: new Date().toISOString(),
      service,
      release: config.release,
      environment: config.environment,
      severity: level,
      event,
      requestId: safeToken(fields.requestId, 64),
      traceId: safeToken(fields.traceId, 32),
      route: safeToken(fields.route, 96),
      code: safeToken(fields.code, 64),
      eventId: safeToken(fields.eventId, 64),
      deliveryId: safeToken(fields.deliveryId, 64),
      consumerCode: safeToken(fields.consumerCode, 64),
      ...(Number.isFinite(fields.durationMs) ? { durationMs: fields.durationMs } : {}),
      ...(Number.isInteger(fields.status) ? { status: fields.status } : {}),
    };
    sink(JSON.stringify(record));
  };
}
