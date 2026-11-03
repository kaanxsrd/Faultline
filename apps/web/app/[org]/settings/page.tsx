import { apiToken, member, user } from "@faultline/db";
import { asc, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { InviteForm, RemoveMember, RevokeToken, TokenForm } from "@/components/org-forms";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { canManage, requireOrg } from "@/lib/access";
import { getDb } from "@/lib/db";
import { timeAgo } from "@/lib/utils";
import { renameOrg } from "./actions";

export const metadata: Metadata = { title: "Organization" };

export default async function OrgSettings({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = await params;
  const { org, role, session } = await requireOrg(orgSlug);
  const db = getDb();
  const [members, tokens] = await Promise.all([
    db
      .select({
        userId: member.userId,
        role: member.role,
        name: user.name,
        email: user.email,
        since: member.createdAt,
      })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.organizationId, org.id))
      .orderBy(asc(member.createdAt)),
    db
      .select({ t: apiToken, owner: user.name })
      .from(apiToken)
      .innerJoin(user, eq(user.id, apiToken.userId))
      .where(eq(apiToken.organizationId, org.id))
      .orderBy(desc(apiToken.createdAt)),
  ]);
  const admin = canManage(role);

  return (
    <>
      <PageHeader
        title="Organization"
        description={`Members, API tokens and settings for ${org.name}.`}
      />
      <div className="grid gap-6">
        <Card>
          <CardHeader
            title="Members"
            description={admin ? "Invite links work once and expire after seven days." : undefined}
          />
          <ul className="divide-y">
            {members.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 px-5 py-3">
                <div className="bg-muted flex size-8 items-center justify-center rounded-full text-xs font-semibold">
                  {m.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {m.name}{" "}
                    {m.userId === session.user.id && (
                      <span className="text-muted-foreground font-normal">(you)</span>
                    )}
                  </div>
                  <div className="text-muted-foreground text-xs">{m.email}</div>
                </div>
                <Badge tone={m.role === "owner" ? "primary" : "outline"}>{m.role}</Badge>
                {(admin || m.userId === session.user.id) && m.role !== "owner" && (
                  <RemoveMember org={orgSlug} userId={m.userId} />
                )}
              </li>
            ))}
          </ul>
          {admin && (
            <CardBody className="bg-muted/20 border-t">
              <InviteForm org={orgSlug} />
            </CardBody>
          )}
        </Card>

        <Card>
          <CardHeader
            title="API tokens"
            description="For the REST API and the CLI. Read-only by default; a write token can resolve and mute issues and manage monitors."
          />
          {tokens.length > 0 && (
            <ul className="divide-y">
              {tokens.map(({ t, owner }) => (
                <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {t.name}
                      <Badge tone="outline">{t.canWrite ? "read + write" : "read"}</Badge>
                    </div>
                    <div className="text-muted-foreground font-mono text-xs">
                      {t.prefix}… · {owner} · used {timeAgo(t.lastUsedAt)}
                    </div>
                  </div>
                  <RevokeToken org={orgSlug} id={t.id} />
                </li>
              ))}
            </ul>
          )}
          <CardBody className="bg-muted/20 border-t">
            <TokenForm org={orgSlug} />
          </CardBody>
        </Card>

        {admin && (
          <Card>
            <CardHeader title="General" />
            <CardBody>
              <ActionForm action={renameOrg.bind(null, orgSlug)} submit="Save">
                <Input
                  name="name"
                  defaultValue={org.name}
                  className="max-w-sm"
                  aria-label="Organization name"
                />
              </ActionForm>
            </CardBody>
          </Card>
        )}
      </div>
    </>
  );
}
