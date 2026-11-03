"use server";

import { SLUG_RE } from "@faultline/core";
import { project, statusNotice } from "@faultline/db";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/form-message";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";

export async function saveStatusPage(
  orgSlug: string,
  projectSlug: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { project: p } = await requireProject(orgSlug, projectSlug);
  const slug = String(form.get("statusSlug") ?? "")
    .trim()
    .toLowerCase();
  if (!SLUG_RE.test(slug))
    return { error: "The address uses lowercase letters, numbers and dashes." };
  const db = getDb();
  const [taken] = await db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.statusSlug, slug), ne(project.id, p.id)));
  if (taken) return { error: `/status/${slug} is taken.` };
  await db
    .update(project)
    .set({
      statusEnabled: form.get("statusEnabled") === "on",
      statusSlug: slug,
      statusTitle:
        String(form.get("statusTitle") ?? "")
          .trim()
          .slice(0, 80) || null,
      statusDescription:
        String(form.get("statusDescription") ?? "")
          .trim()
          .slice(0, 300) || null,
    })
    .where(eq(project.id, p.id));
  revalidatePath(`/${orgSlug}/${projectSlug}/status-page`);
  revalidatePath(`/status/${slug}`);
  return { ok: "Saved." };
}

const notice = z.object({
  title: z.string().trim().min(3, "Give the notice a title.").max(120),
  body: z.string().trim().max(2000),
  severity: z.enum(["info", "maintenance", "degraded", "outage"]),
});

export async function postNotice(
  orgSlug: string,
  projectSlug: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { project: p } = await requireProject(orgSlug, projectSlug);
  const parsed = notice.safeParse({
    title: form.get("title"),
    body: form.get("body") ?? "",
    severity: form.get("severity"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  await getDb()
    .insert(statusNotice)
    .values({ projectId: p.id, ...parsed.data });
  revalidatePath(`/${orgSlug}/${projectSlug}/status-page`);
  return { ok: "Posted." };
}

export async function resolveNotice(orgSlug: string, projectSlug: string, id: string) {
  const { project: p } = await requireProject(orgSlug, projectSlug);
  await getDb()
    .update(statusNotice)
    .set({ resolvedAt: new Date() })
    .where(and(eq(statusNotice.id, id), eq(statusNotice.projectId, p.id)));
  revalidatePath(`/${orgSlug}/${projectSlug}/status-page`);
}
