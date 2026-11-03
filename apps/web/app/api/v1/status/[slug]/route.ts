import { statusPageData } from "@/lib/status";

export const dynamic = "force-dynamic";

/** The public status page as JSON, e.g. for a bot's `/status` command. No auth: it is public. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const data = await statusPageData((await ctx.params).slug);
  const headers = { "access-control-allow-origin": "*", "cache-control": "public, max-age=30" };
  if (!data)
    return Response.json(
      { error: { code: "not_found", message: "No such status page." } },
      { status: 404, headers },
    );
  const { project: _p, ...rest } = data;
  return Response.json(rest, { headers });
}
