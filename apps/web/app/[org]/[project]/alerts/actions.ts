"use server";

import { ALERT_KINDS, webhookSecret } from "@faultline/core";
import { alertChannel } from "@faultline/db";
import { enqueueTest, projectUrl } from "@faultline/db/ops";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/form-message";
import { requireProject } from "@/lib/access";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";

const DISCORD = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

const input = z.object({
  name: z.string().trim().min(1, "Name the channel.").max(60),
  type: z.enum(["discord", "webhook"]),
  url: z.url("Enter a full URL."),
  kinds: z
    .array(z.enum(ALERT_KINDS.map((k) => k.kind) as [string, ...string[]]))
    .min(1, "Pick at least one alert."),
});

export async function createChannel(
  orgSlug: string,
  projectSlug: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { project } = await requireProject(orgSlug, projectSlug);
  const parsed = input.safeParse({
    name: form.get("name"),
    type: form.get("type"),
    url: String(form.get("url") ?? "").trim(),
    kinds: form.getAll("kinds"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { type, url } = parsed.data;
  if (type === "discord" && !DISCORD.test(url)) {
    return {
      error: "That is not a Discord webhook URL (Channel settings → Integrations → Webhooks).",
    };
  }
  const local = appUrl().startsWith("http://");
  if (!url.startsWith("https://") && !local) return { error: "Alert URLs must use https://." };
  await getDb()
    .insert(alertChannel)
    .values({
      projectId: project.id,
      name: parsed.data.name,
      type,
      url,
      secret: type === "webhook" ? webhookSecret() : null,
      kinds: parsed.data.kinds,
    });
  revalidatePath(`/${orgSlug}/${projectSlug}/alerts`);
  return { ok: "Channel added. Send a test to check it." };
}

async function channelFor(orgSlug: string, projectSlug: string, id: string) {
  const { project } = await requireProject(orgSlug, projectSlug);
  const [row] = await getDb()
    .select()
    .from(alertChannel)
    .where(and(eq(alertChannel.id, id), eq(alertChannel.projectId, project.id)));
  return row ? { project, channel: row } : null;
}

export async function testChannel(orgSlug: string, projectSlug: string, id: string) {
  const found = await channelFor(orgSlug, projectSlug, id);
  if (!found) return;
  const p = found.project;
  await enqueueTest(getDb(), id, {
    kind: "test",
    project: {
      id: p.id,
      slug: p.slug,
      name: p.name,
      url: projectUrl(appUrl(), { orgSlug, projectSlug }),
    },
  });
  revalidatePath(`/${orgSlug}/${projectSlug}/alerts`);
}

export async function toggleChannel(
  orgSlug: string,
  projectSlug: string,
  id: string,
  enabled: boolean,
) {
  const found = await channelFor(orgSlug, projectSlug, id);
  if (!found) return;
  await getDb().update(alertChannel).set({ enabled }).where(eq(alertChannel.id, id));
  revalidatePath(`/${orgSlug}/${projectSlug}/alerts`);
}

export async function deleteChannel(orgSlug: string, projectSlug: string, id: string) {
  const found = await channelFor(orgSlug, projectSlug, id);
  if (!found) return;
  await getDb().delete(alertChannel).where(eq(alertChannel.id, id));
  revalidatePath(`/${orgSlug}/${projectSlug}/alerts`);
}
