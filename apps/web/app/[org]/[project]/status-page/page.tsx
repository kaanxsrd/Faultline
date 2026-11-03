import { monitor, statusNotice } from "@faultline/db";
import { and, desc, eq } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { ResolveNotice } from "@/components/resolve-notice";
import { StatusDot } from "@/components/status-dot";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { timeAgo } from "@/lib/utils";
import { postNotice, saveStatusPage } from "./actions";

export const metadata: Metadata = { title: "Status page" };

export default async function StatusPageSettings({
  params,
}: {
  params: Promise<{ org: string; project: string }>;
}) {
  const { org: orgSlug, project: projectSlug } = await params;
  const { project } = await requireProject(orgSlug, projectSlug);
  const db = getDb();
  const [publicMonitors, notices] = await Promise.all([
    db
      .select()
      .from(monitor)
      .where(and(eq(monitor.projectId, project.id), eq(monitor.isPublic, true))),
    db
      .select()
      .from(statusNotice)
      .where(eq(statusNotice.projectId, project.id))
      .orderBy(desc(statusNotice.createdAt))
      .limit(10),
  ]);
  const slug = project.statusSlug ?? project.slug;

  return (
    <>
      <PageHeader
        title="Status page"
        description="A public page your users can check when the bot is down."
        action={
          project.statusEnabled ? (
            <Link href={`/status/${slug}`} target="_blank" className={buttonClass("outline")}>
              Open <ExternalLink />
            </Link>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Page" />
          <CardBody className="py-5">
            <ActionForm action={saveStatusPage.bind(null, orgSlug, projectSlug)} submit="Save">
              <Checkbox
                name="statusEnabled"
                defaultChecked={project.statusEnabled}
                label="Published"
                hint="Anyone with the link can see it."
              />
              <Field
                label="Address"
                htmlFor="statusSlug"
                hint={`JSON for your bot: /api/v1/status/${slug}`}
              >
                <div className="flex items-center">
                  <span className="text-muted-foreground bg-muted/60 h-9 rounded-l-md border border-r-0 px-3 font-mono text-xs leading-9">
                    /status/
                  </span>
                  <Input
                    id="statusSlug"
                    name="statusSlug"
                    defaultValue={slug}
                    className="rounded-l-none font-mono"
                  />
                </div>
              </Field>
              <Field label="Title" htmlFor="statusTitle">
                <Input
                  id="statusTitle"
                  name="statusTitle"
                  defaultValue={project.statusTitle ?? ""}
                  placeholder={project.name}
                />
              </Field>
              <Field label="Description" htmlFor="statusDescription">
                <Textarea
                  id="statusDescription"
                  name="statusDescription"
                  defaultValue={project.statusDescription ?? ""}
                  rows={2}
                />
              </Field>
            </ActionForm>
          </CardBody>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader
              title="Components"
              description="Monitors marked public. Change it on each monitor's settings."
            />
            {publicMonitors.length ? (
              <ul className="divide-y">
                {publicMonitors.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <StatusDot
                      status={m.status === "down" ? "down" : m.status === "up" ? "up" : m.status}
                    />
                    <Link
                      href={`/${orgSlug}/${projectSlug}/monitors/${m.slug}`}
                      className="hover:underline"
                    >
                      {m.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <CardBody>
                <p className="text-muted-foreground text-sm">No public monitors yet.</p>
              </CardBody>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Notices"
              description="Maintenance windows and incident updates, shown on top of the page."
            />
            <CardBody className="py-5">
              <ActionForm action={postNotice.bind(null, orgSlug, projectSlug)} submit="Post notice">
                <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                  <Input
                    name="title"
                    placeholder="Music bots are reconnecting"
                    required
                    aria-label="Title"
                  />
                  <Select name="severity" defaultValue="degraded" aria-label="Severity">
                    <option value="info">Info</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="degraded">Degraded</option>
                    <option value="outage">Outage</option>
                  </Select>
                </div>
                <Textarea
                  name="body"
                  rows={2}
                  placeholder="What happened and what you are doing about it."
                  aria-label="Details"
                />
              </ActionForm>
            </CardBody>
            {notices.length > 0 && (
              <ul className="divide-y border-t">
                {notices.map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        {n.title}
                        <Badge
                          tone={
                            n.severity === "outage"
                              ? "down"
                              : n.severity === "degraded"
                                ? "late"
                                : "neutral"
                          }
                        >
                          {n.severity}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground text-xs">
                        {timeAgo(n.createdAt)}
                        {n.resolvedAt ? ` · resolved ${timeAgo(n.resolvedAt)}` : " · active"}
                      </div>
                    </div>
                    {!n.resolvedAt && (
                      <ResolveNotice org={orgSlug} project={projectSlug} id={n.id} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
