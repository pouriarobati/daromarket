import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './process.mjs';

function requireCheck(value, message) {
  if (!value) throw new Error(message);
}
async function text(path) {
  return readFile(resolve(root, path), 'utf8');
}

export async function runObservabilityPreflight(env = process.env) {
  const policy = JSON.parse(await text('docs/deployment/observability-policy.json'));
  requireCheck(policy.schemaVersion === 1, 'Unsupported observability policy schema');
  requireCheck(policy.scope === 'production-operations', 'Unexpected observability policy scope');
  requireCheck(policy.serviceObjectives?.apiAvailabilityPercent >= 99, 'Availability SLO missing');
  requireCheck(policy.serviceObjectives?.apiP95LatencyMs > 0, 'Latency SLO missing');
  const alertIds = new Set(policy.alerts?.map((item) => item.id));
  for (const id of [
    'api-readiness-down',
    'api-5xx-high',
    'api-p95-slow',
    'outbox-age-high',
    'worker-errors',
    'telemetry-missing',
  ])
    requireCheck(alertIds.has(id), 'Missing alert policy: ' + id);

  const telemetry = await text('apps/api/src/foundation/telemetry.ts');
  for (const metric of [
    'http.server.requests',
    'http.server.duration',
    'outbox.delivery.attempts',
    'outbox.delivery.age',
    'outbox.relay.heartbeat',
    'outbox.consumer.heartbeat',
    'outbox.outstanding.oldest_age',
    'outbox.delivery.pending_count',
    'outbox.delivery.dead_letter_count',
    'worker.sweep.heartbeat',
  ])
    requireCheck(telemetry.includes(metric), 'Missing telemetry metric: ' + metric);

  const logging = await text('apps/api/src/foundation/logging.ts');
  for (const field of ['release', 'environment', 'requestId', 'traceId'])
    requireCheck(logging.includes(field), 'Missing structured log field: ' + field);

  if (env.DARO_ENV === 'production') {
    requireCheck(env.DARO_TELEMETRY_ENABLED === 'true', 'Production telemetry must be enabled');
    const endpoint = new URL(env.DARO_OTLP_ENDPOINT ?? '');
    requireCheck(
      ['http:', 'https:'].includes(endpoint.protocol),
      'Invalid production OTLP endpoint',
    );
    requireCheck(
      !['localhost', '127.0.0.1'].includes(endpoint.hostname),
      'Production OTLP endpoint cannot be local',
    );
    requireCheck(
      Boolean(env.DARO_RELEASE && env.DARO_RELEASE !== 'development'),
      'Production release identifier required',
    );
  }
  console.log('PASS: observability policy, metrics, logs and production telemetry contract.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runObservabilityPreflight().catch((error) => {
    process.stderr.write(
      (error instanceof Error ? error.message : 'Observability preflight failed') + '\n',
    );
    process.exitCode = 1;
  });
