import "server-only";
import { issue } from "@faultline/db";
import { and, eq } from "drizzle-orm";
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

export async function setIssueStatus(
  projectId: string,
  issueId: string,
  input: z.infer<typeof issueStatusInput>,
) {
  const now = new Date();
  const [row] = await getDb()
    .update(issue)
    .set({
      status: input.status,
      resolvedAt: input.status === "resolved" ? now : null,
      mutedUntil:
        input.status === "muted" && input.mutedForSeconds
          ? new Date(now.getTime() + input.mutedForSeconds * 1000)
          : null,
    })
    .where(and(eq(issue.id, issueId), eq(issue.projectId, projectId)))
    .returning();
  return row ?? null;
}

/** "VANTE-12" → 12, if the prefix matches. */
export function parseShortId(prefix: string, shortId: string): number | null {
  const m = shortId.toUpperCase().match(/^([A-Z0-9]+)-(\d+)$/);
  if (!m || m[1] !== prefix.toUpperCase()) return null;
  return Number(m[2]);
}
