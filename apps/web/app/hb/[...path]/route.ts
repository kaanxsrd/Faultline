import { monitorBySlug, monitorByToken, type PingKind, recordPing } from "@faultline/db/ops";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { limits } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Heartbeat pings. Any method works so `curl`, `wget` and uptime tools can all ping.
 *
 *   /hb/<flm_token>                  success
 *   /hb/<flm_token>/start            a run started
 *   /hb/<flm_token>/fail             the run failed
 *   /hb/<flm_token>/<exit code>      0 is success, anything else a failure
 *   /hb/<flp_project_key>/<slug>[/…] the same, addressed by monitor slug
 */
function parseKind(seg: string | undefined): { kind: PingKind; exitCode: number | null } | null {
  if (seg === undefined || seg === "" || seg === "success")
    return { kind: "success", exitCode: null };
  if (seg === "start") return { kind: "start", exitCode: null };
  if (seg === "fail") return { kind: "fail", exitCode: null };
  if (/^\d{1,3}$/.test(seg)) {
    const code = Number(seg);
    return { kind: code === 0 ? "success" : "fail", exitCode: code };
  }
  return null;
}

const text = (status: number, body: string, extra?: Readonly<Record<string, string>>) =>
  new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...extra },
  });

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const [first, ...rest] = path;
  const db = getDb();

  let target: Awaited<ReturnType<typeof monitorByToken>> = null;
  let kindSeg: string | undefined;
  if (first?.startsWith("flm_") && rest.length <= 1) {
    target = await monitorByToken(db, first);
    kindSeg = rest[0];
  } else if (first?.startsWith("flp_") && rest.length >= 1 && rest.length <= 2) {
    const found = await monitorBySlug(db, first, rest[0] as string);
    if ("error" in found) {
      return text(
        404,
        found.error === "unknown-key" ? "unknown project key\n" : "unknown monitor\n",
      );
    }
    target = { monitor: found.monitor, project: found.project };
    kindSeg = rest[1];
  }
  if (!target) return text(404, "not found\n");

  const parsed = parseKind(kindSeg);
  if (!parsed) return text(400, "use /start, /fail or an exit code\n");

  const limit = await limits().heartbeat.check(target.monitor.id);
  if (!limit.allowed) return text(429, "too many pings\n", limit.headers);

  let body: string | null = null;
  if (req.method === "POST" || req.method === "PUT") {
    const raw = await req.text();
    body = raw ? raw.slice(-10_000) : null;
  }
  await recordPing(
    db,
    target.monitor.id,
    target.project,
    {
      ...parsed,
      body,
      sourceIp: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: req.headers.get("user-agent"),
    },
    appUrl(),
  );
  return req.method === "HEAD" ? new Response(null, { status: 200 }) : text(200, "OK\n");
}

export { handle as GET, handle as HEAD, handle as POST, handle as PUT };
