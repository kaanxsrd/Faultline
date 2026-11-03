import { CronError, describeCron, isValidTimeZone, nextRun, parseCron } from "./cron";

/**
 * A heartbeat monitor expects a ping on a schedule. It goes down when:
 * - no success ping arrives by the expected time plus the grace period (`missed`),
 * - the job reports a failure (`failed`),
 * - a start ping is not followed by a finish within `maxRuntimeSeconds` (`timeout`).
 */

export type Schedule =
  | { kind: "interval"; intervalSeconds: number }
  | { kind: "cron"; cron: string; timezone: string };

export interface ScheduleInput {
  scheduleKind: "interval" | "cron";
  intervalSeconds?: number | null | undefined;
  cron?: string | null | undefined;
  timezone?: string | null | undefined;
}

export type DownReason = "missed" | "failed" | "timeout";

export const MIN_INTERVAL = 60;
export const MAX_INTERVAL = 60 * 60 * 24 * 365;
export const MAX_GRACE = 60 * 60 * 24 * 7;

export function toSchedule(m: ScheduleInput): Schedule {
  if (m.scheduleKind === "cron") {
    return { kind: "cron", cron: m.cron ?? "* * * * *", timezone: m.timezone || "UTC" };
  }
  return { kind: "interval", intervalSeconds: m.intervalSeconds ?? 3600 };
}

/** Returns an error message, or null when the schedule is usable. */
export function validateSchedule(s: Schedule): string | null {
  if (s.kind === "interval") {
    if (!Number.isInteger(s.intervalSeconds))
      return "The interval must be a whole number of seconds.";
    if (s.intervalSeconds < MIN_INTERVAL) return "The shortest interval is one minute.";
    if (s.intervalSeconds > MAX_INTERVAL) return "The longest interval is one year.";
    return null;
  }
  if (!isValidTimeZone(s.timezone)) return `Unknown time zone "${s.timezone}".`;
  try {
    const c = parseCron(s.cron);
    if (!nextRun(c, new Date(), s.timezone)) return "This schedule never runs.";
  } catch (err) {
    if (err instanceof CronError) return `Invalid cron expression: ${err.message}.`;
    throw err;
  }
  return null;
}

/** When the next run is expected, given a ping (or creation) at `at`. */
export function nextExpected(s: Schedule, at: Date): Date {
  if (s.kind === "interval") return new Date(at.getTime() + s.intervalSeconds * 1000);
  const next = nextRun(parseCron(s.cron), at, s.timezone);
  // validateSchedule rejects schedules that never run; this is only a fallback.
  return next ?? new Date(at.getTime() + MAX_INTERVAL * 1000);
}

/** The moment the monitor goes down if nothing arrives. */
export function deadline(s: Schedule, at: Date, graceSeconds: number): Date {
  return new Date(nextExpected(s, at).getTime() + graceSeconds * 1000);
}

export function describeSchedule(s: Schedule): string {
  if (s.kind === "cron") {
    const text = describeCron(s.cron);
    return s.timezone === "UTC" ? `${text} UTC` : `${text} (${s.timezone})`;
  }
  return `Every ${formatDuration(s.intervalSeconds)}`;
}

/** 90 → "1m 30s", 7200 → "2h", 93600 → "1d 2h". Two units at most. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const units: [number, string][] = [
    [86_400, "d"],
    [3_600, "h"],
    [60, "m"],
    [1, "s"],
  ];
  const parts: string[] = [];
  let rest = s;
  for (const [size, label] of units) {
    if (rest >= size) {
      parts.push(`${Math.floor(rest / size)}${label}`);
      rest %= size;
    }
    if (parts.length === 2) break;
  }
  return parts.length ? parts.join(" ") : "0s";
}
