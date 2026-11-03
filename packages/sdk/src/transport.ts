import type { EventPayload } from "./types";

export interface TransportOptions {
  url: string;
  key: string;
  /** Events waiting to be sent; the oldest are dropped past this. */
  maxQueue: number;
  /** Batch window. Events captured within it go out in one request. */
  flushIntervalMs: number;
  fetch: typeof fetch;
  onDebug: (message: string) => void;
}

const MAX_BATCH = 25;
const RETRY_DELAYS = [1_000, 4_000, 15_000];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Batches events and posts them with retries. Never throws into the caller:
 * an error tracker that crashes the app it watches is worse than none.
 */
export class Transport {
  private queue: EventPayload[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private inflight = new Set<Promise<void>>();
  private pausedUntil = 0;
  dropped = 0;

  constructor(private readonly opts: TransportOptions) {}

  enqueue(event: EventPayload): void {
    this.queue.push(event);
    if (this.queue.length > this.opts.maxQueue) {
      this.queue.shift();
      this.dropped++;
    }
    if (this.queue.length >= MAX_BATCH) this.drain();
    else if (!this.timer) {
      this.timer = setTimeout(() => this.drain(), this.opts.flushIntervalMs);
      // Never keep a process alive just to send telemetry.
      (this.timer as { unref?: () => void }).unref?.();
    }
  }

  private drain(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    while (this.queue.length) {
      const batch = this.queue.splice(0, MAX_BATCH);
      const p = this.send(batch).finally(() => this.inflight.delete(p));
      this.inflight.add(p);
    }
  }

  private async send(batch: EventPayload[]): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      const wait = this.pausedUntil - Date.now();
      if (wait > 0) await sleep(Math.min(wait, 60_000));
      try {
        const res = await this.opts.fetch(this.opts.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-faultline-key": this.opts.key,
          },
          body: JSON.stringify({ events: batch }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) return;
        if (res.status === 429) {
          const after = Number(res.headers.get("retry-after") ?? "10");
          this.pausedUntil = Date.now() + (Number.isFinite(after) ? after : 10) * 1000;
        } else if (res.status < 500) {
          // 400/401/413: retrying will not help.
          this.opts.onDebug(`ingest rejected ${batch.length} event(s): HTTP ${res.status}`);
          return;
        }
      } catch (err) {
        this.opts.onDebug(`ingest failed: ${(err as Error).message}`);
      }
      const delay = RETRY_DELAYS[attempt];
      if (delay === undefined) {
        this.dropped += batch.length;
        return;
      }
      await sleep(delay);
    }
  }

  /** Sends everything queued. Resolves false if `timeoutMs` passed first. */
  async flush(timeoutMs = 5_000): Promise<boolean> {
    this.drain();
    if (!this.inflight.size) return true;
    const all = Promise.all([...this.inflight]).then(() => true);
    const timeout = sleep(timeoutMs).then(() => false);
    return Promise.race([all, timeout]);
  }
}
