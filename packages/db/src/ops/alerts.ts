import { type AlertEvent, alertSummary } from "@faultline/core";
import { and, arrayContains, eq } from "drizzle-orm";
import type { Db } from "../index";
import { alertChannel, notification } from "../schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Queues an alert for every enabled channel in the project that subscribes to
 * its kind. Runs inside the caller's transaction, so an alert exists if and
 * only if the state change that caused it was committed.
 */
export async function enqueueAlert(tx: Db | Tx, projectId: string, alert: AlertEvent) {
  const channels = await tx
    .select({ id: alertChannel.id })
    .from(alertChannel)
    .where(
      and(
        eq(alertChannel.projectId, projectId),
        eq(alertChannel.enabled, true),
        arrayContains(alertChannel.kinds, [alert.kind]),
      ),
    );
  if (!channels.length) return 0;
  await tx.insert(notification).values(
    channels.map((c) => ({
      projectId,
      channelId: c.id,
      kind: alert.kind,
      summary: alertSummary(alert),
      payload: alert as unknown as Record<string, unknown>,
    })),
  );
  return channels.length;
}

/** Queues a test alert for one channel, whatever kinds it subscribes to. */
export async function enqueueTest(db: Db, channelId: string, alert: AlertEvent & { kind: "test" }) {
  const [channel] = await db
    .select({ projectId: alertChannel.projectId })
    .from(alertChannel)
    .where(eq(alertChannel.id, channelId));
  if (!channel) return false;
  await db.insert(notification).values({
    projectId: channel.projectId,
    channelId,
    kind: "test",
    summary: alertSummary(alert),
    payload: alert as unknown as Record<string, unknown>,
  });
  return true;
}
