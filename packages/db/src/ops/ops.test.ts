/**
 * Runs against a real PostgreSQL: set TEST_DATABASE_URL to a migrated database
 * that is not your development one (the tests move clocks years ahead, which
 * marks every monitor in the database down). Skipped when it is not set.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { projectKey, randomString, webhookSecret } from "@faultline/core";
import { and, eq } from "drizzle-orm";
import { createDatabase } from "../index";
import {
  alertChannel,
  issue,
  monitor,
  monitorIncident,
  notification,
  organization,
  project,
} from "../schema";
import { deliverPending } from "./deliver";
import { checkOverdue, monitorBySlug, recordPing } from "./heartbeats";
import { ingestEvents, projectByIngestKey } from "./ingest";

const url = process.env.TEST_DATABASE_URL;
const APP = "https://faultline.test";
const database = url ? createDatabase(url, { max: 4 }) : null;
afterAll(() => database?.close());

const run = url ? describe : describe.skip;

async function setup() {
  if (!database) throw new Error("no database");
  const db = database.db;
  const suffix = randomString(8).toLowerCase();
  const [org] = await db
    .insert(organization)
    .values({ slug: `t-${suffix}`, name: "Test" })
    .returning();
  const key = projectKey();
  const [proj] = await db
    .insert(project)
    .values({
      organizationId: org!.id,
      slug: "bots",
      name: "Bots",
      shortPrefix: "BOTS",
      ingestKey: key,
    })
    .returning();
  await db.insert(alertChannel).values({
    projectId: proj!.id,
    name: "hook",
    type: "webhook",
    url: "https://receiver.test/hook",
    secret: webhookSecret(),
    kinds: ["issue.new", "issue.regressed", "monitor.down", "monitor.up"],
  });
  const ingestProject = await projectByIngestKey(db, key);
  return { db, key, project: proj!, ingestProject: ingestProject! };
}

const hex = () =>
  Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

function evt(fn = "execute", value = "boom") {
  return {
    id: hex(),
    timestamp: new Date().toISOString(),
    level: "error",
    tags: { bot: "mainframe" },
    exception: {
      type: "TypeError",
      value,
      frames: [{ file: "src/commands/ban.ts", function: fn, line: 10, inApp: true }],
    },
    sdk: { name: "test", version: "1" },
  };
}

run("ingest", () => {
  test("groups by fingerprint, dedupes ids and alerts once per new issue", async () => {
    const { db, project: p, ingestProject } = await setup();
    const first = evt();
    const r = await ingestEvents(
      db,
      ingestProject,
      [first, evt(), evt("other"), first, { nope: 1 }],
      APP,
    );
    expect(r.accepted).toBe(3);
    expect(r.duplicates).toBe(1);
    expect(r.rejected).toHaveLength(1);
    expect(r.issues).toEqual(["BOTS-1", "BOTS-1", "BOTS-2"]);
    const issues = await db.select().from(issue).where(eq(issue.projectId, p.id));
    expect(issues.find((i) => i.shortNumber === 1)?.count).toBe(2);
    const alerts = await db.select().from(notification).where(eq(notification.projectId, p.id));
    expect(alerts.map((a) => a.kind).sort()).toEqual(["issue.new", "issue.new"]);
  });

  test("a resolved issue that happens again regresses", async () => {
    const { db, project: p, ingestProject } = await setup();
    await ingestEvents(db, ingestProject, [evt()], APP);
    await db
      .update(issue)
      .set({ status: "resolved", resolvedAt: new Date() })
      .where(eq(issue.projectId, p.id));
    await ingestEvents(db, ingestProject, [evt()], APP);
    const [row] = await db.select().from(issue).where(eq(issue.projectId, p.id));
    expect(row?.status).toBe("unresolved");
    expect(row?.regressedAt).not.toBeNull();
    const kinds = (
      await db.select().from(notification).where(eq(notification.projectId, p.id))
    ).map((n) => n.kind);
    expect(kinds).toContain("issue.regressed");
  });
});

run("heartbeats", () => {
  test("auto-creates, goes down when missed, comes back up", async () => {
    const { db, key, project: p } = await setup();
    const t0 = new Date("2030-01-01T00:00:00Z");
    const found = await monitorBySlug(db, key, "daily-report", t0);
    if (!("monitor" in found) || !found.monitor) throw new Error("not created");
    await db
      .update(monitor)
      .set({ intervalSeconds: 600, graceSeconds: 60 })
      .where(eq(monitor.id, found.monitor.id));
    await recordPing(db, found.monitor.id, found.project, { kind: "success" }, APP, t0);

    // 10 minutes + 1 minute grace: still fine at +10m, down at +12m.
    // Other rows in a shared database may be overdue too, so check this monitor, not the count.
    await checkOverdue(db, APP, new Date(t0.getTime() + 10 * 60_000));
    let [m] = await db.select().from(monitor).where(eq(monitor.id, found.monitor.id));
    expect(m?.status).toBe("up");
    await checkOverdue(db, APP, new Date(t0.getTime() + 12 * 60_000));
    [m] = await db.select().from(monitor).where(eq(monitor.id, found.monitor.id));
    expect(m?.status).toBe("down");
    expect(m?.downReason).toBe("missed");

    await recordPing(
      db,
      found.monitor.id,
      found.project,
      { kind: "success" },
      APP,
      new Date(t0.getTime() + 20 * 60_000),
    );
    [m] = await db.select().from(monitor).where(eq(monitor.id, found.monitor.id));
    expect(m?.status).toBe("up");
    const [incident] = await db
      .select()
      .from(monitorIncident)
      .where(eq(monitorIncident.monitorId, m!.id));
    expect(incident?.resolvedAt).not.toBeNull();
    const kinds = (
      await db.select().from(notification).where(eq(notification.projectId, p.id))
    ).map((n) => n.kind);
    expect(kinds).toEqual(expect.arrayContaining(["monitor.down", "monitor.up"]));
  });

  test("a non-zero exit code is a failure, and start without finish times out", async () => {
    const { db, key } = await setup();
    const now = new Date();
    const found = await monitorBySlug(db, key, "backup", now);
    if (!("monitor" in found) || !found.monitor) throw new Error("not created");
    await recordPing(
      db,
      found.monitor.id,
      found.project,
      { kind: "success", exitCode: 2, body: "disk full" },
      APP,
      now,
    );
    let [m] = await db.select().from(monitor).where(eq(monitor.id, found.monitor.id));
    expect(m?.status).toBe("down");
    expect(m?.downReason).toBe("failed");

    await recordPing(db, found.monitor.id, found.project, { kind: "success" }, APP, now);
    await db.update(monitor).set({ maxRuntimeSeconds: 60 }).where(eq(monitor.id, found.monitor.id));
    await recordPing(db, found.monitor.id, found.project, { kind: "start" }, APP, now);
    await checkOverdue(db, APP, new Date(now.getTime() + 2 * 60_000));
    [m] = await db.select().from(monitor).where(eq(monitor.id, found.monitor.id));
    expect(m?.downReason).toBe("timeout");
  });

  test("unknown slugs are refused when auto-create is off", async () => {
    const { db, key, project: p } = await setup();
    await db.update(project).set({ autoCreateMonitors: false }).where(eq(project.id, p.id));
    expect(await monitorBySlug(db, key, "nope")).toEqual({ error: "unknown-monitor" });
    expect(await monitorBySlug(db, "flp_missing", "nope")).toEqual({ error: "unknown-key" });
  });
});

run("delivery", () => {
  test("signs webhooks, retries 5xx and gives up on 4xx", async () => {
    const { db, project: p, ingestProject } = await setup();
    await ingestEvents(db, ingestProject, [evt(), evt("b")], APP);
    // Other tests (or demo data) may have rows due too: only count calls to this test's receiver.
    const seen: Headers[] = [];
    const fetch = async (url: string, init: RequestInit) => {
      if (url !== "https://receiver.test/hook") return new Response("", { status: 404 });
      seen.push(new Headers(init.headers));
      return new Response("nope", { status: seen.length === 1 ? 503 : 404 });
    };
    // Other tests' rows may be pending too; only look at ours.
    await deliverPending(db, { fetch, batch: 500 });
    const rows = await db.select().from(notification).where(eq(notification.projectId, p.id));
    expect(seen[0]?.get("webhook-signature")).toStartWith("v1,");
    const statuses = rows.map((r) => r.status).sort();
    expect(statuses).toContain("failed");
    expect(rows.every((r) => r.attempts === 1)).toBe(true);
    const pending = await db
      .select()
      .from(notification)
      .where(and(eq(notification.projectId, p.id), eq(notification.status, "pending")));
    for (const r of pending) expect(r.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });
});
