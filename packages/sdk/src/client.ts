import { type Dsn, type HeartbeatKind, heartbeatUrl, ingestUrl, parseDsn } from "./dsn";
import { toException } from "./stack";
import { Transport } from "./transport";
import type { Breadcrumb, CaptureContext, EventPayload, EventUser, Level } from "./types";

export const SDK_NAME = "@vantedev/faultline-sdk";
export const SDK_VERSION = "1.0.0";

export interface FaultlineOptions {
  /** `https://flp_…@faultline.vante.app`. Without one the client is a silent no-op, handy in tests. */
  dsn?: string | undefined;
  /** Usually a git sha or package version. Issues that come back in a new release are flagged. */
  release?: string;
  /** `production`, `staging`… Defaults to `NODE_ENV` or `production`. */
  environment?: string;
  /** Defaults to the host name. */
  server?: string;
  /** Tags added to every event, e.g. `{ bot: "mainframe" }`. */
  tags?: Record<string, string>;
  /** Paths under this directory are shown relative to it. Defaults to `process.cwd()`. */
  root?: string;
  /** Report `uncaughtException` and `unhandledRejection`. Default true. */
  captureUnhandled?: boolean;
  /** Return null to drop an event, or a changed copy to send instead. */
  beforeSend?: (event: EventPayload) => EventPayload | null;
  /** Fraction of error events to keep, 0–1. Default 1. */
  sampleRate?: number;
  /** Breadcrumbs kept per client. Default 30. */
  maxBreadcrumbs?: number;
  /** Logs transport problems with console.warn. */
  debug?: boolean;
  /** For tests or unusual runtimes. */
  fetch?: typeof fetch;
}

interface Scope {
  tags: Record<string, string>;
  user?: EventUser | undefined;
  extra: Record<string, unknown>;
}

function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function stringTags(tags: CaptureContext["tags"]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(tags ?? {})) {
    if (v === undefined || v === null) continue;
    out[k.slice(0, 64)] = String(v).slice(0, 200);
  }
  return out;
}

function env(name: string): string | undefined {
  return typeof process !== "undefined" ? process.env?.[name] : undefined;
}

function hostName(): string | undefined {
  return env("HOSTNAME") ?? env("COMPUTERNAME");
}

function runtime(): { name: string; version: string } | undefined {
  const g = globalThis as { Bun?: { version: string }; process?: { versions?: { node?: string } } };
  if (g.Bun) return { name: "bun", version: g.Bun.version };
  if (g.process?.versions?.node) return { name: "node", version: g.process.versions.node };
  return undefined;
}

/** Shared between a client and the scopes made from it. */
interface Core {
  dsn: Dsn | undefined;
  transport: Transport | undefined;
  options: FaultlineOptions;
  breadcrumbs: Breadcrumb[];
  fetch: typeof fetch;
  seen: WeakSet<object>;
}

export class Faultline {
  private constructor(
    private readonly core: Core,
    private readonly scopeData: Scope,
  ) {}

  static create(options: FaultlineOptions = {}): Faultline {
    const dsn = options.dsn ? parseDsn(options.dsn) : undefined;
    const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    const debug = options.debug ? (m: string) => console.warn(`[faultline] ${m}`) : () => undefined;
    const transport = dsn
      ? new Transport({
          url: ingestUrl(dsn),
          key: dsn.key,
          maxQueue: 100,
          flushIntervalMs: 1_000,
          fetch: doFetch,
          onDebug: debug,
        })
      : undefined;
    const core: Core = {
      dsn,
      transport,
      options,
      breadcrumbs: [],
      fetch: doFetch,
      seen: new WeakSet(),
    };
    return new Faultline(core, { tags: { ...options.tags }, extra: {} });
  }

  /** True when a DSN was given, so events actually leave the process. */
  get enabled(): boolean {
    return this.core.transport !== undefined;
  }

  /**
   * A child client with extra context that every event from it carries.
   * `faultline.scope({ tags: { bot: "security" } })` per bot, or per command.
   */
  scope(ctx: { tags?: CaptureContext["tags"]; user?: EventUser; extra?: Record<string, unknown> }) {
    return new Faultline(this.core, {
      tags: { ...this.scopeData.tags, ...stringTags(ctx.tags) },
      user: ctx.user ?? this.scopeData.user,
      extra: { ...this.scopeData.extra, ...ctx.extra },
    });
  }

  addBreadcrumb(message: string, data?: Omit<Breadcrumb, "message" | "timestamp">): void {
    const max = this.core.options.maxBreadcrumbs ?? 30;
    this.core.breadcrumbs.push({ timestamp: new Date().toISOString(), message, ...data });
    if (this.core.breadcrumbs.length > max) this.core.breadcrumbs.shift();
  }

