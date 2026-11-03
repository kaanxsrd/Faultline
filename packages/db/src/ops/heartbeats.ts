import {
  type DownReason,
  deadline,
  describeSchedule,
  type MonitorAlert,
  monitorToken,
  slugify,
  toSchedule,
} from "@faultline/core";
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "../index";
import { issue, monitor, monitorIncident, organization, ping, project } from "../schema";
import { enqueueAlert } from "./alerts";
import { monitorUrl, projectUrl } from "./links";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type MonitorRow = typeof monitor.$inferSelect;

export type PingKind = "success" | "start" | "fail";

export interface PingInput {
  kind: PingKind;
  exitCode?: number | null;
  body?: string | null;
  sourceIp?: string | null;
  userAgent?: string | null;
}

interface ProjectInfo {
  id: string;
  slug: string;
  name: string;
  orgSlug: string;
  autoCreateMonitors: boolean;
}

const projectFields = {
  id: project.id,
  slug: project.slug,
  name: project.name,
  orgSlug: organization.slug,
  autoCreateMonitors: project.autoCreateMonitors,
};

/** Resolves `/hb/<monitor token>`. */
export async function monitorByToken(db: Db, token: string) {
  const [row] = await db
    .select({ monitor, project: projectFields })
    .from(monitor)
    .innerJoin(project, eq(project.id, monitor.projectId))
    .innerJoin(organization, eq(organization.id, project.organizationId))
    .where(eq(monitor.token, token));
  return row ?? null;
}

/**
 * Resolves `/hb/<project key>/<slug>`, creating the monitor on first ping
 * when the project allows it (hourly, five minutes of grace: adjust it later).
 */
export async function monitorBySlug(db: Db, ingestKey: string, slug: string, now = new Date()) {
  const [proj] = await db
    .select(projectFields)
    .from(project)
    .innerJoin(organization, eq(organization.id, project.organizationId))
    .where(eq(project.ingestKey, ingestKey));
  if (!proj) return { error: "unknown-key" as const };
  const clean = slug.toLowerCase();
  const [found] = await db
    .select()
    .from(monitor)
    .where(and(eq(monitor.projectId, proj.id), eq(monitor.slug, clean)));
  if (found) return { monitor: found, project: proj };
  if (!proj.autoCreateMonitors || slugify(clean) !== clean)
    return { error: "unknown-monitor" as const };
  const schedule = { kind: "interval" as const, intervalSeconds: 3600 };
  const [created] = await db
    .insert(monitor)
    .values({
      projectId: proj.id,
      slug: clean,
      name: clean.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()),
      token: monitorToken(),
      scheduleKind: "interval",
      intervalSeconds: 3600,
      graceSeconds: 300,
      dueAt: deadline(schedule, now, 300),
    })
    .onConflictDoNothing()
    .returning();
  if (created) return { monitor: created, project: proj };
  const [raced] = await db
    .select()
    .from(monitor)
    .where(and(eq(monitor.projectId, proj.id), eq(monitor.slug, clean)));
  return raced ? { monitor: raced, project: proj } : { error: "unknown-monitor" as const };
}

function monitorAlert(m: MonitorRow, p: ProjectInfo, appUrl: string): MonitorAlert {
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    url: monitorUrl(appUrl, { orgSlug: p.orgSlug, projectSlug: p.slug }, m.slug),
    schedule: describeSchedule(toSchedule(m)),
    lastPingAt: m.lastPingAt?.toISOString() ?? null,
  };
}

const projectRef = (p: ProjectInfo, appUrl: string) => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  url: projectUrl(appUrl, { orgSlug: p.orgSlug, projectSlug: p.slug }),
});

async function goDown(
  tx: Tx,
  m: MonitorRow,
  p: ProjectInfo,
  reason: DownReason,
  appUrl: string,
  now: Date,
  output?: string | null,
) {
  await tx
    .update(monitor)
    .set({
      status: "down",
      downReason: reason,
      runDeadlineAt: null,
      ...(reason === "failed" ? {} : { dueAt: null }),
    })
    .where(eq(monitor.id, m.id));
  await tx.insert(monitorIncident).values({ monitorId: m.id, reason, startedAt: now });
  await enqueueAlert(tx, p.id, {
    kind: "monitor.down",
    project: projectRef(p, appUrl),
    monitor: { ...monitorAlert(m, p, appUrl), reason, output: output ?? null },
  });
}

async function goUp(tx: Tx, m: MonitorRow, p: ProjectInfo, appUrl: string, now: Date) {
  const [incident] = await tx
    .update(monitorIncident)
    .set({ resolvedAt: now })
    .where(and(eq(monitorIncident.monitorId, m.id), isNull(monitorIncident.resolvedAt)))
    .returning({ startedAt: monitorIncident.startedAt });
  await enqueueAlert(tx, p.id, {
    kind: "monitor.up",
    project: projectRef(p, appUrl),
    monitor: {
      ...monitorAlert(m, p, appUrl),
      lastPingAt: now.toISOString(),
      ...(incident
        ? { downtimeSeconds: Math.round((now.getTime() - incident.startedAt.getTime()) / 1000) }
        : {}),
    },
  });
}

