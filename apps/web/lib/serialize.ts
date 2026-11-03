import { describeSchedule, toSchedule } from "@faultline/core";
import type { issue, monitor, project } from "@faultline/db";
import { issueUrl, monitorUrl, shortId } from "@faultline/db/ops";

type Project = typeof project.$inferSelect;
type Issue = typeof issue.$inferSelect;
type Monitor = typeof monitor.$inferSelect;

export function issueJson(i: Issue, p: Project, orgSlug: string, appUrl: string) {
  const sid = shortId(p.shortPrefix, i.shortNumber);
  return {
    id: i.id,
    shortId: sid,
    title: i.title,
    culprit: i.culprit,
    level: i.level,
    status: i.status,
    count: i.count,
    firstSeen: i.firstSeen.toISOString(),
    lastSeen: i.lastSeen.toISOString(),
    resolvedAt: i.resolvedAt?.toISOString() ?? null,
    mutedUntil: i.mutedUntil?.toISOString() ?? null,
    regressedAt: i.regressedAt?.toISOString() ?? null,
    firstRelease: i.firstRelease,
    lastRelease: i.lastRelease,
    tags: i.lastTags,
    url: issueUrl(appUrl, { orgSlug, projectSlug: p.slug }, sid),
  };
}

export function monitorJson(m: Monitor, p: Project, orgSlug: string, appUrl: string) {
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    status: m.status,
    downReason: m.downReason,
    schedule: describeSchedule(toSchedule(m)),
    scheduleKind: m.scheduleKind,
    intervalSeconds: m.intervalSeconds,
    cron: m.cron,
    timezone: m.timezone,
    graceSeconds: m.graceSeconds,
    maxRuntimeSeconds: m.maxRuntimeSeconds,
    isPublic: m.isPublic,
    lastPingAt: m.lastPingAt?.toISOString() ?? null,
    lastDurationMs: m.lastDurationMs,
    dueAt: m.dueAt?.toISOString() ?? null,
    pingUrl: `${appUrl}/hb/${m.token}`,
    url: monitorUrl(appUrl, { orgSlug, projectSlug: p.slug }, m.slug),
  };
}
