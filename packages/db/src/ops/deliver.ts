import { type AlertEvent, discordPayload, signWebhook, webhookPayload } from "@faultline/core";
import { and, eq, inArray, lt, lte, sql } from "drizzle-orm";
import type { Db } from "../index";
import { alertChannel, event, issueHourly, notification, ping, project } from "../schema";

/** Delay before attempt n+1, after n failed attempts. Six attempts over about three hours. */
export const RETRY_DELAYS_S = [10, 60, 300, 1800, 7200];

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface DeliveryResult {
  ok: boolean;
  status: number | null;
  error: string | null;
  /** Seconds the receiver asked us to wait (HTTP 429). */
  retryAfter?: number;
}

/** Only https in production; http is allowed for localhost so the docs examples work. */
export function allowedTarget(url: string, allowHttp: boolean): boolean {
  try {
    const u = new URL(url);
    if (u.protocol === "https:") return true;
    return allowHttp && u.protocol === "http:";
  } catch {
    return false;
  }
}

export async function deliverOne(
  channel: { type: "discord" | "webhook"; url: string; secret: string | null },
  notificationId: string,
  alert: AlertEvent,
  doFetch: Fetch,
): Promise<DeliveryResult> {
  let body: string;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": "Faultline-Alerts/1.0",
  };
  if (channel.type === "discord") {
    body = JSON.stringify(discordPayload(alert));
  } else {
    const msgId = `msg_${notificationId.replace(/-/g, "")}`;
    body = JSON.stringify(webhookPayload(alert, msgId));
    const ts = Math.floor(Date.now() / 1000);
    headers["webhook-id"] = msgId;
    headers["webhook-timestamp"] = String(ts);
    if (channel.secret)
      headers["webhook-signature"] = await signWebhook(channel.secret, msgId, ts, body);
  }
  try {
    const res = await doFetch(channel.url, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, status: res.status, error: null };
    const text = (await res.text().catch(() => "")).slice(0, 300);
    const out: DeliveryResult = { ok: false, status: res.status, error: text || res.statusText };
    if (res.status === 429) {
      const header = Number(res.headers.get("retry-after"));
      let retry = Number.isFinite(header) && header > 0 ? header : undefined;
      try {
        // Discord puts it in the body, in seconds.
        retry ??= Number((JSON.parse(text) as { retry_after?: number }).retry_after) || undefined;
      } catch {}
      if (retry) out.retryAfter = Math.ceil(retry);
    }
    return out;
  } catch (err) {
    return { ok: false, status: null, error: (err as Error).message.slice(0, 300) };
  }
}

/**
 * Sends due notifications. Rows are claimed with SKIP LOCKED inside a short
 * transaction that only pushes `next_attempt_at` forward, so a crash mid-send
 * retries later instead of losing the alert.
 */
export async function deliverPending(
  db: Db,
  opts: { fetch?: Fetch; allowHttp?: boolean; batch?: number; now?: Date } = {},
) {
  const now = opts.now ?? new Date();
  const doFetch = opts.fetch ?? ((url, init) => fetch(url, init));
  const claimed = await db.transaction(async (tx) => {
    const rows = await tx
      .select({ notification, channel: alertChannel })
      .from(notification)
      .innerJoin(alertChannel, eq(alertChannel.id, notification.channelId))
      .where(and(eq(notification.status, "pending"), lte(notification.nextAttemptAt, now)))
      .orderBy(notification.nextAttemptAt)
      .limit(opts.batch ?? 20)
      .for("update", { of: notification, skipLocked: true });
    if (rows.length) {
      await tx
        .update(notification)
        .set({ nextAttemptAt: new Date(now.getTime() + 120_000) })
        .where(
          inArray(
            notification.id,
            rows.map((r) => r.notification.id),
          ),
        );
    }
    return rows;
  });

  let sent = 0;
  for (const { notification: n, channel } of claimed) {
    const attempts = n.attempts + 1;
    if (!allowedTarget(channel.url, opts.allowHttp ?? false)) {
      await db
        .update(notification)
        .set({ status: "failed", attempts, lastError: "Only https:// URLs are allowed." })
        .where(eq(notification.id, n.id));
      continue;
    }
    if (!channel.enabled && n.kind !== "test") {
      await db
        .update(notification)
        .set({ status: "failed", attempts, lastError: "Channel disabled." })
        .where(eq(notification.id, n.id));
      continue;
    }
    const r = await deliverOne(channel, n.id, n.payload as unknown as AlertEvent, doFetch);
    if (r.ok) {
      sent++;
      await db
        .update(notification)
        .set({
          status: "sent",
          attempts,
          lastStatus: r.status,
          lastError: null,
          sentAt: new Date(),
        })
        .where(eq(notification.id, n.id));
      continue;
    }
    const delay = r.retryAfter ?? RETRY_DELAYS_S[n.attempts];
    // 4xx other than 408/429 means the URL or payload is wrong; retrying will not fix it.
    const permanent =
      r.status !== null && r.status >= 400 && r.status < 500 && ![408, 429].includes(r.status);
    await db
      .update(notification)
      .set({
        attempts,
        lastStatus: r.status,
        lastError: r.error,
        ...(delay === undefined || permanent
          ? { status: "failed" as const }
          : { nextAttemptAt: new Date(Date.now() + delay * 1000) }),
      })
      .where(eq(notification.id, n.id));
  }
  return { claimed: claimed.length, sent };
}

/** Deletes old events, pings and delivered notifications. */
export async function applyRetention(db: Db, now = new Date()) {
  const day = 86_400_000;
  const events = await db
    .delete(event)
    .where(
      sql`${event.receivedAt} < ${now.toISOString()}::timestamptz - make_interval(days => (select ${project.retentionDays} from ${project} where ${project.id} = ${event.projectId}))`,
    )
    .returning({ id: event.id });
  await db.delete(issueHourly).where(lt(issueHourly.hour, new Date(now.getTime() - 90 * day)));
  const pings = await db
    .delete(ping)
    .where(lt(ping.receivedAt, new Date(now.getTime() - 90 * day)))
    .returning({ id: ping.id });
  await db
    .delete(notification)
    .where(lt(notification.createdAt, new Date(now.getTime() - 30 * day)));
  return { events: events.length, pings: pings.length };
}
