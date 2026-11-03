import { ingestEvents, projectByIngestKey } from "@faultline/db/ops";
import { getDb } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_BODY = 1_000_000;
const EVENTS_PER_MINUTE = 1_000;

// The key is ingest-only, so browsers may send events from any origin.
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-faultline-key",
  "access-control-max-age": "86400",
};

const reply = (status: number, body: unknown, extra?: Record<string, string>) =>
  Response.json(body, { status, headers: { ...cors, ...extra } });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

/** `POST /api/v1/ingest` with `{ events: [...] }` or a single event object. */
export async function POST(req: Request) {
  const key = req.headers.get("x-faultline-key") ?? new URL(req.url).searchParams.get("key") ?? "";
  if (!key.startsWith("flp_")) {
    return reply(401, {
      error: { code: "unauthorized", message: "Send the project key in x-faultline-key." },
    });
  }
  const text = await req.text();
  if (text.length > MAX_BODY) {
    return reply(413, { error: { code: "too_large", message: "Batches are limited to 1 MB." } });
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: { code: "invalid_json", message: "The body is not valid JSON." } });
  }
  const events =
    body && typeof body === "object" && Array.isArray((body as { events?: unknown }).events)
      ? (body as { events: unknown[] }).events
      : [body];
  if (events.length > 50) {
    return reply(400, {
      error: { code: "too_many", message: "Send at most 50 events per request." },
    });
  }

  const db = getDb();
  const project = await projectByIngestKey(db, key);
  if (!project)
    return reply(401, { error: { code: "unauthorized", message: "Unknown project key." } });

  const limit = rateLimit(`ingest:${project.id}`, EVENTS_PER_MINUTE, 60_000, events.length);
  if (!limit.ok) {
    return reply(
      429,
      { error: { code: "rate_limited", message: "Too many events this minute." } },
      { "retry-after": String(limit.retryAfter) },
    );
  }
  const result = await ingestEvents(db, project, events, appUrl());
  return reply(202, result);
}
