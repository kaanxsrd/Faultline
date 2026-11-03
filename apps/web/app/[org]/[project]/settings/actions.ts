"use server";

import { projectKey } from "@faultline/core";
import { project } from "@faultline/db";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/form-message";
import { canManage, requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";

const input = z.object({
  name: z.string().trim().min(2).max(60),
  shortPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{0,9}$/, "The prefix is 1-10 letters or digits, starting with a letter."),
  retentionDays: z.coerce.number().int().min(1).max(365),
});

export async function saveProject(
  orgSlug: string,
  projectSlug: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { project: p } = await requireProject(orgSlug, projectSlug);
  const parsed = input.safeParse({
    name: form.get("name"),
    shortPrefix: form.get("shortPrefix"),
    retentionDays: form.get("retentionDays"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  await getDb()
    .update(project)
    .set({ ...parsed.data, autoCreateMonitors: form.get("autoCreateMonitors") === "on" })
    .where(eq(project.id, p.id));
  revalidatePath(`/${orgSlug}`, "layout");
  return { ok: "Saved." };
}

export async function rotateKey(
  orgSlug: string,
  projectSlug: string,
  _: FormState,
): Promise<FormState> {
  const { project: p, role } = await requireProject(orgSlug, projectSlug);
  if (!canManage(role)) return { error: "Only admins can rotate the key." };
  await getDb().update(project).set({ ingestKey: projectKey() }).where(eq(project.id, p.id));
  revalidatePath(`/${orgSlug}/${projectSlug}/settings`);
  return { ok: "New key issued. Update FAULTLINE_DSN everywhere; the old key stopped working." };
}

export async function deleteProject(
  orgSlug: string,
  projectSlug: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { project: p, role } = await requireProject(orgSlug, projectSlug);
  if (!canManage(role)) return { error: "Only admins can delete projects." };
  if (form.get("confirm") !== p.slug) return { error: `Type ${p.slug} to confirm.` };
  await getDb().delete(project).where(eq(project.id, p.id));
  revalidatePath(`/${orgSlug}`, "layout");
  redirect(`/${orgSlug}`);
}
