import { ALERT_KINDS } from "@faultline/core";
import { alertChannel, notification } from "@faultline/db";
import { asc, desc, eq } from "drizzle-orm";
import { Bell } from "lucide-react";
import type { Metadata } from "next";
import { ChannelControls, ChannelForm } from "@/components/alert-forms";
import { CopyField } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { LiveRefresh } from "@/components/live-refresh";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { timeAgo } from "@/lib/utils";
import { createChannel } from "./actions";

export const metadata: Metadata = { title: "Alerts" };

const label = new Map(ALERT_KINDS.map((k) => [k.kind as string, k.label]));

function maskUrl(url: string) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/");
    const last = parts.pop() ?? "";
    return `${u.host}${parts.join("/")}/${last.slice(0, 4)}…`;
  } catch {
    return url;
  }
}

export default async function Alerts({
  params,
}: {
  params: Promise<{ org: string; project: string }>;
}) {
  const { org: orgSlug, project: projectSlug } = await params;
  const { project } = await requireProject(orgSlug, projectSlug);
  const db = getDb();
  const [channels, log] = await Promise.all([
    db
      .select()
      .from(alertChannel)
      .where(eq(alertChannel.projectId, project.id))
      .orderBy(asc(alertChannel.createdAt)),
    db
      .select({ n: notification, channelName: alertChannel.name, channelType: alertChannel.type })
      .from(notification)
      .innerJoin(alertChannel, eq(alertChannel.id, notification.channelId))
      .where(eq(notification.projectId, project.id))
      .orderBy(desc(notification.createdAt))
      .limit(30),
  ]);

  return (
    <>
      <LiveRefresh />
      <PageHeader
        title="Alerts"
        description="Where Faultline tells you about new issues, regressions and monitors that went down."
      />

      <Card className="mb-6">
        <CardHeader
          title="Channels"
          description="Every channel gets the alerts it subscribes to, with retries."
        />
        {channels.length ? (
          <ul className="divide-y">
            {channels.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    <Badge tone="outline">{c.type === "discord" ? "Discord" : "Webhook"}</Badge>
                    {!c.enabled && <Badge>disabled</Badge>}
                  </div>
                  <div className="text-muted-foreground mt-0.5 truncate font-mono text-xs">
                    {maskUrl(c.url)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {c.kinds.map((k) => (
                      <Badge key={k}>{label.get(k) ?? k}</Badge>
                    ))}
                  </div>
                  {c.secret && (
                    <details className="mt-2">
                      <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
                        Signing secret
                      </summary>
                      <CopyField value={c.secret} className="mt-1.5 max-w-md" />
                    </details>
                  )}
                </div>
                <ChannelControls
                  org={orgSlug}
                  project={projectSlug}
                  id={c.id}
                  enabled={c.enabled}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Bell} title="No channels yet">
            Add a Discord webhook for your staff channel, or a signed webhook for your own bot.
          </EmptyState>
        )}
        <CardBody className="bg-muted/20 border-t py-5">
          <ChannelForm action={createChannel.bind(null, orgSlug, projectSlug)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Delivery log"
          description="The last 30 alerts. Failed sends retry for about three hours."
        />
        {log.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Alert</Th>
                <Th>Channel</Th>
                <Th>Status</Th>
                <Th>Attempts</Th>
                <Th>When</Th>
              </tr>
            </thead>
            <tbody>
              {log.map(({ n, channelName }) => (
                <tr key={n.id}>
                  <Td className="max-w-md">
                    <div className="truncate font-medium">{n.summary}</div>
                    {n.lastError && n.status !== "sent" && (
                      <div className="text-down truncate font-mono text-xs">
                        {n.lastStatus ? `HTTP ${n.lastStatus}: ` : ""}
                        {n.lastError}
                      </div>
                    )}
                  </Td>
                  <Td className="text-muted-foreground">{channelName}</Td>
                  <Td>
                    <Badge
                      tone={n.status === "sent" ? "up" : n.status === "failed" ? "down" : "late"}
                    >
                      {n.status}
                    </Badge>
                  </Td>
                  <Td className="font-mono text-xs">{n.attempts}</Td>
                  <Td className="text-muted-foreground text-xs whitespace-nowrap">
                    {timeAgo(n.sentAt ?? n.createdAt)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody>
            <p className="text-muted-foreground text-sm">Nothing sent yet.</p>
          </CardBody>
        )}
      </Card>
    </>
  );
}
