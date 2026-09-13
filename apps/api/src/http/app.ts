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
import { createDatabase } from '../foundation/database.js';
import { createLogger, type Logger } from '../foundation/logging.js';
import { createProblem, errorCodeForStatus, TechnicalError } from '../foundation/problem.js';
import { validateHealthQuery, validateHealthResponse } from '../foundation/validation.js';
import type { Telemetry } from '../foundation/telemetry.js';
const READINESS = Symbol('foundation-readiness');
function safeRoute(url: string): string {
  const path = url.split('?')[0];
  return path === '/api/v1/health/live' || path === '/api/v1/health/ready' ? path : '_unmatched_';
}
export function sendSafeProblem(error: unknown, request: FastifyRequest, reply: FastifyReply) {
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
  const database = overrides.checkReadiness ? undefined : createDatabase(config.database, logger);
  const readiness = overrides.checkReadiness ?? database?.checkReadiness;
  if (!readiness) throw new Error('Readiness boundary is required');
  const adapter = new FastifyAdapter({
    logger: false,
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    bodyLimit: 256 * 1024,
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
    { logger: false, abortOnError: false },
  );
  app.useGlobalFilters(new ProblemFilter());
  const instance = adapter.getInstance();
  const contexts = new WeakMap<
    FastifyRequest,
    { start: number; span: ReturnType<Telemetry['tracer']['startSpan']>; route: string }
  >();
  instance.addHook('onRequest', (request, reply, done) => {
    const route = safeRoute(request.url);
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
      .header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    const origin = request.headers.origin;
    if (origin) {
      if (!config.corsOrigins.includes(origin)) {
        done(new TechnicalError('PermissionDenied'));
        return;
      }
      reply.header('Access-Control-Allow-Origin', origin).header('Vary', 'Origin');
    }
    done();
  });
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
    state.span.end();
    contexts.delete(request);
    done();
  });
  await app.init();
  // Nest installs adapter error/not-found handlers and routes them through the global filter.
  // Registering a second Fastify handler here conflicts with Nest's lifecycle.
  await instance.ready();
  return {
    app,
    listen: () => app.listen(config.port, config.host),
    close: async () => {
      await app.close();
      await database?.close();
    },
  };
}
