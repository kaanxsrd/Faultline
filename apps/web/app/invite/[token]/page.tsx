import { invitation, member, organization } from "@faultline/db";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { sha256 } from "@/lib/utils";

export const metadata: Metadata = { title: "Join organization" };
export const dynamic = "force-dynamic";

async function findInvite(token: string) {
  const [row] = await getDb()
    .select({ invite: invitation, org: organization })
    .from(invitation)
    .innerJoin(organization, eq(organization.id, invitation.organizationId))
    .where(
      and(
        eq(invitation.tokenHash, await sha256(token)),
        isNull(invitation.acceptedAt),
        gt(invitation.expiresAt, new Date()),
      ),
    );
  return row ?? null;
}

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await requireSession(`/invite/${token}`);
  const found = await findInvite(token);

  async function accept() {
    "use server";
    const s = await requireSession(`/invite/${token}`);
    const row = await findInvite(token);
    if (!row) redirect("/dashboard");
    await getDb().transaction(async (tx) => {
      await tx
        .insert(member)
        .values({ organizationId: row.org.id, userId: s.user.id, role: row.invite.role })
        .onConflictDoNothing();
      await tx
        .update(invitation)
        .set({ acceptedAt: new Date() })
        .where(eq(invitation.id, row.invite.id));
    });
    redirect(`/${row.org.slug}`);
  }

  return (
    <div className="bg-grid flex min-h-dvh flex-col items-center justify-center px-4">
      <Link href="/" className="mb-8">
        <Logo className="text-lg" />
      </Link>
      <div className="bg-card w-full max-w-sm rounded-2xl border p-7 text-center shadow-xl shadow-black/5">
        {found ? (
          <form action={accept} className="grid gap-4">
            <h1 className="text-lg font-semibold">Join {found.org.name}</h1>
            <p className="text-muted-foreground text-sm">
              You are signed in as {session.user.email}. You will join as{" "}
              {found.invite.role === "admin" ? "an admin" : "a member"}.
            </p>
            <SubmitButton className="w-full">Accept invitation</SubmitButton>
          </form>
        ) : (
          <div className="grid gap-2">
            <h1 className="text-lg font-semibold">This invite has expired</h1>
            <p className="text-muted-foreground text-sm">
              Ask for a new link, or go to your dashboard.
            </p>
            <Link href="/dashboard" className="text-primary text-sm font-medium hover:underline">
              Open dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
