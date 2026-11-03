import type { Metadata } from "next";
import { MonitorForm } from "@/components/monitor/monitor-form";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requireProject } from "@/lib/access";
import { saveMonitor } from "../actions";

export const metadata: Metadata = { title: "New monitor" };

export default async function NewMonitor({
  params,
}: {
  params: Promise<{ org: string; project: string }>;
}) {
  const { org, project } = await params;
  await requireProject(org, project);
  return (
    <div className="max-w-2xl">
      <PageHeader
        title="New monitor"
        description="Tell Faultline when a job should run; it tells you when it did not."
      />
      <Card>
        <CardBody className="py-6">
          <MonitorForm action={saveMonitor.bind(null, org, project, null)} isNew />
        </CardBody>
      </Card>
    </div>
  );
}
