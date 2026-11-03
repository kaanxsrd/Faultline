import { describeSchedule, formatDuration, toSchedule } from "@faultline/core";
import { monitor } from "@faultline/db";
import { uptimeSince } from "@faultline/db/ops";
import { asc, eq } from "drizzle-orm";
import { Activity, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LiveRefresh } from "@/components/live-refresh";
import { PageHeader } from "@/components/page-header";
import { StatusDot } from "@/components/status-dot";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { recentPings } from "@/lib/monitor-queries";
import { cn, formatUptime, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Monitors" };

const ORDER = { down: 0, new: 1, up: 2, paused: 3 };

export default async function Monitors({
  params,
}: {
  params: Promise<{ org: string; project: string }>;
}) {
  const { org: orgSlug, project: projectSlug } = await params;
  const { project } = await requireProject(orgSlug, projectSlug);
  const rows = (
    await getDb()
      .select()
      .from(monitor)
      .where(eq(monitor.projectId, project.id))
      .orderBy(asc(monitor.name))
  ).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const ids = rows.map((m) => m.id);
  const [pings, uptime] = await Promise.all([
    recentPings(ids, 30),
    uptimeSince(getDb(), ids, new Date(Date.now() - 30 * 86_400_000)),
  ]);
  const base = `/${orgSlug}/${projectSlug}/monitors`;
  const down = rows.filter((m) => m.status === "down").length;

  return (
    <>
      <LiveRefresh />
      <PageHeader
        title="Monitors"
        description={
          rows.length
            ? `${rows.length} heartbeat monitor${rows.length > 1 ? "s" : ""}${down ? `, ${down} down` : ", all healthy"}.`
            : "Cron jobs, workers and scheduled tasks that ping in when they run."
        }
        action={
          <Link href={`${base}/new`} className={buttonClass()}>
            <Plus /> New monitor
          </Link>
        }
      />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No monitors yet"
            action={
              <Link href={`${base}/new`} className={buttonClass()}>
                Create a monitor
              </Link>
            }
          >
            Or just ping{" "}
            <code className="font-mono text-xs">/hb/&lt;project key&gt;/&lt;slug&gt;</code> and the
            monitor creates itself.
          </EmptyState>
        ) : (
          <>
            <div className="text-muted-foreground hidden grid-cols-[1.4fr_1.2fr_9rem_5rem_6rem] gap-4 border-b px-5 py-2 text-xs font-medium md:grid">
              <span>Monitor</span>
              <span>Schedule</span>
              <span>Last 30 runs</span>
              <span className="text-right">30d uptime</span>
              <span className="text-right">Last ping</span>
            </div>
            <ul className="divide-y">
              {rows.map((m) => {
                const list = pings.get(m.id) ?? [];
                const up = uptime.get(m.id) ?? 1;
                const dot = m.status === "down" ? "down" : m.status === "up" ? "up" : m.status;
                return (
                  <li key={m.id}>
                    <Link
                      href={`${base}/${m.slug}`}
                      className="hover:bg-accent/40 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_9rem_5rem_6rem] md:gap-4 md:px-5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <StatusDot status={dot} pulse={m.status === "down"} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium">{m.name}</span>
                            {m.status === "down" && <Badge tone="down">{m.downReason}</Badge>}
                            {m.status === "paused" && <Badge>paused</Badge>}
                            {m.status === "new" && <Badge tone="outline">waiting</Badge>}
                            {m.isPublic && (
                              <Badge tone="outline" className="hidden sm:inline-flex">
                                public
                              </Badge>
                            )}
                          </div>
                          <div className="text-muted-foreground hidden truncate font-mono text-xs md:block">
                            {m.slug}
                          </div>
                          <div className="text-muted-foreground truncate text-xs md:hidden">
                            {describeSchedule(toSchedule(m))} · {timeAgo(m.lastPingAt)}
                          </div>
                        </div>
                      </div>
                      <div className="hidden min-w-0 text-sm md:block">
                        <div className="truncate">{describeSchedule(toSchedule(m))}</div>
                        <div className="text-muted-foreground text-xs">
                          {formatDuration(m.graceSeconds)} grace
                          {m.lastDurationMs !== null &&
                            ` · ran ${formatDuration(m.lastDurationMs / 1000)}`}
                        </div>
                      </div>
                      <div className="hidden h-5 items-stretch gap-[2px] md:flex">
                        {Array.from({ length: 30 - list.length }, (_, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: padding slots.
                          <span key={`pad-${i}`} className="bg-muted w-1 rounded-[1px]" />
                        ))}
                        {list.map((p) => (
                          <span
                            key={p.receivedAt.toISOString()}
                            title={`${p.kind} ${p.receivedAt.toLocaleString("en-US")}`}
                            className={cn(
                              "w-1 rounded-[1px]",
                              p.kind === "fail" ? "bg-down" : "bg-up",
                            )}
                          />
                        ))}
                      </div>
                      <span
                        className={cn(
                          "text-right font-mono text-sm tabular-nums",
                          up < 0.99 ? "text-down" : up < 0.999 ? "text-late" : "",
                        )}
                      >
                        {formatUptime(up)}
                      </span>
                      <span className="text-muted-foreground hidden text-right text-xs md:block">
                        {timeAgo(m.lastPingAt)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
