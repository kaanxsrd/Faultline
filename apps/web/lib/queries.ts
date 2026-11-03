import "server-only";
import { event, issue, issueHourly } from "@faultline/db";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "./db";

const HOUR = 3_600_000;

function floorHour(t: number) {
  return Math.floor(t / HOUR) * HOUR;
}

/** Hourly counts per issue for the last `hours`, oldest first. */
export async function issueSparklines(issueIds: string[], hours = 24, now = Date.now()) {
  const out = new Map<string, number[]>();
  if (!issueIds.length) return out;
  const start = floorHour(now) - (hours - 1) * HOUR;
  const rows = await getDb()
    .select({ issueId: issueHourly.issueId, hour: issueHourly.hour, count: issueHourly.count })
    .from(issueHourly)
    .where(and(inArray(issueHourly.issueId, issueIds), gte(issueHourly.hour, new Date(start))));
  for (const id of issueIds) out.set(id, new Array(hours).fill(0));
  for (const r of rows) {
    const idx = Math.round((r.hour.getTime() - start) / HOUR);
    const arr = out.get(r.issueId);
    if (arr && idx >= 0 && idx < hours) arr[idx] = (arr[idx] ?? 0) + r.count;
  }
  return out;
}

/** Hourly event counts across projects, oldest first. */
export async function projectVolume(projectIds: string[], hours = 24, now = Date.now()) {
  const values = new Array(hours).fill(0) as number[];
  if (!projectIds.length) return values;
  const start = floorHour(now) - (hours - 1) * HOUR;
  const rows = await getDb()
    .select({ hour: issueHourly.hour, n: sql<number>`sum(${issueHourly.count})::int` })
    .from(issueHourly)
    .where(and(inArray(issueHourly.projectId, projectIds), gte(issueHourly.hour, new Date(start))))
    .groupBy(issueHourly.hour);
  for (const r of rows) {
    const idx = Math.round((r.hour.getTime() - start) / HOUR);
    if (idx >= 0 && idx < hours) values[idx] = Number(r.n);
  }
  return values;
}

/** Hourly counts for one issue, bucketed by `bucketHours`, oldest first. */
export async function issueHistory(issueId: string, days = 14, bucketHours = 6, now = Date.now()) {
  const buckets = Math.ceil((days * 24) / bucketHours);
  const size = bucketHours * HOUR;
  const start = floorHour(now) - (buckets * bucketHours - 1) * HOUR;
  const rows = await getDb()
    .select()
    .from(issueHourly)
    .where(and(eq(issueHourly.issueId, issueId), gte(issueHourly.hour, new Date(start))));
  const values = new Array(buckets).fill(0) as number[];
  for (const r of rows) {
    const idx = Math.floor((r.hour.getTime() - start) / size);
    if (idx >= 0 && idx < buckets) values[idx] = (values[idx] ?? 0) + r.count;
  }
  return { values, start: new Date(start) };
}

/** Top tag values across an issue's most recent events. */
export async function tagFacets(issueId: string, sample = 500) {
  const rows = await getDb()
    .select({ payload: event.payload })
    .from(event)
    .where(eq(event.issueId, issueId))
    .orderBy(desc(event.receivedAt))
    .limit(sample);
  const facets = new Map<string, Map<string, number>>();
  const users = new Set<string>();
  for (const { payload } of rows) {
    const p = payload as {
      tags?: Record<string, string>;
      environment?: string;
      release?: string;
      server?: string;
      user?: { id?: string };
    };
    const tags: Record<string, string> = { ...p.tags };
    if (p.environment) tags.environment = p.environment;
    if (p.release) tags.release = p.release;
    if (p.server) tags.server = p.server;
    if (p.user?.id) users.add(p.user.id);
    for (const [k, v] of Object.entries(tags)) {
      const m = facets.get(k) ?? new Map<string, number>();
      m.set(v, (m.get(v) ?? 0) + 1);
      facets.set(k, m);
    }
  }
  const order = ["bot", "command", "guild", "environment", "release", "server"];
  const result = [...facets.entries()]
    .map(([key, values]) => ({
      key,
      total: [...values.values()].reduce((a, b) => a + b, 0),
      values: [...values.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4),
    }))
    .sort((a, b) => {
      const ia = order.indexOf(a.key);
      const ib = order.indexOf(b.key);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.key.localeCompare(b.key);
    });
  return { facets: result, users: users.size, sampled: rows.length };
}

export async function issueCounts(projectId: string) {
  const rows = await getDb()
    .select({ status: issue.status, n: sql<number>`count(*)::int` })
    .from(issue)
    .where(eq(issue.projectId, projectId))
    .groupBy(issue.status);
  const out = { unresolved: 0, resolved: 0, muted: 0, all: 0 };
  for (const r of rows) {
    out[r.status] = Number(r.n);
    out.all += Number(r.n);
  }
  return out;
}
