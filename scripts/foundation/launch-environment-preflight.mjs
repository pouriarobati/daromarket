import { validateLaunchEnvironment } from '../../apps/api/dist/config/launch.js';

try {
  const summary = validateLaunchEnvironment(process.env);
  console.log(
    `PASS: production environment contract; release=${summary.release}; telemetry=enabled; origins=validated.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Launch environment preflight failed');
  process.exitCode = 1;
}
