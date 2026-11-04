import "server-only";
import { issue } from "@faultline/db";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db";

export const issueStatusInput = z.object({
  status: z.enum(["unresolved", "resolved", "muted"]),
  /** Muted issues come back by themselves after this; omit to mute until unmuted. */
  mutedForSeconds: z
    .number()
    .int()
    .min(60)
    .max(60 * 60 * 24 * 365)
    .optional(),
});

/** Several issues of one project at once, from the issue list. */
export const bulkIssueStatusInput = issueStatusInput.extend({
  ids: z.array(z.uuid()).min(1).max(100),
});

/** The columns a status change writes: resolved and muted times follow the status. */
function statusPatch(input: z.infer<typeof issueStatusInput>, now = new Date()) {
  return {
    status: input.status,
    resolvedAt: input.status === "resolved" ? now : null,
    mutedUntil:
      input.status === "muted" && input.mutedForSeconds
        ? new Date(now.getTime() + input.mutedForSeconds * 1000)
        : null,
  };
}

export async function setIssueStatus(
  projectId: string,
  issueId: string,
  input: z.infer<typeof issueStatusInput>,
) {
  const [row] = await getDb()
    .update(issue)
    .set(statusPatch(input))
    .where(and(eq(issue.id, issueId), eq(issue.projectId, projectId)))
    .returning();
  return row ?? null;
}

/** Returns how many issues changed; ids from other projects are ignored. */
export async function setIssuesStatus(
  projectId: string,
  input: z.infer<typeof bulkIssueStatusInput>,
): Promise<number> {
  const rows = await getDb()
    .update(issue)
    .set(statusPatch(input))
    .where(and(inArray(issue.id, input.ids), eq(issue.projectId, projectId)))
    .returning({ id: issue.id });
  return rows.length;
}

/** "VANTE-12" → 12, if the prefix matches. */
export function parseShortId(prefix: string, shortId: string): number | null {
  const m = shortId.toUpperCase().match(/^([A-Z0-9]+)-(\d+)$/);
  if (!m || m[1] !== prefix.toUpperCase()) return null;
  return Number(m[2]);
}
