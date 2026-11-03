import { event, issue } from "@faultline/db";
import { and, desc, eq } from "drizzle-orm";
import { ApiError, apiProject, authenticate, errorResponse, json, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { issueStatusInput, parseShortId, setIssueStatus } from "@/lib/issues";
import { issueJson } from "@/lib/serialize";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ project: string; shortId: string }> };

async function load(req: Request, ctx: Ctx, write: boolean) {
  const auth = await authenticate(req, write);
  const params = await ctx.params;
  const proj = await apiProject(auth, params.project);
  const n = parseShortId(proj.shortPrefix, params.shortId);
  const [row] =
    n === null
      ? []
      : await getDb()
          .select()
          .from(issue)
          .where(and(eq(issue.projectId, proj.id), eq(issue.shortNumber, n)));
  if (!row) throw new ApiError(404, "not_found", `No issue ${params.shortId} in ${proj.slug}.`);
  return { auth, proj, row };
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { auth, proj, row } = await load(req, ctx, false);
    const [latest] = await getDb()
      .select({ payload: event.payload })
      .from(event)
      .where(eq(event.issueId, row.id))
      .orderBy(desc(event.receivedAt))
      .limit(1);
    return json({
      issue: issueJson(row, proj, auth.orgSlug, appUrl()),
      latestEvent: latest?.payload ?? null,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** `{ "status": "resolved" | "unresolved" | "muted", "mutedForSeconds"?: number }` */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { auth, proj, row } = await load(req, ctx, true);
    const parsed = issueStatusInput.safeParse(await readJson(req));
    if (!parsed.success)
      throw new ApiError(400, "invalid_body", parsed.error.issues[0]?.message ?? "invalid body");
    const updated = await setIssueStatus(proj.id, row.id, parsed.data);
    if (!updated) throw new ApiError(404, "not_found", "The issue no longer exists.");
    return json({ issue: issueJson(updated, proj, auth.orgSlug, appUrl()) });
  } catch (err) {
    return errorResponse(err);
  }
}
