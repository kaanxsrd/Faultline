"use server";

import { revalidatePath } from "next/cache";
import { requireProject } from "@/lib/access";
import {
  bulkIssueStatusInput,
  issueStatusInput,
  setIssueStatus,
  setIssuesStatus,
} from "@/lib/issues";

type Status = "unresolved" | "resolved" | "muted";

// Server actions are public endpoints: validate what the browser sends, like the REST API does.

export async function updateIssueStatus(
  orgSlug: string,
  projectSlug: string,
  issueId: string,
  status: Status,
  mutedForSeconds?: number,
) {
  const { project } = await requireProject(orgSlug, projectSlug);
  const input = issueStatusInput.parse({ status, ...(mutedForSeconds ? { mutedForSeconds } : {}) });
  await setIssueStatus(project.id, issueId, input);
  revalidatePath(`/${orgSlug}/${projectSlug}`, "layout");
}

/** Resolve, mute or reopen several issues from the list. Returns how many changed. */
export async function updateIssuesStatus(
  orgSlug: string,
  projectSlug: string,
  ids: string[],
  status: Status,
  mutedForSeconds?: number,
): Promise<number> {
  const { project } = await requireProject(orgSlug, projectSlug);
  const input = bulkIssueStatusInput.parse({
    ids,
    status,
    ...(mutedForSeconds ? { mutedForSeconds } : {}),
  });
  const changed = await setIssuesStatus(project.id, input);
  revalidatePath(`/${orgSlug}/${projectSlug}`, "layout");
  return changed;
}
