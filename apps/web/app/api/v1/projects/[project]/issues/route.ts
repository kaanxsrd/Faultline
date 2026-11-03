import { issue } from "@faultline/db";
import { and, desc, eq, ilike, type SQL } from "drizzle-orm";
import { ApiError, apiProject, authenticate, errorResponse, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { issueJson } from "@/lib/serialize";

export const dynamic = "force-dynamic";

const STATUSES = ["unresolved", "resolved", "muted", "all"] as const;

export async function GET(req: Request, ctx: { params: Promise<{ project: string }> }) {
  try {
    const auth = await authenticate(req);
    const proj = await apiProject(auth, (await ctx.params).project);
    const q = new URL(req.url).searchParams;
    const status = (q.get("status") ?? "unresolved") as (typeof STATUSES)[number];
    if (!STATUSES.includes(status))
      throw new ApiError(400, "invalid_status", `status is one of ${STATUSES.join(", ")}`);
    const limit = Math.min(100, Math.max(1, Number(q.get("limit") ?? 25) || 25));
    const where: SQL[] = [eq(issue.projectId, proj.id)];
    if (status !== "all") where.push(eq(issue.status, status));
    const query = q.get("query")?.trim();
    if (query) where.push(ilike(issue.title, `%${query.replace(/[%_]/g, "\\$&")}%`));
    const rows = await getDb()
      .select()
      .from(issue)
      .where(and(...where))
      .orderBy(desc(issue.lastSeen))
      .limit(limit);
    return json({ issues: rows.map((i) => issueJson(i, proj, auth.orgSlug, appUrl())) });
  } catch (err) {
    return errorResponse(err);
  }
}
