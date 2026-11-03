"use server";

import { projectKey, slugify } from "@faultline/core";
import { member, organization, project } from "@faultline/db";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/form-message";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { RESERVED_SLUGS, shortPrefixFor } from "@/lib/slugs";

const input = z.object({
  orgName: z.string().trim().min(2, "Name the organization.").max(60),
  projectName: z.string().trim().min(2, "Name the first project.").max(60),
});

async function uniqueOrgSlug(name: string) {
  const db = getDb();
  const base = slugify(name, 30);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 && !RESERVED_SLUGS.has(base) ? base : `${base}-${i + 1}`;
    const [taken] = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, slug));
    if (!taken) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createOrganization(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireSession("/onboarding");
  const parsed = input.safeParse({
    orgName: form.get("orgName"),
    projectName: form.get("projectName"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const slug = await uniqueOrgSlug(parsed.data.orgName);
  const projectSlug = slugify(parsed.data.projectName);
  await getDb().transaction(async (tx) => {
    const [org] = await tx
      .insert(organization)
      .values({ slug, name: parsed.data.orgName })
      .returning();
    if (!org) throw new Error("organization insert failed");
    await tx
      .insert(member)
      .values({ organizationId: org.id, userId: session.user.id, role: "owner" });
    await tx.insert(project).values({
      organizationId: org.id,
      slug: projectSlug,
      name: parsed.data.projectName,
      shortPrefix: shortPrefixFor(parsed.data.projectName),
      ingestKey: projectKey(),
    });
  });
  redirect(`/${slug}/${projectSlug}/settings?welcome=1`);
}
