import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { CodeBlock } from "@/components/code-block";
import { CopyField } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input } from "@/components/ui/input";
import { requireProject } from "@/lib/access";
import { dsnFor } from "@/lib/dsn";
import { appUrl } from "@/lib/env";
import { deleteProject, rotateKey, saveProject } from "./actions";

export const metadata: Metadata = { title: "Project settings" };

export default async function ProjectSettings({
  params,
  searchParams,
}: {
  params: Promise<{ org: string; project: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { org: orgSlug, project: projectSlug } = await params;
  const { welcome } = await searchParams;
  const { project } = await requireProject(orgSlug, projectSlug);
  const dsn = dsnFor(project.ingestKey);

  return (
    <>
      <PageHeader
        title={welcome ? `${project.name} is ready` : "Project settings"}
        description={
          welcome
            ? "Paste the DSN into your app and send a test error. It shows up under Issues within a second."
            : undefined
        }
      />
      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardHeader
            title="Connect your app"
            description="The DSN can send events and pings, nothing else: it is safe in a bot's environment."
          />
          <CardBody className="grid grid-cols-1 gap-4 py-5">
            <Field label="DSN">
              <CopyField value={dsn} />
            </Field>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <CodeBlock
                title="install"
                code={"bun add @vantedev/faultline-sdk\n# or: npm install @vantedev/faultline-sdk"}
              />
              <CodeBlock title=".env" code={`FAULTLINE_DSN=${dsn}`} />
            </div>
            <CodeBlock
              title="index.ts"
              code={`import { init } from "@vantedev/faultline-sdk";

const faultline = init({
  dsn: process.env.FAULTLINE_DSN,
  release: process.env.GIT_SHA,
  tags: { bot: "mainframe" },
});

// Uncaught errors and unhandled rejections are reported already. Anywhere else:
try {
  await command.execute(ctx);
} catch (err) {
  faultline.capture(err, { tags: { command: command.name, guild: ctx.guild.id } });
}`}
            />
            <Field
              label="Heartbeats by slug"
              hint="Pinging an unknown slug creates the monitor when auto-create is on."
            >
              <CopyField value={`${appUrl()}/hb/${project.ingestKey}/<monitor-slug>`} />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="General" />
          <CardBody className="py-5">
            <ActionForm action={saveProject.bind(null, orgSlug, projectSlug)} submit="Save">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Name" htmlFor="name">
                  <Input id="name" name="name" defaultValue={project.name} required />
                </Field>
                <Field
                  label="Issue prefix"
                  htmlFor="shortPrefix"
                  hint={`Issues read ${project.shortPrefix}-12.`}
                >
                  <Input
                    id="shortPrefix"
                    name="shortPrefix"
                    defaultValue={project.shortPrefix}
                    className="font-mono uppercase"
                  />
                </Field>
                <Field
                  label="Keep events (days)"
                  htmlFor="retentionDays"
                  hint="Issues and counts stay; raw events are deleted."
                >
                  <Input
                    id="retentionDays"
                    name="retentionDays"
                    type="number"
                    min={1}
                    max={365}
                    defaultValue={project.retentionDays}
                  />
                </Field>
              </div>
              <Checkbox
                name="autoCreateMonitors"
                defaultChecked={project.autoCreateMonitors}
                label="Create monitors on first ping"
                hint="A ping to an unknown slug creates an hourly monitor with five minutes of grace."
              />
            </ActionForm>
          </CardBody>
        </Card>

        <Card className="border-destructive/30">
          <CardHeader title="Danger zone" />
          <CardBody className="grid gap-6 py-5 sm:grid-cols-2">
            <ActionForm
              action={rotateKey.bind(null, orgSlug, projectSlug)}
              submit="Rotate key"
              variant="outline"
            >
              <p className="text-muted-foreground text-sm">
                Issue a new DSN. The current one stops working immediately.
              </p>
            </ActionForm>
            <ActionForm
              action={deleteProject.bind(null, orgSlug, projectSlug)}
              submit="Delete project"
              variant="destructive"
            >
              <Field
                label={`Type ${project.slug} to delete every issue, event and monitor.`}
                htmlFor="confirm"
              >
                <Input id="confirm" name="confirm" autoComplete="off" />
              </Field>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
