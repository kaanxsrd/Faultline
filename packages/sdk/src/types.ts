/** The wire format the SDK sends to `POST /api/v1/ingest`. Version 1. */

export type Level = "fatal" | "error" | "warning" | "info";

export interface Frame {
  /** Function or method name, when the runtime knows it. */
  function?: string;
  /** Path relative to the project root, or a module specifier such as `node:internal/...`. */
  file?: string;
  line?: number;
  column?: number;
  /** False for dependencies (`node_modules`) and runtime internals. Grouping only uses in-app frames. */
  inApp: boolean;
}

export interface ExceptionInfo {
  /** The error's class name: `TypeError`, `DiscordAPIError`… */
  type: string;
  /** The error message. */
  value: string;
  /** Outermost call first, the throwing frame last. */
  frames: Frame[];
  /** The raw stack string, kept for display when frames could not be parsed. */
  stack?: string;
  /** `error.cause`, followed up to five levels deep. */
  causes?: Omit<ExceptionInfo, "causes">[];
}

export interface EventUser {
  id?: string;
  name?: string;
}

export interface Breadcrumb {
  timestamp: string;
  message: string;
  category?: string;
  level?: Level;
  data?: Record<string, unknown>;
}

export interface EventPayload {
  /** 32 lowercase hex characters, unique per event. Re-sending the same id is a no-op. */
  id: string;
  /** ISO 8601. */
  timestamp: string;
  level: Level;
  /** Set for `captureMessage`, or alongside an exception as extra context. */
  message?: string;
  exception?: ExceptionInfo;
  /** Short, searchable string values: `bot`, `command`, `guild`. Shown as facets on the issue. */
  tags?: Record<string, string>;
  user?: EventUser;
  /** Anything else worth seeing on the event page. Serialised as JSON. */
  extra?: Record<string, unknown>;
  breadcrumbs?: Breadcrumb[];
  release?: string;
  environment?: string;
  /** Host or process name. */
  server?: string;
  runtime?: { name: string; version: string };
  /** Overrides grouping: events with the same fingerprint land in the same issue. */
  fingerprint?: string[];
  sdk: { name: string; version: string };
}

/** Context passed to `capture()` and `captureMessage()`. */
export interface CaptureContext {
  level?: Level;
  tags?: Record<string, string | number | boolean | null | undefined>;
  user?: EventUser;
  extra?: Record<string, unknown>;
  fingerprint?: string[];
}
