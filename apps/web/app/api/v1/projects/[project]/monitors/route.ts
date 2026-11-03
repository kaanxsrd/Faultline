import { monitor } from "@faultline/db";
import { asc, eq } from "drizzle-orm";
import { apiProject, authenticate, errorResponse, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { monitorJson } from "@/lib/serialize";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ project: string }> }) {
  try {
    const auth = await authenticate(req);
    const proj = await apiProject(auth, (await ctx.params).project);
    const rows = await getDb()
      .select()
      .from(monitor)
      .where(eq(monitor.projectId, proj.id))
      .orderBy(asc(monitor.name));
    return json({ monitors: rows.map((m) => monitorJson(m, proj, auth.orgSlug, appUrl())) });
  } catch (err) {
    return errorResponse(err);
  }
}
