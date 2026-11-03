import type { EventPayload, Frame } from "@vantedev/faultline-sdk";

/**
 * Grouping. Two events belong to the same issue when they have the same
 * fingerprint. In order of preference:
 *
 * 1. An explicit `fingerprint` from the SDK (`{{default}}` expands to the computed one).
 * 2. The exception type plus the innermost in-app frames, by file and function,
 *    never by line: the same bug stays one issue after you add a line above it.
 * 3. The exception type plus the message with numbers, ids and quoted values masked.
 */

const IN_APP_FRAMES = 5;

/** Masks the parts of a message that change between occurrences of the same bug. */
export function normalizeMessage(message: string): string {
  return message
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<uuid>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hex>")
    .replace(/\b\d{15,20}\b/g, "<snowflake>")
    .replace(/(["'`]).{1,200}?\1/g, "<str>")
    .replace(/\d+(\.\d+)?/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

/** Drops hashes that bundlers and deploys add to file names. */
function stableFile(file: string): string {
  return file.replace(/\?.*$/, "").replace(/[.-][0-9a-f]{8,}(?=\.\w+$)/, "");
}

function frameKey(f: Frame): string {
  return `${stableFile(f.file ?? "?")}:${f.function ?? "?"}`;
}

export function computeParts(event: EventPayload): string[] {
  const ex = event.exception;
  if (ex) {
    const inApp = ex.frames.filter((f) => f.inApp && f.file);
    if (inApp.length) return [ex.type, ...inApp.slice(-IN_APP_FRAMES).map(frameKey)];
    return [ex.type, normalizeMessage(ex.value)];
  }
  return ["message", event.level, normalizeMessage(event.message ?? "")];
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function fingerprint(event: EventPayload): Promise<string> {
  const computed = computeParts(event);
  const parts = event.fingerprint?.length
    ? event.fingerprint.flatMap((p) => (p === "{{default}}" ? computed : [p]))
    : computed;
  return (await sha256Hex(parts.join("\n"))).slice(0, 32);
}

/** The headline shown in the issue list. */
export function issueTitle(event: EventPayload): string {
  const ex = event.exception;
  if (ex) return `${ex.type}: ${ex.value || "(no message)"}`.slice(0, 300);
  return (event.message ?? "(empty message)").split("\n")[0]?.slice(0, 300) ?? "";
}

/** Where it happened: the innermost in-app frame, `function (file:line)`. */
export function culprit(event: EventPayload): string | null {
  const frames = event.exception?.frames ?? [];
  const f = [...frames].reverse().find((x) => x.inApp) ?? frames.at(-1);
  if (!f?.file) return event.tags?.command ? `command ${event.tags.command}` : null;
  const where = f.line ? `${f.file}:${f.line}` : f.file;
  return (f.function ? `${f.function} (${where})` : where).slice(0, 300);
}
