import { NodeTracerProvider, BatchSpanProcessor } from '@opentelemetry/sdk-trace-node';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import type { BackendConfig } from '../config/environment.js';
export function initializeTelemetry(
  config: Pick<BackendConfig, 'environment' | 'release' | 'telemetry'>,
  service: 'api' | 'worker',
) {
  const resource = resourceFromAttributes({
    'service.name': 'daromarket-' + service,
    'service.version': config.release,
    'deployment.environment.name': config.environment,
  });
  const endpoint = config.telemetry.endpoint;
  const traces = new NodeTracerProvider({
    resource,
    spanProcessors:
      config.telemetry.enabled && endpoint
        ? [
            new BatchSpanProcessor(
              new OTLPTraceExporter({ url: endpoint + '/v1/traces', timeoutMillis: 500 }),
              {
                maxQueueSize: 256,
                maxExportBatchSize: 64,
                scheduledDelayMillis: 1000,
                exportTimeoutMillis: 1000,
              },
            ),
          ]
        : [],
  });
  const metrics = new MeterProvider({
    resource,
    readers:
      config.telemetry.enabled && endpoint
        ? [
            new PeriodicExportingMetricReader({
              exporter: new OTLPMetricExporter({
                url: endpoint + '/v1/metrics',
                timeoutMillis: 500,
              }),
              exportIntervalMillis: 5000,
              exportTimeoutMillis: 1000,
            }),
          ]
        : [],
  });
  traces.register();
  const meter = metrics.getMeter('foundation');
  return {
    tracer: traces.getTracer('foundation'),
    requests: meter.createCounter('http.server.requests'),
    duration: meter.createHistogram('http.server.duration', { unit: 'ms' }),
    databaseDuration: meter.createHistogram('db.query.duration', { unit: 'ms' }),
    commerceOutcomes: meter.createCounter('commerce.stage.requests'),
    searchOutcomes: meter.createCounter('commerce.search.responses'),
    outboxAttempts: meter.createCounter('outbox.delivery.attempts'),
    outboxAge: meter.createHistogram('outbox.delivery.age', { unit: 's' }),
    outboxRelayHeartbeat: meter.createCounter('outbox.relay.heartbeat'),
    outboxConsumerHeartbeat: meter.createCounter('outbox.consumer.heartbeat'),
    outboxOldestOutstandingAge: meter.createHistogram('outbox.outstanding.oldest_age', {
      unit: 's',
    }),
    outboxPendingCount: meter.createHistogram('outbox.delivery.pending_count', {
      unit: '{delivery}',
    }),
    outboxDeadLetterCount: meter.createHistogram('outbox.delivery.dead_letter_count', {
      unit: '{delivery}',
    }),
    workerSweepHeartbeat: meter.createCounter('worker.sweep.heartbeat'),
    shutdown: async () => {
      await Promise.allSettled([traces.shutdown(), metrics.shutdown()]);
    },
  };
}
export type Telemetry = ReturnType<typeof initializeTelemetry>;
