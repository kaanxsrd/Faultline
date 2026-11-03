/**
 * Five-field cron expressions (minute hour day-of-month month day-of-week)
 * evaluated in an IANA time zone. Supports `*`, lists, ranges, steps, month and
 * day names, `7` for Sunday, and the `@hourly`, `@daily`, `@weekly`, `@monthly`,
 * `@yearly` shortcuts. Like Vixie cron, when both day fields are restricted a
 * day matches if either does.
 */

export interface Cron {
  minutes: Set<number>;
  hours: Set<number>;
  days: Set<number>;
  months: Set<number>;
  weekdays: Set<number>;
  dayRestricted: boolean;
  weekdayRestricted: boolean;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

export class CronError extends Error {}

function parseField(
  field: string,
  min: number,
  max: number,
  names?: string[],
  nameOffset = 0,
): Set<number> {
  const out = new Set<number>();
  const value = (s: string) => {
    const lower = s.toLowerCase();
    const idx = names?.indexOf(lower) ?? -1;
    const n = idx >= 0 ? idx + nameOffset : Number(s);
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new CronError(`"${s}" is out of range ${min}-${max}`);
    }
    return n;
  };
  for (const part of field.split(",")) {
    const [range = "", stepStr] = part.split("/");
    const step = stepStr === undefined ? 1 : Number(stepStr);
    if (!Number.isInteger(step) || step < 1) throw new CronError(`invalid step "${part}"`);
    let lo: number;
    let hi: number;
    if (range === "*") {
      lo = min;
      hi = max;
    } else if (range.includes("-")) {
      const [a = "", b = ""] = range.split("-");
      lo = value(a);
      hi = value(b);
      if (lo > hi) throw new CronError(`invalid range "${range}"`);
    } else {
      lo = value(range);
      hi = stepStr === undefined ? lo : max;
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

export function parseCron(expression: string): Cron {
  const expr = MACROS[expression.trim().toLowerCase()] ?? expression.trim();
  const fields = expr.split(/\s+/);
  if (fields.length !== 5) throw new CronError("a cron expression has five fields");
  const [m = "", h = "", dom = "", mon = "", dow = ""] = fields;
  const weekdays = parseField(dow, 0, 7, DAYS);
  if (weekdays.has(7)) {
    weekdays.delete(7);
    weekdays.add(0);
  }
  return {
    minutes: parseField(m, 0, 59),
    hours: parseField(h, 0, 23),
    days: parseField(dom, 1, 31),
    months: parseField(mon, 1, 12, MONTHS, 1),
    weekdays,
    dayRestricted: dom !== "*",
    weekdayRestricted: dow !== "*",
  };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
}

function wallClock(date: Date, tz: string): Wall {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      weekday: "short",
    });
    formatters.set(tz, f);
  }
  const parts: Record<string, string> = {};
  for (const p of f.formatToParts(date)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: DAYS.indexOf((parts.weekday ?? "").toLowerCase()),
  };
}

function dayMatches(c: Cron, w: Wall): boolean {
  const dom = c.days.has(w.day);
  const dow = c.weekdays.has(w.weekday);
  if (c.dayRestricted && c.weekdayRestricted) return dom || dow;
  if (c.dayRestricted) return dom;
  if (c.weekdayRestricted) return dow;
  return true;
}

const MINUTE = 60_000;

/**
 * The first time strictly after `after` that matches. Walks forward a minute at
 * a time but skips whole hours and days that cannot match, so even yearly
 * schedules resolve in a few thousand steps. Returns null if nothing matches
 * within about five years (e.g. `0 0 31 2 *`).
 */
export function nextRun(cron: Cron, after: Date, tz = "UTC"): Date | null {
  let t = Math.floor(after.getTime() / MINUTE) * MINUTE + MINUTE;
  const limit = after.getTime() + 5 * 366 * 24 * 60 * MINUTE;
  while (t < limit) {
    const w = wallClock(new Date(t), tz);
    if (!cron.months.has(w.month) || !dayMatches(cron, w)) {
      // Jump to the next local midnight (approximately; DST is absorbed by re-reading the clock).
      t += ((23 - w.hour) * 60 + (60 - w.minute)) * MINUTE;
      continue;
    }
    if (!cron.hours.has(w.hour)) {
      t += (60 - w.minute) * MINUTE;
      continue;
    }
    if (!cron.minutes.has(w.minute)) {
      t += MINUTE;
      continue;
    }
    return new Date(t);
  }
  return null;
}

/** A readable summary for common shapes; falls back to the expression. */
export function describeCron(expression: string): string {
  const e = MACROS[expression.trim().toLowerCase()] ?? expression.trim();
  const [m, h, dom, mon, dow] = e.split(/\s+/);
  const pad = (s: string) => s.padStart(2, "0");
  const isNum = (s?: string) => s !== undefined && /^\d+$/.test(s);
  if (e === "* * * * *") return "Every minute";
  if (m?.startsWith("*/") && h === "*" && dom === "*" && mon === "*" && dow === "*") {
    return `Every ${m.slice(2)} minutes`;
  }
  if (isNum(m) && h === "*" && dom === "*" && mon === "*" && dow === "*") {
    return `Hourly at :${pad(m as string)}`;
  }
  if (isNum(m) && h?.startsWith("*/") && dom === "*" && mon === "*" && dow === "*") {
    return `Every ${h.slice(2)} hours at :${pad(m as string)}`;
  }
  if (isNum(m) && isNum(h) && dom === "*" && mon === "*") {
    const time = `${pad(h as string)}:${pad(m as string)}`;
    if (dow === "*") return `Daily at ${time}`;
    if (dow === "1-5") return `Weekdays at ${time}`;
    if (isNum(dow)) {
      const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      return `${names[Number(dow) % 7]}s at ${time}`;
    }
  }
  if (isNum(m) && isNum(h) && isNum(dom) && mon === "*" && dow === "*") {
    return `Monthly on day ${dom} at ${pad(h as string)}:${pad(m as string)}`;
  }
  return e;
}
