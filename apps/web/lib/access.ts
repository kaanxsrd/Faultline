import "server-only";
import { member, organization, project } from "@faultline/db";
import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import { requireSession } from "./session";

export type Role = "owner" | "admin" | "member";

export const canManage = (role: Role) => role === "owner" || role === "admin";

export const memberships = cache(async (userId: string) =>
  getDb()
    .select({ org: organization, role: member.role })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, userId))
    .orderBy(asc(organization.createdAt)),
);

/** The signed-in member of an organization, or a 404 for everyone else. */
export const requireOrg = cache(async (orgSlug: string) => {
  const session = await requireSession(`/${orgSlug}`);
  const [row] = await getDb()
    .select({ org: organization, role: member.role })
    .from(organization)
    .innerJoin(
      member,
      and(eq(member.organizationId, organization.id), eq(member.userId, session.user.id)),
    )
    .where(eq(organization.slug, orgSlug));
  if (!row) notFound();
  return { session, org: row.org, role: row.role as Role };
});

export const orgProjects = cache(async (orgId: string) =>
  getDb()
    .select()
    .from(project)
    .where(eq(project.organizationId, orgId))
    .orderBy(asc(project.name)),
);

export const requireProject = cache(async (orgSlug: string, projectSlug: string) => {
  const ctx = await requireOrg(orgSlug);
  const [proj] = await getDb()
    .select()
    .from(project)
    .where(and(eq(project.organizationId, ctx.org.id), eq(project.slug, projectSlug)));
  if (!proj) notFound();
  return { ...ctx, project: proj };
});
