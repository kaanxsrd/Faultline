"use server";

import { revalidatePath } from "next/cache";
import { requireProject } from "@/lib/access";
import { setIssueStatus } from "@/lib/issues";

export async function updateIssueStatus(
  orgSlug: string,
  projectSlug: string,
  issueId: string,
  status: "unresolved" | "resolved" | "muted",
  mutedForSeconds?: number,
) {
  const { project } = await requireProject(orgSlug, projectSlug);
  await setIssueStatus(project.id, issueId, {
    status,
    ...(mutedForSeconds ? { mutedForSeconds } : {}),
  });
  revalidatePath(`/${orgSlug}/${projectSlug}`, "layout");
}
