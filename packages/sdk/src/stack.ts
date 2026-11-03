import type { ExceptionInfo, Frame } from "./types";

// "    at fn (file:line:col)", "    at async fn (file:line:col)", "    at file:line:col",
// "    at new Foo (file:line:col)". Bun and Node both print V8-style stacks.
const V8_FRAME = /^\s*at (?:(?:async )?(.+?) \()?(.+?)(?::(\d+))?(?::(\d+))?\)?$/;
// Firefox and Safari: "fn@file:line:col".
const GECKO_FRAME = /^\s*(.*?)@(.+?)(?::(\d+))?(?::(\d+))?$/;

const MAX_FRAMES = 50;

/** Strips `file://` and the project root so paths stay stable across machines and deploys. */
export function normalizePath(file: string, root?: string): string {
  let out = file.startsWith("file://") ? decodeURIComponent(file.slice(7)) : file;
  out = out.replace(/\\/g, "/");
  if (root) {
    const r = root.replace(/\\/g, "/").replace(/\/$/, "");
    if (out.startsWith(`${r}/`)) out = out.slice(r.length + 1);
  }
  return out;
}

export function isInApp(file: string | undefined): boolean {
  if (!file) return false;
  if (file.includes("node_modules/")) return false;
  if (file.startsWith("node:") || file.startsWith("internal/")) return false;
  if (file === "native" || file === "<anonymous>" || file.startsWith("bun:")) return false;
  return true;
}

/** Parses an `error.stack` string into frames, outermost call first. */
export function parseStack(stack: string | undefined, root?: string): Frame[] {
  if (!stack) return [];
  const frames: Frame[] = [];
  for (const raw of stack.split("\n")) {
    const line = raw.trimEnd();
    const m = line.match(V8_FRAME) ?? (line.includes("@") ? line.match(GECKO_FRAME) : null);
    if (!m || (!line.trimStart().startsWith("at ") && !line.includes("@"))) continue;
    const [, fn, location, ln, col] = m;
    if (!location) continue;
    const file = normalizePath(location, root);
    const frame: Frame = { inApp: isInApp(file) };
    const name = fn?.replace(/^new /, "").trim();
    if (name && name !== "<anonymous>") frame.function = name;
    frame.file = file;
    if (ln) frame.line = Number(ln);
    if (col) frame.column = Number(col);
    frames.push(frame);
    if (frames.length >= MAX_FRAMES) break;
  }
  // Stacks are printed innermost first; events store outermost first, like a call tree.
  return frames.reverse();
}

function errorName(err: Error): string {
  const ctor = (err as { constructor?: { name?: string } }).constructor?.name;
  if (err.name && err.name !== "Error") return err.name;
  return ctor && ctor !== "Object" ? ctor : err.name || "Error";
}

/** Turns anything that was thrown into an exception record. */
export function toException(thrown: unknown, root?: string): ExceptionInfo {
  if (thrown instanceof Error) {
    const info: ExceptionInfo = {
      type: errorName(thrown),
      value: thrown.message,
      frames: parseStack(thrown.stack, root),
    };
    if (thrown.stack) info.stack = thrown.stack.slice(0, 16_000);
    const causes: Omit<ExceptionInfo, "causes">[] = [];
    let cause: unknown = thrown.cause;
    while (cause !== undefined && causes.length < 5) {
      const c = toException(cause, root);
      delete c.causes;
      causes.push(c);
      cause = cause instanceof Error ? cause.cause : undefined;
    }
    if (causes.length) info.causes = causes;
    return info;
  }
  if (typeof thrown === "string") return { type: "Error", value: thrown, frames: [] };
  let value: string;
  try {
    value = JSON.stringify(thrown) ?? String(thrown);
  } catch {
    value = String(thrown);
  }
  return { type: "NonError", value: value.slice(0, 2000), frames: [] };
}
