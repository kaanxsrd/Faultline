import "server-only";
import { describeSchedule, toSchedule } from "@faultline/core";
import { monitor, monitorIncident, project, statusNotice } from "@faultline/db";
import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { getDb } from "./db";

const DAY = 86_400_000;
export const STATUS_DAYS = 90;

export type DayState = "up" | "partial" | "down" | "nodata";
export type Overall = "operational" | "degraded" | "outage" | "maintenance";

export interface StatusDay {
  date: string;
  state: DayState;
  downMinutes: number;
}

function startOfUtcDay(t: number) {
  return Math.floor(t / DAY) * DAY;
}

/** Everything the public status page shows. Null when the page is off or does not exist. */
export async function statusPageData(slug: string, now = new Date()) {
  const db = getDb();
  const [proj] = await db
    .select()
    .from(project)
    .where(and(eq(project.statusSlug, slug), eq(project.statusEnabled, true)));
  if (!proj) return null;

  const monitors = await db
    .select()
    .from(monitor)
    .where(and(eq(monitor.projectId, proj.id), eq(monitor.isPublic, true)))
    .orderBy(asc(monitor.name));

  const since = new Date(startOfUtcDay(now.getTime()) - (STATUS_DAYS - 1) * DAY);
  const incidents = monitors.length
    ? await db
        .select()
        .from(monitorIncident)
        .where(
          and(
            inArray(
              monitorIncident.monitorId,
              monitors.map((m) => m.id),
            ),
            or(isNull(monitorIncident.resolvedAt), gt(monitorIncident.resolvedAt, since)),
          ),
        )
    : [];

  const notices = await db
    .select()
    .from(statusNotice)
    .where(
      and(
        eq(statusNotice.projectId, proj.id),
        or(
          isNull(statusNotice.resolvedAt),
          gt(statusNotice.createdAt, new Date(now.getTime() - 14 * DAY)),
        ),
      ),
    )
    .orderBy(desc(statusNotice.createdAt))
    .limit(10);

  const components = monitors.map((m) => {
    const mine = incidents.filter((i) => i.monitorId === m.id);
    const created = startOfUtcDay(m.createdAt.getTime());
    let downTotal = 0;
    const days: StatusDay[] = [];
    for (let d = 0; d < STATUS_DAYS; d++) {
      const start = since.getTime() + d * DAY;
      const end = Math.min(start + DAY, now.getTime());
      let down = 0;
      for (const i of mine) {
        const s = Math.max(i.startedAt.getTime(), start);
        const e = Math.min(i.resolvedAt?.getTime() ?? now.getTime(), end);
        if (e > s) down += e - s;
      }
      downTotal += down;
      const minutes = Math.round(down / 60_000);
      const state: DayState =
        start < created ? "nodata" : minutes === 0 ? "up" : minutes >= 60 ? "down" : "partial";
      days.push({ date: new Date(start).toISOString().slice(0, 10), state, downMinutes: minutes });
    }
    const tracked = now.getTime() - Math.max(since.getTime(), m.createdAt.getTime());
    return {
      slug: m.slug,
      name: m.name,
      status:
        m.status === "down"
          ? ("down" as const)
          : m.status === "paused"
            ? ("paused" as const)
            : ("up" as const),
      schedule: describeSchedule(toSchedule(m)),
      lastPingAt: m.lastPingAt?.toISOString() ?? null,
      uptime: tracked > 0 ? Math.max(0, 1 - downTotal / tracked) : 1,
      days,
    };
  });

  const active = notices.filter((n) => !n.resolvedAt);
  let overall: Overall = "operational";
  if (active.some((n) => n.severity === "maintenance")) overall = "maintenance";
  if (
    components.some((c) => c.status === "down") ||
    active.some((n) => n.severity === "degraded")
  ) {
    overall = "degraded";
  }
  if (
    active.some((n) => n.severity === "outage") ||
    (components.length > 0 && components.every((c) => c.status === "down"))
  ) {
    overall = "outage";
  }

  return {
    project: proj,
    title: proj.statusTitle || proj.name,
    description: proj.statusDescription,
    overall,
    components,
    notices: notices.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      severity: n.severity,
      createdAt: n.createdAt.toISOString(),
      resolvedAt: n.resolvedAt?.toISOString() ?? null,
    })),
    updatedAt: now.toISOString(),
  };
}
