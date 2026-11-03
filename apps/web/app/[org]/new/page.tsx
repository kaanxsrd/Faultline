import { projectKey, SLUG_RE, slugify } from "@faultline/core";
import { project } from "@faultline/db";
import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import type { FormState } from "@/components/form-message";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { requireOrg } from "@/lib/access";
import { getDb } from "@/lib/db";
import { shortPrefixFor } from "@/lib/slugs";

export const metadata: Metadata = { title: "New project" };

export default async function NewProject({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = await params;
  await requireOrg(orgSlug);

  async function create(_: FormState, form: FormData): Promise<FormState> {
    "use server";
    const { org } = await requireOrg(orgSlug);
    const name = String(form.get("name") ?? "").trim();
    if (name.length < 2) return { error: "Name the project." };
    const slug = slugify(name);
    if (!SLUG_RE.test(slug)) return { error: "Use letters or numbers in the name." };
    const db = getDb();
    const [taken] = await db
      .select({ id: project.id })
      .from(project)
      .where(and(eq(project.organizationId, org.id), eq(project.slug, slug)));
    if (taken) return { error: `A project called ${slug} already exists.` };
    await db.insert(project).values({
      organizationId: org.id,
      slug,
      name,
      shortPrefix: shortPrefixFor(name),
      ingestKey: projectKey(),
    });
    redirect(`/${orgSlug}/${slug}/settings?welcome=1`);
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title="New project"
        description="Each project has its own DSN, issues, monitors, alerts and status page."
      />
      <Card>
        <CardBody className="py-6">
          <ActionForm action={create} submit="Create project">
            <Field label="Name" htmlFor="name">
              <Input id="name" name="name" placeholder="Website" required maxLength={60} />
            </Field>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
