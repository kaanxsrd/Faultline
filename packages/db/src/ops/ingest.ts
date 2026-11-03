import { culprit, eventSchema, fingerprint, type IngestEvent, issueTitle } from "@faultline/core";
import type { EventPayload } from "@vantedev/faultline-sdk";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../index";
import { event, issue, issueHourly, organization, project } from "../schema";
import { enqueueAlert } from "./alerts";
import { issueUrl, projectUrl, shortId } from "./links";

export interface IngestProject {
  id: string;
  slug: string;
  name: string;
  shortPrefix: string;
  orgSlug: string;
}

export async function projectByIngestKey(db: Db, key: string): Promise<IngestProject | null> {
  const [row] = await db
    .select({
      id: project.id,
      slug: project.slug,
      name: project.name,
      shortPrefix: project.shortPrefix,
      orgSlug: organization.slug,
    })
    .from(project)
    .innerJoin(organization, eq(organization.id, project.organizationId))
    .where(eq(project.ingestKey, key));
  return row ?? null;
}

export interface IngestResult {
  accepted: number;
  duplicates: number;
  rejected: { index: number; error: string }[];
  /** Issue short ids, in event order, for accepted events. */
  issues: string[];
}

const LEVEL_RANK = { info: 0, warning: 1, error: 2, fatal: 3 } as const;

/** Event time, clamped: a client clock far in the future must not pin an issue to the top. */
function occurred(e: IngestEvent, now: Date): Date {
  const t = Date.parse(e.timestamp);
  if (!Number.isFinite(t) || t > now.getTime() + 60_000) return now;
  return new Date(Math.max(t, now.getTime() - 30 * 86_400_000));
}

function hourOf(d: Date): Date {
  const h = new Date(d);
  h.setUTCMinutes(0, 0, 0);
  return h;
}

function eventTags(e: IngestEvent): Record<string, string> {
  const tags: Record<string, string> = { ...e.tags };
  if (e.environment) tags.environment = e.environment;
  if (e.release) tags.release = e.release;
  if (e.server) tags.server = e.server;
  if (e.level) tags.level = e.level;
  return tags;
}

/**
 * Validates, groups and stores events. Each event is its own transaction so
 * one bad event never loses the rest of a batch.
 */
export async function ingestEvents(
  db: Db,
  proj: IngestProject,
  raw: unknown[],
  appUrl: string,
  now = new Date(),
): Promise<IngestResult> {
  const result: IngestResult = { accepted: 0, duplicates: 0, rejected: [], issues: [] };
  for (const [index, item] of raw.entries()) {
    const parsed = eventSchema.safeParse(item);
    if (!parsed.success) {
      result.rejected.push({ index, error: parsed.error.issues[0]?.message ?? "invalid event" });
      continue;
    }
    const outcome = await ingestOne(db, proj, parsed.data, appUrl, now);
    if (outcome === "duplicate") result.duplicates++;
    else {
      result.accepted++;
      result.issues.push(outcome);
    }
  }
  return result;
}

async function ingestOne(
  db: Db,
  proj: IngestProject,
  e: IngestEvent,
  appUrl: string,
  now: Date,
): Promise<string | "duplicate"> {
  const payload = e as unknown as EventPayload;
  const fp = await fingerprint(payload);
  const at = occurred(e, now);
  const tags = eventTags(e);
  const path = { orgSlug: proj.orgSlug, projectSlug: proj.slug };

  return db.transaction(async (tx) => {
    const [dupe] = await tx
      .select({ id: event.id })
      .from(event)
      .where(and(eq(event.projectId, proj.id), eq(event.eventId, e.id)));
    if (dupe) return "duplicate";

    const [existing] = await tx
      .select()
      .from(issue)
      .where(and(eq(issue.projectId, proj.id), eq(issue.fingerprint, fp)))
      .for("update");

    let issueRow = existing;
    let alertKind: "issue.new" | "issue.regressed" | null = null;

    if (!issueRow) {
      const [counter] = await tx
        .update(project)
        .set({ issueCounter: sql`${project.issueCounter} + 1` })
        .where(eq(project.id, proj.id))
        .returning({ n: project.issueCounter });
      const [created] = await tx
        .insert(issue)
        .values({
          projectId: proj.id,
          shortNumber: counter?.n ?? 1,
          fingerprint: fp,
          title: issueTitle(payload),
          culprit: culprit(payload),
          level: e.level,
          firstSeen: at,
          lastSeen: at,
          count: 1,
          firstRelease: e.release ?? null,
          lastRelease: e.release ?? null,
          lastTags: tags,
        })
        .returning();
      issueRow = created;
      alertKind = "issue.new";
    } else {
      const regressed = issueRow.status === "resolved";
      const unmuted =
        issueRow.status === "muted" && issueRow.mutedUntil !== null && issueRow.mutedUntil <= now;
      const level = LEVEL_RANK[e.level] > LEVEL_RANK[issueRow.level] ? e.level : issueRow.level;
      const [updated] = await tx
        .update(issue)
        .set({
          count: sql`${issue.count} + 1`,
          lastSeen: new Date(Math.max(at.getTime(), issueRow.lastSeen.getTime())),
          lastRelease: e.release ?? issueRow.lastRelease,
          lastTags: tags,
          level,
          title: issueTitle(payload),
          ...(regressed || unmuted
            ? { status: "unresolved" as const, resolvedAt: null, mutedUntil: null }
            : {}),
          ...(regressed ? { regressedAt: now } : {}),
        })
        .where(eq(issue.id, issueRow.id))
        .returning();
      issueRow = updated;
      if (regressed) alertKind = "issue.regressed";
    }
    if (!issueRow) throw new Error("issue upsert returned nothing");

    await tx.insert(event).values({
      projectId: proj.id,
      issueId: issueRow.id,
      eventId: e.id,
      occurredAt: at,
      level: e.level,
      release: e.release ?? null,
      environment: e.environment ?? null,
      userId: e.user?.id ?? null,
      payload: e as unknown as Record<string, unknown>,
    });

    await tx
      .insert(issueHourly)
      .values({ issueId: issueRow.id, projectId: proj.id, hour: hourOf(at), count: 1 })
      .onConflictDoUpdate({
        target: [issueHourly.issueId, issueHourly.hour],
        set: { count: sql`${issueHourly.count} + 1` },
      });

    const sid = shortId(proj.shortPrefix, issueRow.shortNumber);
    if (alertKind) {
      await enqueueAlert(tx, proj.id, {
        kind: alertKind,
        project: {
          id: proj.id,
          slug: proj.slug,
          name: proj.name,
          url: projectUrl(appUrl, path),
        },
        issue: {
          id: issueRow.id,
          shortId: sid,
          title: issueRow.title,
          culprit: issueRow.culprit,
          level: issueRow.level,
          count: issueRow.count,
          firstSeen: issueRow.firstSeen.toISOString(),
          lastSeen: issueRow.lastSeen.toISOString(),
          url: issueUrl(appUrl, path, sid),
          tags,
          release: e.release ?? null,
        },
      });
    }
    return sid;
  });
}
