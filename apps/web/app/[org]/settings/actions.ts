"use server";

import { apiToken as makeToken, randomString } from "@faultline/core";
import { apiToken, invitation, member, organization } from "@faultline/db";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/form-message";
import { canManage, requireOrg } from "@/lib/access";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { sha256 } from "@/lib/utils";

export type SecretState = (FormState & { secret?: string }) | undefined;

export async function renameOrg(orgSlug: string, _: FormState, form: FormData): Promise<FormState> {
  const { org, role } = await requireOrg(orgSlug);
  if (!canManage(role)) return { error: "Only admins can rename the organization." };
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 60) return { error: "Use 2 to 60 characters." };
  await getDb().update(organization).set({ name }).where(eq(organization.id, org.id));
  revalidatePath(`/${orgSlug}`, "layout");
  return { ok: "Saved." };
}

export async function createInvite(
  orgSlug: string,
  _: SecretState,
  form: FormData,
): Promise<SecretState> {
  const { org, role, session } = await requireOrg(orgSlug);
  if (!canManage(role)) return { error: "Only admins can invite people." };
  const inviteRole = form.get("role") === "admin" ? "admin" : "member";
  const token = randomString(32);
  await getDb()
    .insert(invitation)
    .values({
      organizationId: org.id,
      role: inviteRole,
      tokenHash: await sha256(token),
      createdBy: session.user.id,
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    });
  revalidatePath(`/${orgSlug}/settings`);
  return {
    ok: "Send this link. It works once, for seven days.",
    secret: `${appUrl()}/invite/${token}`,
  };
}

export async function createToken(
  orgSlug: string,
  _: SecretState,
  form: FormData,
): Promise<SecretState> {
  const { org, session } = await requireOrg(orgSlug);
  const name = String(form.get("name") ?? "")
    .trim()
    .slice(0, 60);
  if (!name) return { error: "Name the token after where it will live." };
  const token = makeToken();
  await getDb()
    .insert(apiToken)
    .values({
      organizationId: org.id,
      userId: session.user.id,
      name,
      tokenHash: await sha256(token),
      prefix: token.slice(0, 10),
      canWrite: form.get("canWrite") === "on",
    });
  revalidatePath(`/${orgSlug}/settings`);
  return { ok: "Copy it now: it is shown once.", secret: token };
}

export async function revokeToken(orgSlug: string, id: string) {
  const { org, role, session } = await requireOrg(orgSlug);
  const db = getDb();
  const [row] = await db
    .select()
    .from(apiToken)
    .where(and(eq(apiToken.id, id), eq(apiToken.organizationId, org.id)));
  if (!row || (row.userId !== session.user.id && !canManage(role))) return;
  await db.delete(apiToken).where(eq(apiToken.id, id));
  revalidatePath(`/${orgSlug}/settings`);
}

export async function removeMember(orgSlug: string, userId: string) {
  const { org, role, session } = await requireOrg(orgSlug);
  if (!canManage(role) && userId !== session.user.id) return;
  const db = getDb();
  const owners = await db
    .select()
    .from(member)
    .where(and(eq(member.organizationId, org.id), eq(member.role, "owner")));
  if (owners.length === 1 && owners[0]?.userId === userId) return;
  await db.delete(member).where(and(eq(member.organizationId, org.id), eq(member.userId, userId)));
  revalidatePath(`/${orgSlug}/settings`);
}
