import { monitor } from "@faultline/db";
import { and, eq } from "drizzle-orm";
import { ApiError, apiProject, authenticate, errorResponse, json, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { MonitorInputError, monitorInput, upsertMonitor } from "@/lib/monitors";
import { monitorJson } from "@/lib/serialize";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ project: string; slug: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const auth = await authenticate(req);
    const params = await ctx.params;
    const proj = await apiProject(auth, params.project);
    const [row] = await getDb()
      .select()
      .from(monitor)
      .where(and(eq(monitor.projectId, proj.id), eq(monitor.slug, params.slug)));
    if (!row) throw new ApiError(404, "not_found", `No monitor "${params.slug}".`);
    return json({ monitor: monitorJson(row, proj, auth.orgSlug, appUrl()) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Creates or updates a monitor: declare your jobs in code and PUT them on deploy. */
export async function PUT(req: Request, ctx: Ctx) {
  try {
    const auth = await authenticate(req, true);
    const params = await ctx.params;
    const proj = await apiProject(auth, params.project);
    const parsed = monitorInput.safeParse(await readJson(req));
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new ApiError(
        400,
        "invalid_body",
        `${first?.path.join(".") || "body"}: ${first?.message ?? "invalid"}`,
      );
    }
    try {
      const { monitor: m, created } = await upsertMonitor(proj.id, params.slug, parsed.data);
      if (!m) throw new Error("upsert returned nothing");
      return json({ monitor: monitorJson(m, proj, auth.orgSlug, appUrl()) }, created ? 201 : 200);
    } catch (err) {
      if (err instanceof MonitorInputError)
        throw new ApiError(400, "invalid_schedule", err.message);
      throw err;
    }
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const auth = await authenticate(req, true);
    const params = await ctx.params;
    const proj = await apiProject(auth, params.project);
    const rows = await getDb()
      .delete(monitor)
      .where(and(eq(monitor.projectId, proj.id), eq(monitor.slug, params.slug)))
      .returning({ id: monitor.id });
    if (!rows.length) throw new ApiError(404, "not_found", `No monitor "${params.slug}".`);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