/** Records a ping and moves the monitor between new, up and down. */
export async function recordPing(
  db: Db,
  monitorId: string,
  proj: ProjectInfo,
  input: PingInput,
  appUrl: string,
  now = new Date(),
) {
  const kind: PingKind =
    input.kind === "success" &&
    input.exitCode !== undefined &&
    input.exitCode !== null &&
    input.exitCode !== 0
      ? "fail"
      : input.kind;
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(monitor).where(eq(monitor.id, monitorId)).for("update");
    if (!m) return null;
    const startedAt = m.lastStartAt;
    const durationMs =
      kind !== "start" && startedAt && now.getTime() - startedAt.getTime() < 86_400_000
        ? now.getTime() - startedAt.getTime()
        : null;

    await tx.insert(ping).values({
      monitorId: m.id,
      kind,
      receivedAt: now,
      durationMs,
      exitCode: input.exitCode ?? null,
      body: input.body ? input.body.slice(-10_000) : null,
      sourceIp: input.sourceIp ?? null,
      userAgent: input.userAgent?.slice(0, 300) ?? null,
    });

    if (m.status === "paused") return { status: m.status };

    if (kind === "start") {
      await tx
        .update(monitor)
        .set({
          lastStartAt: now,
          runDeadlineAt: m.maxRuntimeSeconds
            ? new Date(now.getTime() + m.maxRuntimeSeconds * 1000)
            : null,
        })
        .where(eq(monitor.id, m.id));
      return { status: m.status };
    }

    const schedule = toSchedule(m);
    const due = deadline(schedule, now, m.graceSeconds);
    await tx
      .update(monitor)
      .set({
        lastPingAt: now,
        lastStartAt: null,
        runDeadlineAt: null,
        dueAt: due,
        ...(durationMs !== null ? { lastDurationMs: durationMs } : {}),
        ...(kind === "success" ? { status: "up" as const, downReason: null } : {}),
      })
      .where(eq(monitor.id, m.id));

    if (kind === "fail") {
      if (m.status !== "down") await goDown(tx, m, proj, "failed", appUrl, now, input.body);
      return { status: "down" as const };
    }
    if (m.status === "down") await goUp(tx, m, proj, appUrl, now);
    return { status: "up" as const };
  });
}

/**
 * Marks monitors whose deadline passed as down. Safe to run from several
 * workers at once: rows are claimed with SKIP LOCKED.
 */
export async function checkOverdue(db: Db, appUrl: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ monitor, project: projectFields })
      .from(monitor)
      .innerJoin(project, eq(project.id, monitor.projectId))
      .innerJoin(organization, eq(organization.id, project.organizationId))
      .where(
        and(
          inArray(monitor.status, ["new", "up"]),
          or(lt(monitor.dueAt, now), lt(monitor.runDeadlineAt, now)),
        ),
      )
      .limit(100)
      .for("update", { of: monitor, skipLocked: true });
    for (const { monitor: m, project: p } of rows) {
      const timedOut = m.runDeadlineAt !== null && m.runDeadlineAt < now;
      await goDown(tx, m, p, timedOut ? "timeout" : "missed", appUrl, now);
    }
    return rows.length;
  });
}

/** Clears expired mutes so muted issues alert again when they regress. */
export async function unmuteExpired(db: Db, now = new Date()) {
  const rows = await db
    .update(issue)
    .set({ status: "unresolved", mutedUntil: null })
    .where(and(eq(issue.status, "muted"), lt(issue.mutedUntil, now)))
    .returning({ id: issue.id });
  return rows.length;
}

/** Uptime over a window, from the incident table. 1 = no downtime. */
export async function uptimeSince(db: Db, monitorIds: string[], since: Date, now = new Date()) {
  const nowIso = now.toISOString();
  const sinceIso = since.toISOString();
  if (!monitorIds.length) return new Map<string, number>();
  const rows = await db
    .select({
      monitorId: monitorIncident.monitorId,
      downMs: sql<number>`coalesce(sum(extract(epoch from (least(coalesce(${monitorIncident.resolvedAt}, ${nowIso}::timestamptz), ${nowIso}::timestamptz) - greatest(${monitorIncident.startedAt}, ${sinceIso}::timestamptz))) * 1000), 0)::float8`,
    })
    .from(monitorIncident)
    .where(
      and(
        inArray(monitorIncident.monitorId, monitorIds),
        or(
          isNull(monitorIncident.resolvedAt),
          sql`${monitorIncident.resolvedAt} > ${sinceIso}::timestamptz`,
        ),
      ),
    )
    .groupBy(monitorIncident.monitorId);
  const span = now.getTime() - since.getTime();
  const out = new Map<string, number>(monitorIds.map((id) => [id, 1]));
  for (const r of rows) out.set(r.monitorId, Math.max(0, 1 - Number(r.downMs) / span));
  return out;
}
