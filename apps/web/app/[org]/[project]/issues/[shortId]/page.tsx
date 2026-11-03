import { event, issue } from "@faultline/db";
import { shortId as makeShortId } from "@faultline/db/ops";
import type { EventPayload } from "@vantedev/faultline-sdk";
import { and, desc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart } from "@/components/charts";
import { IssueActions } from "@/components/issue/issue-actions";
import { StackTrace } from "@/components/issue/stack-trace";
import { LiveRefresh } from "@/components/live-refresh";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { parseShortId } from "@/lib/issues";
import { issueHistory, tagFacets } from "@/lib/queries";
import { cn, compact, timeAgo } from "@/lib/utils";

type Params = Promise<{ org: string; project: string; shortId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return { title: (await params).shortId.toUpperCase() };
}

function KeyValue({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground font-mono text-xs leading-5">{k}</dt>
          <dd className="min-w-0 font-mono text-xs leading-5 break-all">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function IssuePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<{ event?: string }>;
}) {
  const { org: orgSlug, project: projectSlug, shortId } = await params;
  const { event: eventParam } = await searchParams;
  const { project } = await requireProject(orgSlug, projectSlug);
  const n = parseShortId(project.shortPrefix, shortId);
  if (n === null) notFound();
  const db = getDb();
  const [row] = await db
    .select()
    .from(issue)
    .where(and(eq(issue.projectId, project.id), eq(issue.shortNumber, n)));
  if (!row) notFound();

  const [recent, history, tags] = await Promise.all([
    db
      .select({
        id: event.id,
        receivedAt: event.receivedAt,
        release: event.release,
        environment: event.environment,
        payload: event.payload,
      })
      .from(event)
      .where(eq(event.issueId, row.id))
      .orderBy(desc(event.receivedAt))
      .limit(20),
    issueHistory(row.id),
    tagFacets(row.id),
  ]);
  const selected = recent.find((e) => e.id === eventParam) ?? recent[0];
  const payload = selected?.payload as unknown as EventPayload | undefined;
  const sid = makeShortId(project.shortPrefix, row.shortNumber);
  const base = `/${orgSlug}/${projectSlug}/issues/${sid}`;

  return (
    <>
      <LiveRefresh seconds={15} />
      <Link
        href={`/${orgSlug}/${projectSlug}/issues`}
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-3.5" /> Issues
      </Link>

      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground font-mono text-sm">{sid}</span>
            <Badge
              tone={
                row.level === "fatal" || row.level === "error"
                  ? "down"
                  : row.level === "warning"
                    ? "late"
                    : "neutral"
              }
            >
              {row.level}
            </Badge>
            {row.status === "resolved" && (
              <Badge tone="up">Resolved {timeAgo(row.resolvedAt)}</Badge>
            )}
            {row.status === "muted" && (
              <Badge>
                Muted{row.mutedUntil ? ` until ${row.mutedUntil.toLocaleString("en-US")}` : ""}
              </Badge>
            )}
            {row.regressedAt && row.status === "unresolved" && (
              <Badge tone="late">Regressed {timeAgo(row.regressedAt)}</Badge>
            )}
          </div>
          <h1 className="text-lg font-semibold tracking-tight break-words sm:text-xl">
            {row.title}
          </h1>
          {row.culprit && (
            <p className="text-muted-foreground mt-1 font-mono text-sm">{row.culprit}</p>
          )}
        </div>
        <IssueActions org={orgSlug} project={projectSlug} issueId={row.id} status={row.status} />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[
          ["Events", compact(row.count)],
          ["Users", tags.users ? compact(tags.users) : "–"],
          ["First seen", timeAgo(row.firstSeen)],
          ["Last seen", timeAgo(row.lastSeen)],
        ].map(([k, v]) => (
          <Card key={k} className="px-4 py-3">
            <div className="text-muted-foreground text-xs">{k}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{v}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader title="Last 14 days" description="Events per 6 hours" />
            <CardBody>
              <BarChart values={history.values} labels={["14d ago", "now"]} height={90} />
            </CardBody>
          </Card>

          {payload && (
            <Card>
              <CardHeader
                title="Latest event"
                description={`${selected?.receivedAt.toLocaleString("en-US")}${payload.release ? ` · release ${payload.release}` : ""}`}
              />
              <CardBody className="grid grid-cols-1 gap-5">
                {payload.exception ? (
                  <>
                    <StackTrace exception={payload.exception} />
                    {payload.exception.causes?.map((c, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: causes are ordered.
                      <StackTrace key={i} exception={c} label="Caused by" />
                    ))}
                  </>
                ) : (
                  <pre className="bg-muted/40 overflow-x-auto rounded-lg border p-4 font-mono text-sm whitespace-pre-wrap">
                    {payload.message}
                  </pre>
                )}

                {payload.tags && Object.keys(payload.tags).length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase">Tags</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(payload.tags).map(([k, v]) => (
                        <span
                          key={k}
                          className="bg-muted/60 inline-flex overflow-hidden rounded-md border font-mono text-xs"
                        >
                          <span className="text-muted-foreground border-r px-2 py-0.5">{k}</span>
                          <span className="px-2 py-0.5">{v}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {payload.breadcrumbs && payload.breadcrumbs.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                      Breadcrumbs
                    </h3>
                    <ol className="divide-y rounded-lg border">
                      {payload.breadcrumbs.slice(-15).map((b, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: breadcrumbs are ordered.
                        <li key={i} className="flex gap-3 px-3 py-1.5 font-mono text-xs">
                          <span className="text-muted-foreground shrink-0">
                            {b.timestamp.slice(11, 19)}
                          </span>
                          {b.category && (
                            <span className="text-primary shrink-0">{b.category}</span>
                          )}
                          <span className="min-w-0 truncate">{b.message}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <div>
                  <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase">Context</h3>
                  <KeyValue
                    rows={
                      [
                        payload.user
                          ? [
                              "user",
                              `${payload.user.name ?? ""} ${payload.user.id ? `(${payload.user.id})` : ""}`.trim(),
                            ]
                          : null,
                        payload.environment ? ["environment", payload.environment] : null,
                        payload.server ? ["server", payload.server] : null,
                        payload.runtime
                          ? ["runtime", `${payload.runtime.name} ${payload.runtime.version}`]
                          : null,
                        ["sdk", `${payload.sdk?.name} ${payload.sdk?.version}`],
                        ["event id", payload.id],
                      ].filter(Boolean) as [string, string][]
                    }
                  />
                </div>

                {payload.extra && Object.keys(payload.extra).length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase">Extra</h3>
                    <pre className="bg-muted/40 max-h-80 overflow-auto rounded-lg border p-3 font-mono text-xs">
                      {JSON.stringify(payload.extra, null, 2)}
                    </pre>
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader title="Tags" description={`From the last ${tags.sampled} events`} />
            <CardBody className="grid gap-4">
              {tags.facets.length === 0 && (
                <p className="text-muted-foreground text-sm">No tags yet.</p>
              )}
              {tags.facets.slice(0, 8).map((f) => (
                <div key={f.key}>
                  <div className="mb-1.5 font-mono text-xs font-medium">{f.key}</div>
                  <div className="grid gap-1">
                    {f.values.map(([v, c]) => (
                      <div
                        key={v}
                        className="relative overflow-hidden rounded border px-2 py-1 font-mono text-[11px]"
                      >
                        <div
                          className="bg-primary/10 absolute inset-y-0 left-0"
                          style={{ width: `${(c / f.total) * 100}%` }}
                        />
                        <div className="relative flex justify-between gap-2">
                          <span className="truncate">{v}</span>
                          <span className="text-muted-foreground">
                            {Math.round((c / f.total) * 100)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Recent events" />
            <ul className="divide-y">
              {recent.map((e) => {
                const p = e.payload as unknown as EventPayload;
                return (
                  <li key={e.id}>
                    <Link
                      href={`${base}?event=${e.id}`}
                      className={cn(
                        "hover:bg-accent/40 block px-5 py-2 text-xs",
                        e.id === selected?.id && "bg-accent/60",
                      )}
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-medium">{timeAgo(e.receivedAt)}</span>
                        <span className="text-muted-foreground font-mono">
                          {p.tags?.bot ?? e.environment ?? ""}
                        </span>
                      </div>
                      <div className="text-muted-foreground truncate font-mono">
                        {p.tags?.command ?? p.exception?.value ?? p.message}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Releases" />
            <CardBody>
              <KeyValue
                rows={[
                  ["first", row.firstRelease ?? "–"],
                  ["latest", row.lastRelease ?? "–"],
                ]}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
