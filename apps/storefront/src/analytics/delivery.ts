export const TELEMETRY_MAX_QUEUE = 100;
export const TELEMETRY_MAX_ATTEMPTS = 4;
export const TELEMETRY_BATCH_SIZE = 25;
export const TELEMETRY_INITIAL_DELAY_MS = 350;
export const TELEMETRY_MAX_BACKOFF_MS = 8_000;

type Entry<T> = { value: T; attempts: number };

export function telemetryRetryDelayMs(attempts: number, jitterUnit = Math.random()): number {
  const boundedAttempts = Math.max(1, Math.min(TELEMETRY_MAX_ATTEMPTS, attempts));
  const exponential = Math.min(
    TELEMETRY_MAX_BACKOFF_MS,
    TELEMETRY_INITIAL_DELAY_MS * 2 ** boundedAttempts,
  );
  const jitter = Math.floor(Math.max(0, Math.min(1, jitterUnit)) * 250);
  return Math.min(TELEMETRY_MAX_BACKOFF_MS, exponential + jitter);
}

export class BrowserTelemetryDelivery<T> {
  private queue: Entry<T>[] = [];
  private timer: number | undefined;
  private flushing = false;

  constructor(
    private readonly send: (values: T[]) => Promise<void>,
    private readonly beaconPath: string,
    private readonly envelope: (values: T[]) => unknown,
  ) {}

  enqueue(value: T): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    this.queue.push({ value, attempts: 0 });
    if (this.queue.length > TELEMETRY_MAX_QUEUE)
      this.queue.splice(0, this.queue.length - TELEMETRY_MAX_QUEUE);
    if (document.visibilityState === 'hidden') this.beaconFlush();
    else if (this.queue.length >= 10) void this.flush();
    else this.schedule();
  }

  async flush(): Promise<void> {
    if (this.flushing || !this.queue.length) return;
    if (this.timer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(this.timer);
      this.timer = undefined;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    this.flushing = true;
    const batch = this.queue.splice(0, TELEMETRY_BATCH_SIZE);
    let failed = false;
    let retryAttempts = 0;
    try {
      await this.send(batch.map((entry) => entry.value));
    } catch {
      failed = true;
      const retry = batch
        .map((entry) => ({ value: entry.value, attempts: entry.attempts + 1 }))
        .filter((entry) => entry.attempts < TELEMETRY_MAX_ATTEMPTS);
      retryAttempts = retry.reduce((maximum, entry) => Math.max(maximum, entry.attempts), 0);
      this.queue = [...retry, ...this.queue].slice(0, TELEMETRY_MAX_QUEUE);
    } finally {
      this.flushing = false;
      if (!this.queue.length) return;
      if (failed) this.schedule(telemetryRetryDelayMs(retryAttempts || 1));
      else this.schedule();
    }
  }

  schedule(delay = TELEMETRY_INITIAL_DELAY_MS): void {
    if (typeof window === 'undefined' || this.timer !== undefined) return;
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      void this.flush();
    }, delay);
  }

  online(): void {
    if (!this.queue.length) return;
    if (this.timer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(this.timer);
      this.timer = undefined;
    }
    void this.flush();
  }

  beaconFlush(): void {
    if (!this.queue.length || typeof navigator === 'undefined') return;
    const batch = this.queue.splice(0, TELEMETRY_BATCH_SIZE);
    try {
      const body = JSON.stringify(this.envelope(batch.map((entry) => entry.value)));
      navigator.sendBeacon(
        this.beaconPath,
        new Blob([body], { type: 'application/json' }),
      );
    } catch {
      // Lifecycle telemetry is best-effort. Do not retain an unload-time retry loop.
    }
  }
}
