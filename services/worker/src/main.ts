/**
 * The worker runs four loops on one tick:
 *
 * - missed heartbeats: monitors past their deadline go down and alert,
 * - expired mutes: muted issues whose time ran out start alerting again,
 * - delivery: pending alerts are sent with retries and backoff,
 * - retention, once an hour: old events, pings and notifications are deleted, and so are
 *   expired rate-limit counters (groundwork's gw_rate_limits).
 *
 * Every query claims rows with SKIP LOCKED, so running two workers is safe
 * (and how you get rid of a single point of failure).
 */
import { createDatabase, DEFAULT_DATABASE_URL, rateLimits } from "@faultline/db";
import { applyRetention, checkOverdue, deliverPending, unmuteExpired } from "@faultline/db/ops";
import { init } from "@vantedev/faultline-sdk";
import { createRateLimiter } from "@vantedev/groundwork/rate-limit";
import { z } from "zod";

const env = z
  .object({
    DATABASE_URL: z.string().default(DEFAULT_DATABASE_URL),
    APP_URL: z.url().default("http://localhost:3000"),
    WORKER_TICK_SECONDS: z.coerce.number().int().min(1).max(300).default(10),
    WORKER_PORT: z.coerce.number().int().default(8081),
    /** The worker can report its own errors to a Faultline project, even this one. */
    FAULTLINE_DSN: z.string().optional(),
  })
  .parse(process.env);

const faultline = init({ dsn: env.FAULTLINE_DSN, tags: { service: "worker" } });
const database = createDatabase(env.DATABASE_URL, { max: 4 });
const db = database.db;
// The web app counts rate limits; the worker only deletes expired counters. Cleaning up never
// hashes a subject, so the worker needs no BETTER_AUTH_SECRET: groundwork reads the secret
// only when a limit is checked.
const limiter = createRateLimiter({
  db,
  table: rateLimits,
  secret: () => {
    throw new Error("The worker only cleans up rate limits; it never checks one.");
  },
});
// Alerts to http:// URLs are only allowed when the app itself runs on http (local development).
const allowHttp = env.APP_URL.startsWith("http://");

const log = (msg: string, data?: Record<string, unknown>) =>
  console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...data }));

let lastRetention = 0;
let lastTickAt = 0;
let stopping = false;

async function tick() {
  const started = Date.now();
  const down = await checkOverdue(db, env.APP_URL);
  const unmuted = await unmuteExpired(db);
  let delivered = { claimed: 0, sent: 0 };
  // Drain in batches so a burst of alerts does not wait a tick per 20.
  for (let i = 0; i < 10; i++) {
    const r = await deliverPending(db, { allowHttp });
    delivered = { claimed: delivered.claimed + r.claimed, sent: delivered.sent + r.sent };
    if (r.claimed < 20) break;
  }
  if (Date.now() - lastRetention > 3_600_000) {
    lastRetention = Date.now();
    const removed = await applyRetention(db);
    const rateLimitCounters = await limiter.cleanup();
    log("retention", { ...removed, rateLimitCounters });
  }
  if (down || unmuted || delivered.claimed) {
    log("tick", { down, unmuted, ...delivered, ms: Date.now() - started });
  }
  lastTickAt = Date.now();
}

async function loop() {
  while (!stopping) {
    try {
      await tick();
    } catch (err) {
      console.error(err);
      faultline.capture(err, { tags: { loop: "tick" } });
    }
    await Bun.sleep(env.WORKER_TICK_SECONDS * 1000);
  }
}

// Health: unhealthy when the loop has not completed a tick in three intervals.
const server = Bun.serve({
  port: env.WORKER_PORT,
  fetch(req) {
    if (new URL(req.url).pathname !== "/healthz") return new Response("not found", { status: 404 });
    const healthy = Date.now() - lastTickAt < env.WORKER_TICK_SECONDS * 3000 + 5000;
    return Response.json(
      { ok: healthy, lastTickAt: new Date(lastTickAt).toISOString() },
      { status: healthy ? 200 : 503 },
    );
  },
});

async function shutdown() {
  stopping = true;
  server.stop();
  await faultline.flush(2000);
  await database.close();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

log("worker started", { tickSeconds: env.WORKER_TICK_SECONDS, port: env.WORKER_PORT });
void loop();
