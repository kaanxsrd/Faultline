import "server-only";
import {
  deadline,
  MAX_GRACE,
  monitorToken,
  SLUG_RE,
  toSchedule,
  validateSchedule,
} from "@faultline/core";
import { monitor } from "@faultline/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db";

export const monitorInput = z.object({
  name: z.string().trim().min(1).max(80),
  scheduleKind: z.enum(["interval", "cron"]),
  intervalSeconds: z.coerce.number().int().optional(),
  cron: z.string().trim().max(100).optional(),
  timezone: z.string().trim().max(60).default("UTC"),
  graceSeconds: z.coerce.number().int().min(0).max(MAX_GRACE).default(300),
  maxRuntimeSeconds: z.coerce.number().int().min(10).max(MAX_GRACE).nullable().optional(),
  isPublic: z.boolean().default(false),
  paused: z.boolean().optional(),
});

export type MonitorInput = z.infer<typeof monitorInput>;

export class MonitorInputError extends Error {}

/** Creates or updates a monitor by slug. Changing the schedule recomputes the deadline. */
export async function upsertMonitor(projectId: string, slug: string, input: MonitorInput) {
  if (!SLUG_RE.test(slug)) {
    throw new MonitorInputError("Slugs use lowercase letters, numbers and dashes (max 40).");
  }
  const schedule = toSchedule(input);
  const problem = validateSchedule(schedule);
  if (problem) throw new MonitorInputError(problem);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(monitor)
    .where(and(eq(monitor.projectId, projectId), eq(monitor.slug, slug)));
  const fields = {
    name: input.name,
    scheduleKind: input.scheduleKind,
    intervalSeconds: input.scheduleKind === "interval" ? (input.intervalSeconds ?? null) : null,
    cron: input.scheduleKind === "cron" ? (input.cron ?? null) : null,
    timezone: input.timezone,
    graceSeconds: input.graceSeconds,
    maxRuntimeSeconds: input.maxRuntimeSeconds ?? null,
    isPublic: input.isPublic,
  };
  const now = new Date();
  if (!existing) {
    const [created] = await db
      .insert(monitor)
      .values({
        projectId,
        slug,
        token: monitorToken(),
        ...fields,
        status: input.paused ? "paused" : "new",
        dueAt: deadline(schedule, now, input.graceSeconds),
      })
      .returning();
    return { monitor: created, created: true };
  }
  const from = existing.lastPingAt ?? existing.createdAt;
  let status = existing.status;
  if (input.paused === true) status = "paused";
  if (input.paused === false && existing.status === "paused")
    status = existing.lastPingAt ? "up" : "new";
  const [updated] = await db
    .update(monitor)
    .set({
      ...fields,
      status,
      // Unpausing starts the clock again from now, not from the last ping.
      dueAt: deadline(
        schedule,
        existing.status === "paused" && status !== "paused" ? now : from,
        input.graceSeconds,
      ),
    })
    .where(eq(monitor.id, existing.id))
    .returning();
  return { monitor: updated, created: false };
}
