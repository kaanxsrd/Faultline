import "server-only";
import { rateLimits as rateLimitsTable } from "@faultline/db";
import { createRateLimiter, type RateLimitRule } from "@vantedev/groundwork/rate-limit";
import { getDb } from "./db";
import { env } from "./env";

/**
 * Fixed-window limits kept in Postgres by groundwork, so every web instance shares one count.
 * Created on first use, like the database pool, so `next build` needs no secrets.
 */
interface Limits {
  /** Events per project: 1,000 a minute, each event counting once. */
  readonly ingest: RateLimitRule;
  /** Pings per monitor: 60 a minute. */
  readonly heartbeat: RateLimitRule;
  /** Requests per API token: 300 a minute. */
  readonly api: RateLimitRule;
}

const globalForLimits = globalThis as unknown as { faultlineLimits?: Limits };

export function limits(): Limits {
  globalForLimits.faultlineLimits ??= createLimits();
  return globalForLimits.faultlineLimits;
}

function createLimits(): Limits {
  const limiter = createRateLimiter({
    db: getDb(),
    table: rateLimitsTable,
    // groundwork derives its own keys from this (HKDF), so sharing the app secret is safe and
    // needs no new setting. Rotating it only resets the current windows.
    secret: env().BETTER_AUTH_SECRET,
  });
  return {
    ingest: limiter.rule({ name: "ingest", limit: 1_000, window: "1m" }),
    heartbeat: limiter.rule({ name: "heartbeat", limit: 60, window: "1m" }),
    api: limiter.rule({ name: "api", limit: 300, window: "1m" }),
  };
}
