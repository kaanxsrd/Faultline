import { describeSchedule, toSchedule } from "@faultline/core";
import { issue, monitor, notification } from "@faultline/db";
import { shortId } from "@faultline/db/ops";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { Activity, AlertTriangle, Bell, Bug, FolderPlus } from "lucide-react";
import Link from "next/link";
import { BarChart } from "@/components/charts";
import { EmptyState } from "@/components/empty-state";
import { LiveRefresh } from "@/components/live-refresh";
import { PageHeader } from "@/components/page-header";
import { StatusDot } from "@/components/status-dot";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { orgProjects, requireOrg } from "@/lib/access";
import { getDb } from "@/lib/db";
import { projectVolume } from "@/lib/queries";
import { compact, timeAgo } from "@/lib/utils";

export default async function Overview({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = await params;
  const { org } = await requireOrg(orgSlug);
  const projects = await orgProjects(org.id);

  if (!projects.length) {
    return (
      <Card>
        <EmptyState
          icon={FolderPlus}
          title="Create your first project"
          action={
            <Link href={`/${org.slug}/new`} className={buttonClass()}>
              New project
            </Link>
          }
        >
          A project has its own DSN, issues, monitors and alerts. One per codebase works well.
        </EmptyState>
      </Card>
    );
  }

  const db = getDb();
  const ids = projects.map((p) => p.id);
  const dayAgo = new Date(Date.now() - 86_400_000);
  const [volume, monitors, newest, alertsSent] = await Promise.all([
    projectVolume(ids, 48),
    db.select().from(monitor).where(inArray(monitor.projectId, ids)),
    db
      .select()
      .from(issue)
      .where(and(inArray(issue.projectId, ids), eq(issue.status, "unresolved")))
      .orderBy(desc(issue.lastSeen))
      .limit(6),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(notification)
      .where(
        and(
          inArray(notification.projectId, ids),
          eq(notification.status, "sent"),
          gte(notification.sentAt, dayAgo),
        ),
      ),
  ]);
  const open = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(issue)
    .where(and(inArray(issue.projectId, ids), eq(issue.status, "unresolved")));
  const events24 = volume.slice(-24).reduce((a, b) => a + b, 0);
  const down = monitors.filter((m) => m.status === "down");
  const up = monitors.filter((m) => m.status === "up").length;
  const byId = new Map(projects.map((p) => [p.id, p]));

  const stats = [
    { label: "Open issues", value: compact(open[0]?.n ?? 0), icon: Bug, tone: "text-primary" },
    { label: "Events, 24h", value: compact(events24), icon: Activity, tone: "text-foreground" },
    {
      label: "Monitors",
      value: `${up}/${monitors.length}`,
      sub: down.length ? `${down.length} down` : "all up",
      icon: Activity,
      tone: down.length ? "text-down" : "text-up",
    },
    {
      label: "Alerts sent, 24h",
      value: compact(alertsSent[0]?.n ?? 0),
      icon: Bell,
      tone: "text-foreground",
    },
  ];

  return (
    <>
      <LiveRefresh seconds={15} />
      <PageHeader
        title={org.name}
        description="Everything that broke, or did not run, across your projects."
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="px-5 py-4">
            <div className="text-muted-foreground flex items-center justify-between text-xs font-medium">
              {s.label}
              <s.icon className="size-3.5" />
            </div>
            <div className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${s.tone}`}>
              {s.value}
            </div>
            {s.sub && <div className="text-muted-foreground mt-0.5 text-xs">{s.sub}</div>}
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Event volume" description="All projects, last 48 hours" />
          <CardBody>
            <BarChart values={volume} labels={["48h ago", "now"]} height={160} />
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Needs attention"
            description={
              down.length
                ? `${down.length} monitor${down.length > 1 ? "s" : ""} down`
                : "No monitors down"
            }
          />
          <div className="divide-y">
            {down.map((m) => {
              const p = byId.get(m.projectId);
              return (
                <Link
                  key={m.id}
                  href={`/${org.slug}/${p?.slug}/monitors/${m.slug}`}
                  className="hover:bg-accent/50 flex items-center gap-3 px-5 py-3"
                >
                  <StatusDot status="down" pulse />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{m.name}</div>
                    <div className="text-muted-foreground truncate text-xs">
                      {describeSchedule(toSchedule(m))} · last ping {timeAgo(m.lastPingAt)}
                    </div>
                  </div>
                  <Badge tone="down">{m.downReason ?? "down"}</Badge>
                </Link>
              );
            })}
            {newest.slice(0, down.length ? 3 : 6).map((i) => {
              const p = byId.get(i.projectId);
              return (
                <Link
                  key={i.id}
                  href={`/${org.slug}/${p?.slug}/issues/${shortId(p?.shortPrefix ?? "", i.shortNumber)}`}
                  className="hover:bg-accent/50 flex items-center gap-3 px-5 py-3"
                >
                  <AlertTriangle className="text-primary size-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{i.title}</div>
                    <div className="text-muted-foreground truncate text-xs">
                      {p?.name} · {compact(i.count)} events · {timeAgo(i.lastSeen)}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold">Projects</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => {
          const ms = monitors.filter((m) => m.projectId === p.id);
          const pd = ms.filter((m) => m.status === "down").length;
          return (
            <Link key={p.id} href={`/${org.slug}/${p.slug}/issues`}>
              <Card className="hover:border-primary/40 px-5 py-4 transition-colors">
                <div className="flex items-center gap-2">
                  <StatusDot status={pd ? "down" : "up"} />
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted-foreground ml-auto font-mono text-xs">
                    {p.shortPrefix}
                  </span>
                </div>
                <div className="text-muted-foreground mt-3 flex gap-4 text-xs">
                  <span>{ms.length} monitors</span>
                  {pd > 0 && <span className="text-down">{pd} down</span>}
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}
