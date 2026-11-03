import { issue, monitor } from "@faultline/db";
import { and, count, eq, inArray } from "drizzle-orm";
import type { ReactNode } from "react";
import { Sidebar } from "@/components/app-shell/sidebar";
import { memberships, orgProjects, requireOrg } from "@/lib/access";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function OrgLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ org: string }>;
}) {
  const { org: orgSlug } = await params;
  const { session, org } = await requireOrg(orgSlug);
  const [projects, orgs] = await Promise.all([orgProjects(org.id), memberships(session.user.id)]);
  const ids = projects.map((p) => p.id);
  const db = getDb();
  const [open, down] = ids.length
    ? await Promise.all([
        db
          .select({ projectId: issue.projectId, n: count() })
          .from(issue)
          .where(and(inArray(issue.projectId, ids), eq(issue.status, "unresolved")))
          .groupBy(issue.projectId),
        db
          .select({ projectId: monitor.projectId, n: count() })
          .from(monitor)
          .where(and(inArray(monitor.projectId, ids), eq(monitor.status, "down")))
          .groupBy(monitor.projectId),
      ])
    : [[], []];

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        org={{ slug: org.slug, name: org.name }}
        orgs={orgs.map((o) => ({ slug: o.org.slug, name: o.org.name }))}
        projects={projects.map((p) => ({
          slug: p.slug,
          name: p.name,
          openIssues: open.find((o) => o.projectId === p.id)?.n ?? 0,
          downMonitors: down.find((d) => d.projectId === p.id)?.n ?? 0,
        }))}
        user={{ name: session.user.name, email: session.user.email }}
      />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-4 pt-16 pb-8 md:px-8 md:pt-8">{children}</div>
      </main>
    </div>
  );
}
