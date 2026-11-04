import { issue } from "@faultline/db";
import { shortId } from "@faultline/db/ops";
import { and, desc, eq, ilike, type SQL } from "drizzle-orm";
import { Bug, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkline } from "@/components/charts";
import { EmptyState } from "@/components/empty-state";
import { IssueCheckbox, IssueListHeader, IssueSelection } from "@/components/issue/issue-bulk";
import { LiveRefresh } from "@/components/live-refresh";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { issueCounts, issueSparklines } from "@/lib/queries";
import { cn, compact, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Issues" };

const STATUSES = ["unresolved", "resolved", "muted", "all"] as const;
type Status = (typeof STATUSES)[number];

const SORTS = {
  recent: { label: "Last seen", order: desc(issue.lastSeen) },
  frequent: { label: "Events", order: desc(issue.count) },
  new: { label: "First seen", order: desc(issue.firstSeen) },
};

const levelColor = {
  fatal: "bg-down",
  error: "bg-primary",
  warning: "bg-late",
  info: "bg-muted-foreground/40",
};

export default async function Issues({
  params,
  searchParams,
}: {
  params: Promise<{ org: string; project: string }>;
  searchParams: Promise<{ status?: string; q?: string; sort?: string }>;
}) {
  const { org: orgSlug, project: projectSlug } = await params;
  const sp = await searchParams;
  const { project } = await requireProject(orgSlug, projectSlug);
  const status: Status = STATUSES.includes(sp.status as Status)
    ? (sp.status as Status)
    : "unresolved";
  const sortKey = (sp.sort && sp.sort in SORTS ? sp.sort : "recent") as keyof typeof SORTS;
  const q = sp.q?.trim() ?? "";

  const where: SQL[] = [eq(issue.projectId, project.id)];
  if (status !== "all") where.push(eq(issue.status, status));
  if (q) where.push(ilike(issue.title, `%${q.replace(/[%_]/g, "\\$&")}%`));
  const rows = await getDb()
    .select()
    .from(issue)
    .where(and(...where))
    .orderBy(SORTS[sortKey].order)
    .limit(100);
  const [counts, sparks] = await Promise.all([
    issueCounts(project.id),
    issueSparklines(rows.map((r) => r.id)),
  ]);
  const base = `/${orgSlug}/${projectSlug}/issues`;
  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams({ status, sort: sortKey, ...(q ? { q } : {}), ...over });
    return `${base}?${p}`;
  };

  return (
    <>
      <LiveRefresh />
      <PageHeader
        title="Issues"
        description={`Errors from ${project.name}, grouped by where they happen.`}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="bg-muted/60 flex max-w-full overflow-x-auto rounded-lg border p-0.5">
          {STATUSES.map((s) => (
            <Link
              key={s}
              href={href({ status: s })}
              className={cn(
                "rounded-md px-3 py-1 text-sm capitalize transition-colors",
                status === s
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
              <span className="text-muted-foreground ml-1.5 font-mono text-[11px]">
                {counts[s]}
              </span>
            </Link>
          ))}
        </div>
        <form action={base} className="relative min-w-56 flex-1">
          <input type="hidden" name="status" value={status} />
          <input type="hidden" name="sort" value={sortKey} />
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input name="q" defaultValue={q} placeholder="Search titles…" className="pl-9" />
        </form>
        <div className="text-muted-foreground flex items-center gap-1 text-sm">
          Sort
          {Object.entries(SORTS).map(([k, v]) => (
            <Link
              key={k}
              href={href({ sort: k })}
              className={cn(
                "rounded px-2 py-1",
                sortKey === k ? "text-foreground bg-accent font-medium" : "hover:text-foreground",
              )}
            >
              {v.label}
            </Link>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={Bug}
            title={
              q
                ? "No issues match"
                : status === "unresolved"
                  ? "Nothing is broken"
                  : `No ${status} issues`
            }
            action={
              counts.all === 0 ? (
                <Link
                  href={`/${orgSlug}/${projectSlug}/settings`}
                  className={buttonClass("outline")}
                >
                  Set up the SDK
                </Link>
              ) : undefined
            }
          >
            {counts.all === 0
              ? "Send your first error with the SDK and it shows up here within a second."
              : "Errors that happen again come back here by themselves."}
          </EmptyState>
        ) : (
          <IssueSelection ids={rows.map((r) => r.id)} org={orgSlug} project={projectSlug}>
            <IssueListHeader>
              <div className="grid flex-1 grid-cols-[1fr_7rem_5rem_6rem] gap-4 pr-5">
                <span>Issue</span>
                <span>24 hours</span>
                <span className="text-right">Events</span>
                <span className="text-right">Last seen</span>
              </div>
            </IssueListHeader>
            <ul className="divide-y">
              {rows.map((i) => {
                const sid = shortId(project.shortPrefix, i.shortNumber);
                const tags = i.lastTags;
                return (
                  <li
                    key={i.id}
                    className="hover:bg-accent/40 has-checked:bg-primary/5 relative flex transition-colors"
                  >
                    <span
                      className={cn(
                        "absolute inset-y-3 left-0 w-0.5 rounded-r",
                        levelColor[i.level],
                      )}
                    />
                    <div className="hidden w-12 shrink-0 items-center justify-center sm:flex">
                      <IssueCheckbox id={i.id} label={sid} />
                    </div>
                    <Link
                      href={`${base}/${sid}`}
                      className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_7rem_5rem_6rem] sm:gap-4 sm:pr-5 sm:pl-0"
                    >
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium">
                            <span className="text-foreground">{i.title.split(":")[0]}</span>
                            {i.title.includes(":") && (
                              <span className="text-muted-foreground font-normal">
                                :{i.title.slice(i.title.indexOf(":") + 1)}
                              </span>
                            )}
                          </span>
                          {i.regressedAt && i.status === "unresolved" && (
                            <Badge tone="late">Regressed</Badge>
                          )}
                          {Date.now() - i.firstSeen.getTime() < 86_400_000 && (
                            <Badge tone="primary">New</Badge>
                          )}
                          {i.status === "muted" && <Badge>Muted</Badge>}
                          {i.status === "resolved" && <Badge tone="up">Resolved</Badge>}
                        </div>
                        <div className="text-muted-foreground mt-1 flex items-center gap-2 text-xs">
                          <span className="shrink-0 font-mono whitespace-nowrap">{sid}</span>
                          {i.culprit && (
                            <span className="hidden truncate font-mono sm:inline">{i.culprit}</span>
                          )}
                          <span className="whitespace-nowrap sm:hidden">{timeAgo(i.lastSeen)}</span>
                          {tags.bot && <Badge tone="outline">bot: {tags.bot}</Badge>}
                          {tags.command && (
                            <Badge tone="outline" className="hidden sm:inline-flex">
                              {tags.command}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <Sparkline values={sparks.get(i.id) ?? []} className="hidden sm:block" />
                      <span className="text-right font-mono text-sm tabular-nums">
                        {compact(i.count)}
                      </span>
                      <span className="text-muted-foreground hidden text-right text-xs sm:block">
                        {timeAgo(i.lastSeen)}
                        <span className="block text-[11px] opacity-70">
                          first {timeAgo(i.firstSeen)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </IssueSelection>
        )}
      </Card>
    </>
  );
}
