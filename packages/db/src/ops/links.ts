/** Dashboard URLs used in alerts and API responses. */

export interface ProjectPath {
  orgSlug: string;
  projectSlug: string;
}

const trim = (url: string) => url.replace(/\/$/, "");

export const projectUrl = (appUrl: string, p: ProjectPath) =>
  `${trim(appUrl)}/${p.orgSlug}/${p.projectSlug}`;

export const issueUrl = (appUrl: string, p: ProjectPath, shortId: string) =>
  `${projectUrl(appUrl, p)}/issues/${shortId}`;

export const monitorUrl = (appUrl: string, p: ProjectPath, slug: string) =>
  `${projectUrl(appUrl, p)}/monitors/${slug}`;

export const shortId = (prefix: string, n: number) => `${prefix}-${n}`;