  /** Reports an error. Returns the event id, or undefined if it was dropped. */
  capture(error: unknown, ctx: CaptureContext = {}): string | undefined {
    if (typeof error === "object" && error !== null) {
      // The same error caught by a command handler and then again by a global hook is one event.
      if (this.core.seen.has(error)) return undefined;
      this.core.seen.add(error);
    }
    const rate = this.core.options.sampleRate ?? 1;
    if (rate < 1 && Math.random() >= rate) return undefined;
    const root = this.core.options.root ?? (typeof process !== "undefined" ? process.cwd() : "");
    return this.send({
      ...this.base(ctx, ctx.level ?? "error"),
      exception: toException(error, root),
    });
  }

  /** Reports something that is not an exception, e.g. "rate limited by Discord for 30s". */
  captureMessage(message: string, ctx: CaptureContext = {}): string | undefined {
    return this.send({ ...this.base(ctx, ctx.level ?? "info"), message: message.slice(0, 8_000) });
  }

  private base(ctx: CaptureContext, level: Level): EventPayload {
    const o = this.core.options;
    const event: EventPayload = {
      id: randomId(),
      timestamp: new Date().toISOString(),
      level,
      tags: { ...this.scopeData.tags, ...stringTags(ctx.tags) },
      sdk: { name: SDK_NAME, version: SDK_VERSION },
      environment: o.environment ?? env("NODE_ENV") ?? "production",
    };
    const user = ctx.user ?? this.scopeData.user;
    if (user) event.user = user;
    const extra = { ...this.scopeData.extra, ...ctx.extra };
    if (Object.keys(extra).length) event.extra = extra;
    if (this.core.breadcrumbs.length) event.breadcrumbs = [...this.core.breadcrumbs];
    if (o.release) event.release = o.release;
    const server = o.server ?? hostName();
    if (server) event.server = server;
    const rt = runtime();
    if (rt) event.runtime = rt;
    if (ctx.fingerprint) event.fingerprint = ctx.fingerprint;
    return event;
  }

  private send(event: EventPayload): string | undefined {
    const transport = this.core.transport;
    if (!transport) return undefined;
    let out: EventPayload | null = event;
    try {
      out = this.core.options.beforeSend ? this.core.options.beforeSend(event) : event;
    } catch {
      out = event;
    }
    if (!out) return undefined;
    try {
      // Extra values may be anything; make sure the batch will serialise.
      if (out.extra) out.extra = JSON.parse(JSON.stringify(out.extra, safeReplacer()));
    } catch {
      delete out.extra;
    }
    transport.enqueue(out);
    return out.id;
  }

  /**
   * Pings a heartbeat monitor by slug. Monitors are created in the dashboard,
   * with the API, or on first ping when the project allows it.
   */
  async heartbeat(
    monitor: string,
    kind: HeartbeatKind = "success",
    body?: string,
  ): Promise<boolean> {
    const dsn = this.core.dsn;
    if (!dsn) return false;
    try {
      const res = await this.core.fetch(heartbeatUrl(dsn, monitor, kind), {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: body?.slice(-10_000) ?? "",
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Runs a job between a start and a finish ping. A throw sends a fail ping
   * with the message, is captured as an error tagged with the monitor, and is
   * re-thrown. If the job never finishes, the monitor's grace period catches it.
   */
  async monitor<T>(monitor: string, job: () => Promise<T> | T): Promise<T> {
    void this.heartbeat(monitor, "start");
    try {
      const result = await job();
      await this.heartbeat(monitor, "success");
      return result;
    } catch (err) {
      this.capture(err, { tags: { monitor } });
      await this.heartbeat(monitor, "fail", err instanceof Error ? err.message : String(err));
      throw err;
    }
  }

  /** Waits for queued events to be sent. Call before `process.exit()`. */
  flush(timeoutMs?: number): Promise<boolean> {
    return this.core.transport?.flush(timeoutMs) ?? Promise.resolve(true);
  }

  /** Events dropped because the queue was full or retries ran out. */
  get dropped(): number {
    return this.core.transport?.dropped ?? 0;
  }
}

function safeReplacer() {
  const seen = new WeakSet<object>();
  return (_key: string, value: unknown) => {
    if (typeof value === "bigint") return value.toString();
    if (value instanceof Error) return { name: value.name, message: value.message };
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) return "[circular]";
      seen.add(value);
    }
    if (typeof value === "string" && value.length > 4_000) return `${value.slice(0, 4_000)}…`;
    return value;
  };
}
