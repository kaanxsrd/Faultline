import { describeSchedule, formatDuration, toSchedule } from "@faultline/core";
import { monitor, monitorIncident, ping } from "@faultline/db";
import { uptimeSince } from "@faultline/db/ops";
import { and, desc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeBlock } from "@/components/code-block";
import { CopyField } from "@/components/copy-button";
import { LiveRefresh } from "@/components/live-refresh";
import { MonitorControls } from "@/components/monitor/monitor-controls";
import { MonitorForm } from "@/components/monitor/monitor-form";
import { StatusDot } from "@/components/status-dot";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { formatUptime, timeAgo } from "@/lib/utils";
import { saveMonitor } from "../actions";

type Params = Promise<{ org: string; project: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return { title: (await params).slug };
}

const REASON = {
  missed: "No ping arrived in time",
  failed: "The last run reported a failure",
  timeout: "A run started and never finished",
};

export default async function MonitorPage({ params }: { params: Params }) {
  const { org: orgSlug, project: projectSlug, slug } = await params;
  const { project } = await requireProject(orgSlug, projectSlug);
  const db = getDb();
  const [m] = await db
    .select()
    .from(monitor)
    .where(and(eq(monitor.projectId, project.id), eq(monitor.slug, slug)));
  if (!m) notFound();
  const now = Date.now();
  const [pings, incidents, up7, up30] = await Promise.all([
    db.select().from(ping).where(eq(ping.monitorId, m.id)).orderBy(desc(ping.receivedAt)).limit(40),
    db
      .select()
      .from(monitorIncident)
      .where(eq(monitorIncident.monitorId, m.id))
      .orderBy(desc(monitorIncident.startedAt))
      .limit(10),
    uptimeSince(db, [m.id], new Date(now - 7 * 86_400_000)),
    uptimeSince(db, [m.id], new Date(now - 30 * 86_400_000)),
  ]);
  const schedule = toSchedule(m);
  const url = `${appUrl()}/hb/${m.token}`;
  const expected = m.dueAt ? new Date(m.dueAt.getTime() - m.graceSeconds * 1000) : null;
  const pct = (v: number | undefined) => formatUptime(v ?? 1);
  const dot = m.status === "down" ? "down" : m.status === "up" ? "up" : m.status;

  return (
    <>
      <LiveRefresh />
      <Link
        href={`/${orgSlug}/${projectSlug}/monitors`}
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-3.5" /> Monitors
      </Link>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-3">
            <StatusDot status={dot} pulse={m.status === "down"} className="size-2.5" />
            <h1 className="text-xl font-semibold tracking-tight">{m.name}</h1>
            <Badge tone={m.status === "down" ? "down" : m.status === "up" ? "up" : "neutral"}>
              {m.status === "new" ? "waiting for first ping" : m.status}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            <span className="font-mono">{m.slug}</span> · {describeSchedule(schedule)} ·{" "}
            {formatDuration(m.graceSeconds)} grace
          </p>
          {m.status === "down" && m.downReason && (
            <p className="text-down mt-2 text-sm font-medium">{REASON[m.downReason]}.</p>
          )}
        </div>
        <MonitorControls
          org={orgSlug}
          project={projectSlug}
          slug={m.slug}
          paused={m.status === "paused"}
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[
          ["Last ping", timeAgo(m.lastPingAt)],
          ["Next expected", m.status === "paused" ? "paused" : expected ? timeAgo(expected) : "–"],
          [
            "Last run took",
            m.lastDurationMs !== null ? formatDuration(m.lastDurationMs / 1000) : "–",
          ],
          ["Uptime 7d / 30d", `${pct(up7.get(m.id))} / ${pct(up30.get(m.id))}`],
        ].map(([k, v]) => (
          <Card key={k} className="px-4 py-3">
            <div className="text-muted-foreground text-xs">{k}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{v}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader title="Pings" description="The last 40, newest first" />
            {pings.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Kind</Th>
                    <Th>Received</Th>
                    <Th>Duration</Th>
                    <Th>Exit</Th>
                    <Th>Output</Th>
                  </tr>
                </thead>
                <tbody>
                  {pings.map((p) => (
                    <tr key={p.id}>
                      <Td>
                        <Badge
                          tone={p.kind === "fail" ? "down" : p.kind === "start" ? "outline" : "up"}
                        >
                          {p.kind}
                        </Badge>
                      </Td>
                      <Td className="text-muted-foreground text-xs whitespace-nowrap">
                        {p.receivedAt.toLocaleString("en-US")}
                      </Td>
                      <Td className="font-mono text-xs">
                        {p.durationMs !== null ? formatDuration(p.durationMs / 1000) : ""}
                      </Td>
                      <Td className="font-mono text-xs">{p.exitCode ?? ""}</Td>
                      <Td className="text-muted-foreground max-w-64 truncate font-mono text-xs">
                        {p.body?.split("\n").filter(Boolean).at(-1) ?? ""}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <CardBody>
                <p className="text-muted-foreground text-sm">
                  No pings yet. Use one of the snippets to send the first.
                </p>
              </CardBody>
            )}
          </Card>

          <Card>
            <CardHeader title="Settings" />
            <CardBody className="py-5">
              <MonitorForm
                action={saveMonitor.bind(null, orgSlug, projectSlug, m.slug)}
                isNew={false}
                defaults={{
                  name: m.name,
                  scheduleKind: m.scheduleKind,
                  intervalSeconds: m.intervalSeconds,
                  cron: m.cron,
                  timezone: m.timezone,
                  graceSeconds: m.graceSeconds,
                  maxRuntimeSeconds: m.maxRuntimeSeconds,
                  isPublic: m.isPublic,
                }}
              />
            </CardBody>
          </Card>
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader
              title="Ping URL"
              description="GET, HEAD or POST. Add /start, /fail or an exit code."
            />
            <CardBody className="grid grid-cols-1 gap-3">
              <CopyField value={url} />
              <CodeBlock title="cron" code={`0 3 * * 1  faultline run ${url} -- ./train.sh`} />
              <CodeBlock title="curl" code={`curl -fsS -m 10 --retry 3 ${url}`} />
              <CodeBlock
                title="@vantedev/faultline-sdk"
                code={`await faultline.monitor("${m.slug}", async () => {\n  await runJob();\n});`}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Incidents" />
            {incidents.length ? (
              <ul className="divide-y">
                {incidents.map((i) => (
                  <li key={i.id} className="px-5 py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={i.resolvedAt ? "neutral" : "down"}>{i.reason}</Badge>
                      <span className="text-muted-foreground text-xs">{timeAgo(i.startedAt)}</span>
                    </div>
                    <div className="text-muted-foreground mt-1 text-xs">
                      {i.resolvedAt
                        ? `Down for ${formatDuration((i.resolvedAt.getTime() - i.startedAt.getTime()) / 1000)}`
                        : "Ongoing"}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <CardBody>
                <p className="text-muted-foreground text-sm">No downtime recorded.</p>
              </CardBody>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
