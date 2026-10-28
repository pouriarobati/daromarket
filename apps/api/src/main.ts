import { loadRuntimeConfig } from './modules/configuration/vault.js';
import { loadSecurityConfig } from './config/security.js';
import { createLogger } from './foundation/logging.js';
import { initializeTelemetry } from './foundation/telemetry.js';
async function main(): Promise<void> {
  const mode = process.argv[2] ?? 'api';
  if (mode !== 'api' && mode !== 'worker') throw new Error('Invalid runtime mode');
  const config = await loadRuntimeConfig();
  const security = loadSecurityConfig();
  const logger = createLogger(config, mode);
  // Initialization precedes framework/worker imports. Only stable trace/metric signals are enabled.
  const telemetry = initializeTelemetry(config, mode);
  let service: { close: () => Promise<void> };
  try {
    if (mode === 'api') {
      const { createHttpApp } = await import('./http/app.js');
      const http = await createHttpApp(config, telemetry, { security });
      try {
        await http.listen();
      } catch {
        await http.close();
        throw new Error('HTTP startup failed');
      }
      service = http;
    } else {
      const [{ startWorker }, { retentionPolicyFromEnvironment }] = await Promise.all([
        import('./worker.js'),
        import('./foundation/retention.js'),
      ]);
      service = await startWorker(
        config,
        telemetry,
        logger,
        security,
        retentionPolicyFromEnvironment(process.env),
      );
    }
  } catch {
    await telemetry.shutdown();
    throw new Error('Foundation startup failed');
  }
  logger('info', 'Startup');
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    const timer = setTimeout(() => {
      process.exit(1);
    }, 8000);
    timer.unref();
    try {
      await service.close();
      await telemetry.shutdown();
      logger('info', 'Shutdown');
    } catch {
      logger('error', 'DependencyUnavailable', { code: 'ShutdownFailed' });
      process.exitCode = 1;
    } finally {
      clearTimeout(timer);
    }
  };
  process.once('SIGTERM', () => {
    void shutdown();
  });
  process.once('SIGINT', () => {
    void shutdown();
  });
}
await main().catch(() => {
  process.stderr.write(
    JSON.stringify({
      time: new Date().toISOString(),
      severity: 'error',
      event: 'ConfigurationInvalid',
      code: 'FoundationStartupFailed',
    }) + '\n',
  );
  process.exitCode = 1;
});
