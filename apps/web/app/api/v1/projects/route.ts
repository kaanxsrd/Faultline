import { project } from "@faultline/db";
import { asc, eq } from "drizzle-orm";
import { authenticate, errorResponse, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await authenticate(req);
    const rows = await getDb()
      .select()
      .from(project)
      .where(eq(project.organizationId, ctx.orgId))
      .orderBy(asc(project.name));
    return json({
      organization: ctx.orgSlug,
      projects: rows.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        shortPrefix: p.shortPrefix,
        url: `${appUrl()}/${ctx.orgSlug}/${p.slug}`,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
