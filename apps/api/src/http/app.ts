import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  Module,
  Inject,
  Query,
  HttpException,
  Catch,
  type PipeTransform,
  type ExceptionFilter,
  type ArgumentsHost,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { BackendConfig } from '../config/environment.js';
import type { SecurityConfig } from '../config/security.js';
import { DomainError } from '../foundation/domain-error.js';
import { registerCommerce } from './commerce.js';
import { registerLocalPaymentSimulator } from '../modules/payment/local-payment-simulator.js';
import { registerZibalPaymentRoutes } from '../modules/payment/zibal-payment-routes.js';
import { registerDigipayRoutes } from '../modules/payment/digipay-routes.js';
import { commerceStage } from './commerce-observation.js';
import { parseStrictJson } from './json.js';
import { createDatabase } from '../foundation/database.js';
import { writeTransaction } from '../foundation/transaction.js';
import { recordApiFailure } from '../modules/analytics/error-monitoring.js';
import { createLogger, type LogEvent, type Logger } from '../foundation/logging.js';
import { createProblem, errorCodeForStatus, TechnicalError } from '../foundation/problem.js';
import { validateHealthQuery, validateHealthResponse } from '../foundation/validation.js';
import type { Telemetry } from '../foundation/telemetry.js';
const READINESS = Symbol('foundation-readiness');
const corsMethods = 'GET, POST, PATCH, PUT, DELETE, OPTIONS';
const corsHeaders = [
  'accept',
  'content-type',
  'x-csrf-token',
  'idempotency-key',
  'if-match',
] as const;
function requestedCorsHeaders(value: string | undefined): string[] {
  if (!value) return [];
  const headers = value
    .split(',')
    .map((header) => header.trim().toLowerCase())
    .filter(Boolean);
  if (headers.some((header) => !corsHeaders.includes(header as (typeof corsHeaders)[number])))
    throw new TechnicalError('PermissionDenied');
  return headers;
}
export function securityEventForResponse(
  status: number,
  route: string,
  method: string,
  origin: string | undefined,
  csrf: string | undefined,
  adminOrigin: string | undefined,
): LogEvent | null {
  if (status === 429) return 'RateLimitExceeded';
  if (status === 401)
    return route === '/api/v1/admin/identity/challenge-verifications'
      ? 'MfaFailed'
      : 'AuthenticationFailed';
  if (status !== 403) return null;
  if (method !== 'GET' && route.startsWith('/api/v1/admin/') && origin === adminOrigin && !csrf)
    return 'CsrfRejected';
  return 'AuthorizationDenied';
}
function safeRoute(request: FastifyRequest): string {
  const route = request.routeOptions?.url;
  if (
    typeof route !== 'string' ||
    !route.startsWith('/api/') ||
    route.length > 96 ||
    !/^[a-zA-Z0-9_/:.*-]+$/.test(route)
  )
    return '_unmatched_';
  return route;
}
export function sendSafeProblem(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof DomainError)
    return reply
      .status(error.status)
      .header('X-Request-Id', request.id)
      .header('Cache-Control', 'no-store')
      .type('application/problem+json')
      .send({
        type: 'urn:daromarket:problem:' + error.code,
        title: error.code,
        status: error.status,
        code: error.code,
        detail: 'The request could not be completed.',
        instance: 'urn:daromarket:request:' + request.id,
        requestId: request.id,
        ...(error.meta ? { meta: error.meta } : {}),
      });
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    ['23505', '23503', '23514', '23P01'].includes(String(error.code))
  )
    return sendSafeProblem(new DomainError('Conflict'), request, reply);
  let status = 500;
  if (error instanceof HttpException) status = error.getStatus();
  else if (
    error &&
    typeof error === 'object' &&
    'statusCode' in error &&
    typeof error.statusCode === 'number' &&
    [400, 403, 404, 405, 413, 415, 429, 503].includes(error.statusCode)
  )
    status = error.statusCode;
  const problem =
    error instanceof TechnicalError
      ? createProblem(error.code, request.id, error.fields)
      : createProblem(errorCodeForStatus(status), request.id, undefined, status);
  return reply
    .status(problem.status)
    .header('X-Request-Id', request.id)
    .header('Cache-Control', 'no-store')
    .type('application/problem+json')
    .send(problem);
}
@Catch()
class ProblemFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    sendSafeProblem(
      error,
      host.switchToHttp().getRequest<FastifyRequest>(),
      host.switchToHttp().getResponse<FastifyReply>(),
    );
  }
}
class HealthQueryPipe implements PipeTransform<unknown, unknown> {
  transform(value: unknown): unknown {
    validateHealthQuery(value);
    return value;
  }
}
@Controller('api/v1/health')
class HealthController {
  constructor(@Inject(READINESS) private readonly readiness: () => Promise<void>) {}
  @Get('live')
  live(@Query(new HealthQueryPipe()) query: unknown): { status: 'ok' } {
    void query;
    const result = { status: 'ok' as const };
    validateHealthResponse(result);
    return result;
  }
  @Get('ready')
  async ready(@Query(new HealthQueryPipe()) query: unknown): Promise<{ status: 'ok' }> {
    void query;
    try {
      await this.readiness();
    } catch {
      throw new TechnicalError('ServiceUnavailable');
    }
    return { status: 'ok' };
  }
}
@Module({})
class FoundationModule {}
export interface HttpOverrides {
  onQuery?: (durationMs: number) => void;
  security?: SecurityConfig;
  checkReadiness?: () => Promise<void>;
  logger?: Logger;
}
export async function createHttpApp(
  config: BackendConfig,
  telemetry: Telemetry,
  overrides: HttpOverrides = {},
): Promise<{
  app: NestFastifyApplication;
  listen: () => Promise<unknown>;
  close: () => Promise<void>;
}> {
  const logger = overrides.logger ?? createLogger(config, 'api');
  const database = overrides.checkReadiness
    ? undefined
    : createDatabase(config.database, logger, (duration) => {
        telemetry.databaseDuration.record(duration);
        overrides.onQuery?.(duration);
      });
  const readiness = overrides.checkReadiness ?? database?.checkReadiness;
  if (!readiness) throw new Error('Readiness boundary is required');
  const adapter = new FastifyAdapter({
    logger: false,
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    bodyLimit: 256 * 1024,
    // Percent-encoded Persian slugs can exceed Fastify's 100-byte default.
    // Articles themselves remain bounded by the validated 180-character slug contract.
    routerOptions: { maxParamLength: 2048 },
    requestTimeout: 10000,
    connectionTimeout: 5000,
    keepAliveTimeout: 5000,
    trustProxy: config.trustedProxies.length ? [...config.trustedProxies] : false,
  });
  const app = await NestFactory.create<NestFastifyApplication>(
    {
      module: FoundationModule,
      controllers: [HealthController],
      providers: [{ provide: READINESS, useValue: readiness }],
    },
    adapter,
    { logger: false, abortOnError: false, bodyParser: false },
  );
  app.useGlobalFilters(new ProblemFilter());
  const instance = adapter.getInstance();
  instance.removeContentTypeParser('application/json');
  instance.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_request, body, done) => {
      try {
        done(null, parseStrictJson(String(body)));
      } catch (error) {
        done(error instanceof Error ? error : new DomainError('ValidationError'));
      }
    },
  );
  const contexts = new WeakMap<
    FastifyRequest,
    { start: number; span: ReturnType<Telemetry['tracer']['startSpan']>; route: string }
  >();
  instance.addHook('onRequest', (request, reply, done) => {
    const route = safeRoute(request);
    const span = telemetry.tracer.startSpan(
      (request.method === 'GET' ? 'GET' : 'OTHER') + ' ' + route,
    );
    contexts.set(request, { start: performance.now(), span, route });
    reply
      .header('X-Request-Id', request.id)
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('X-Frame-Options', 'DENY')
      .header('Referrer-Policy', 'no-referrer')
      .header('X-DNS-Prefetch-Control', 'off')
      .header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()')
      .header('Strict-Transport-Security', 'max-age=31536000')
      .header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    const origin = request.headers.origin;
    if (origin) {
      const adminRequest = request.url.startsWith('/api/v1/admin/');
      const allowed =
        (adminRequest && origin === overrides.security?.adminOrigin) ||
        (!adminRequest &&
          (origin === overrides.security?.publicOrigin || config.corsOrigins.includes(origin)));
      if (!allowed) {
        done(new TechnicalError('PermissionDenied'));
        return;
      }
      // Exact equality against the configured admin/public/CORS allowlist is enforced above before echoing.
      // nosemgrep: javascript.express.security.cors-misconfiguration.cors-misconfiguration
      reply
        .header('Access-Control-Allow-Origin', origin) // nosemgrep: javascript.express.security.cors-misconfiguration.cors-misconfiguration
        .header('Access-Control-Allow-Credentials', 'true')
        .header('Vary', 'Origin');
      if (request.method === 'OPTIONS') {
        const requestedMethod = request.headers['access-control-request-method']?.toUpperCase();
        if (!requestedMethod || !corsMethods.split(', ').includes(requestedMethod)) {
          done(new TechnicalError('PermissionDenied'));
          return;
        }
        let requestedHeaders: string[];
        try {
          requestedHeaders = requestedCorsHeaders(
            request.headers['access-control-request-headers'],
          );
        } catch (error) {
          done(error instanceof Error ? error : new TechnicalError('PermissionDenied'));
          return;
        }
        reply
          .status(204)
          .header('Access-Control-Allow-Methods', corsMethods)
          .header('Access-Control-Allow-Headers', requestedHeaders.join(', '))
          .header('Access-Control-Max-Age', '600')
          .send();
        return;
      }
    }
    done();
  });
  let errorWritesInFlight = 0;
  instance.addHook('onResponse', (request, reply, done) => {
    const state = contexts.get(request);
    if (!state) {
      done();
      return;
    }
    const durationMs = Math.round((performance.now() - state.start) * 100) / 100;
    const attributes = {
      route: state.route,
      method: request.method === 'GET' ? 'GET' : 'OTHER',
      statusClass: Math.floor(reply.statusCode / 100) + 'xx',
    };
    telemetry.requests.add(1, attributes);
    telemetry.duration.record(durationMs, attributes);
    const stage = commerceStage(state.route, request.method);
    if (stage) telemetry.commerceOutcomes.add(1, { stage, statusClass: attributes.statusClass });
    // Best-effort, bounded and non-blocking. Never persist URLs, bodies, cookies or provider payloads.
    const relevantFailure =
      reply.statusCode >= 500 ||
      (reply.statusCode >= 400 &&
        ['cart', 'checkout', 'payment', 'shipping'].includes(stage ?? ''));
    if (
      database &&
      relevantFailure &&
      !state.route.includes('/errors/') &&
      errorWritesInFlight < 16
    ) {
      errorWritesInFlight++;
      void writeTransaction(database.db, (tx) =>
        recordApiFailure(tx, {
          requestId: request.id,
          traceId: state.span.spanContext().traceId,
          routeClass: stage ?? 'other',
          release: config.release,
          httpStatus: reply.statusCode,
        }),
      )
        .catch(() =>
          logger('warn', 'DependencyUnavailable', { code: 'ErrorMonitoringWriteFailed' }),
        )
        .finally(() => {
          errorWritesInFlight--;
        });
    }
    state.span.setAttribute('http.response.status_code', reply.statusCode);
    logger(
      reply.statusCode >= 500 ? 'error' : 'info',
      reply.statusCode >= 400 ? 'RequestFailed' : 'RequestCompleted',
      {
        requestId: request.id,
        traceId: state.span.spanContext().traceId,
        route: state.route,
        durationMs,
        status: reply.statusCode,
        ...(reply.statusCode >= 400 ? { code: errorCodeForStatus(reply.statusCode) } : {}),
      },
    );
    const securityEvent = securityEventForResponse(
      reply.statusCode,
      state.route,
      request.method,
      typeof request.headers.origin === 'string' ? request.headers.origin : undefined,
      typeof request.headers['x-csrf-token'] === 'string'
        ? request.headers['x-csrf-token']
        : undefined,
      overrides.security?.adminOrigin,
    );
    if (securityEvent)
      logger('warn', securityEvent, {
        requestId: request.id,
        traceId: state.span.spanContext().traceId,
        route: state.route,
        status: reply.statusCode,
        code: errorCodeForStatus(reply.statusCode),
      });
    state.span.end();
    contexts.delete(request);
    done();
  });
  instance.addHook('preSerialization', (request, _reply, payload, done) => {
    if (
      commerceStage(safeRoute(request), request.method) === 'search' &&
      payload &&
      typeof payload === 'object' &&
      'queryState' in payload
    ) {
      const state = payload.queryState;
      if (state === 'results' || state === 'no_results' || state === 'empty')
        telemetry.searchOutcomes.add(1, { state });
    }
    done(null, payload);
  });
  if (database && !overrides.security) throw new Error('Security configuration required');
  const commerce =
    database && overrides.security
      ? registerCommerce(instance, database.db, config, overrides.security)
      : undefined;
  if (database && overrides.security) {
    registerLocalPaymentSimulator(instance, database.db, config, overrides.security);
    registerZibalPaymentRoutes(instance, database.db, config, overrides.security);
    registerDigipayRoutes(instance, database.db, config, overrides.security);
  }
  await app.init();
  // Nest installs adapter error/not-found handlers and routes them through the global filter.
  // Registering a second Fastify handler here conflicts with Nest's lifecycle.
  await instance.ready();
  return {
    app,
    listen: () => app.listen(config.port, config.host),
    close: async () => {
      await app.close();
      commerce?.close();
      await database?.close();
    },
  };
}
