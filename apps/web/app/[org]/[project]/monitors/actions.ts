"use server";

import { slugify } from "@faultline/core";
import { monitor } from "@faultline/db";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/form-message";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { MonitorInputError, monitorInput, upsertMonitor } from "@/lib/monitors";

const UNITS: Record<string, number> = { minutes: 60, hours: 3600, days: 86_400 };

export async function saveMonitor(
  orgSlug: string,
  projectSlug: string,
  existingSlug: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { project } = await requireProject(orgSlug, projectSlug);
  const name = String(form.get("name") ?? "");
  const slug = existingSlug ?? (String(form.get("slug") ?? "").trim() || slugify(name));
  const kind = form.get("scheduleKind") === "cron" ? "cron" : "interval";
  const every = Number(form.get("every"));
  const unit = UNITS[String(form.get("unit"))] ?? 60;
  const graceMinutes = Number(form.get("graceMinutes") ?? 5);
  const maxRuntime = String(form.get("maxRuntimeMinutes") ?? "").trim();
  const parsed = monitorInput.safeParse({
    name,
    scheduleKind: kind,
    intervalSeconds: kind === "interval" ? Math.round(every * unit) : undefined,
    cron: kind === "cron" ? String(form.get("cron") ?? "") : undefined,
    timezone: String(form.get("timezone") || "UTC"),
    graceSeconds: Math.round(graceMinutes * 60),
    maxRuntimeSeconds: maxRuntime ? Math.round(Number(maxRuntime) * 60) : null,
    isPublic: form.get("isPublic") === "on",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `${issue?.path.join(".")}: ${issue?.message}` };
  }
  if (!existingSlug) {
    const [taken] = await getDb()
      .select({ id: monitor.id })
      .from(monitor)
      .where(and(eq(monitor.projectId, project.id), eq(monitor.slug, slug)));
    if (taken) return { error: `A monitor called "${slug}" already exists.` };
  }
  try {
    await upsertMonitor(project.id, slug, parsed.data);
  } catch (err) {
    if (err instanceof MonitorInputError) return { error: err.message };
    throw err;
  }
  revalidatePath(`/${orgSlug}/${projectSlug}`, "layout");
  if (!existingSlug) redirect(`/${orgSlug}/${projectSlug}/monitors/${slug}`);
  return { ok: "Saved." };
}

export async function setPaused(
  orgSlug: string,
  projectSlug: string,
  slug: string,
  paused: boolean,
) {
  const { project } = await requireProject(orgSlug, projectSlug);
  const [m] = await getDb()
    .select()
    .from(monitor)
    .where(and(eq(monitor.projectId, project.id), eq(monitor.slug, slug)));
  if (!m) return;
  await upsertMonitor(project.id, slug, {
    name: m.name,
    scheduleKind: m.scheduleKind,
    intervalSeconds: m.intervalSeconds ?? undefined,
    cron: m.cron ?? undefined,
    timezone: m.timezone,
    graceSeconds: m.graceSeconds,
    maxRuntimeSeconds: m.maxRuntimeSeconds,
    isPublic: m.isPublic,
    paused,
  });
  revalidatePath(`/${orgSlug}/${projectSlug}`, "layout");
}

export async function deleteMonitor(orgSlug: string, projectSlug: string, slug: string) {
  const { project } = await requireProject(orgSlug, projectSlug);
  await getDb()
    .delete(monitor)
    .where(and(eq(monitor.projectId, project.id), eq(monitor.slug, slug)));
  revalidatePath(`/${orgSlug}/${projectSlug}`, "layout");
  redirect(`/${orgSlug}/${projectSlug}/monitors`);
}
