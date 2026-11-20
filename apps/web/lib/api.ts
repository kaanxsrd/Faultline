import "server-only";
import { apiToken, organization, project } from "@faultline/db";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { limits } from "./rate-limit";
import { sha256 } from "./utils";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  Response.json(data, { status, ...(headers ? { headers } : {}) });

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return json({ error: { code: err.code, message: err.message } }, err.status);
  }
  console.error(err);
  return json({ error: { code: "internal", message: "Something went wrong on our side." } }, 500);
}

export interface ApiContext {
  tokenId: string;
  orgId: string;
  orgSlug: string;
  canWrite: boolean;
}

/** Authenticates `Authorization: Bearer fla_…`. */
export async function authenticate(req: Request, write = false): Promise<ApiContext> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token.startsWith("fla_"))
    throw new ApiError(401, "unauthorized", "Send an API token: Authorization: Bearer fla_…");
  const db = getDb();
  const [row] = await db
    .select({
      id: apiToken.id,
      orgId: apiToken.organizationId,
      canWrite: apiToken.canWrite,
      orgSlug: organization.slug,
    })
    .from(apiToken)
    .innerJoin(organization, eq(organization.id, apiToken.organizationId))
    .where(eq(apiToken.tokenHash, await sha256(token)));
  if (!row) throw new ApiError(401, "unauthorized", "This API token is invalid or was revoked.");
  const limit = await limits().api.check(row.id);
  if (!limit.allowed) {
    const seconds = Math.ceil(limit.retryAfterMs / 1000);
    throw new ApiError(429, "rate_limited", `Too many requests. Retry in ${seconds}s.`);
  }
  if (write && !row.canWrite) throw new ApiError(403, "forbidden", "This token is read-only.");
  // Last-used is informational; never block a request on it.
  void db
    .update(apiToken)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiToken.id, row.id))
    .catch(() => {});
  return { tokenId: row.id, orgId: row.orgId, orgSlug: row.orgSlug, canWrite: row.canWrite };
}

export async function apiProject(ctx: ApiContext, slug: string) {
  const [proj] = await getDb()
    .select()
    .from(project)
    .where(and(eq(project.organizationId, ctx.orgId), eq(project.slug, slug)));
  if (!proj) throw new ApiError(404, "not_found", `No project "${slug}" in this organization.`);
  return proj;
}

export async function readJson(req: Request, maxBytes = 64_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes)
    throw new ApiError(413, "too_large", "The request body is too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "The body is not valid JSON.");
  }
}
