import "server-only";
import { ping } from "@faultline/db";
import { inArray, sql } from "drizzle-orm";
import { getDb } from "./db";

/** The last `n` finish pings (success or fail) per monitor, oldest first. */
export async function recentPings(monitorIds: string[], n = 24) {
  const out = new Map<string, { kind: "success" | "fail" | "start"; receivedAt: Date }[]>();
  if (!monitorIds.length) return out;
  const ranked = getDb()
    .select({
      monitorId: ping.monitorId,
      kind: ping.kind,
      receivedAt: ping.receivedAt,
      rn: sql<number>`row_number() over (partition by ${ping.monitorId} order by ${ping.receivedAt} desc)`.as(
        "rn",
      ),
    })
    .from(ping)
    .where(sql`${inArray(ping.monitorId, monitorIds)} and ${ping.kind} <> 'start'`)
    .as("ranked");
  const rows = await getDb().select().from(ranked).where(sql`${ranked.rn} <= ${n}`);
  for (const r of rows) {
    const list = out.get(r.monitorId) ?? [];
    list.push({ kind: r.kind, receivedAt: r.receivedAt });
    out.set(r.monitorId, list);
  }
  for (const list of out.values())
    list.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
  return out;
}
