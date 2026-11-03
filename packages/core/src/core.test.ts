import { describe, expect, test } from "bun:test";
import type { EventPayload } from "@vantedev/faultline-sdk";
import { discordPayload, signWebhook, verifyWebhook, webhookPayload } from "./alerts";
import { describeCron, nextRun, parseCron } from "./cron";
import { eventSchema } from "./event-schema";
import { culprit, fingerprint, issueTitle, normalizeMessage } from "./fingerprint";
import { deadline, describeSchedule, formatDuration, validateSchedule } from "./schedule";
import { randomString, slugify, webhookSecret } from "./tokens";

const sdk = { name: "test", version: "1" };

function errorEvent(over: Partial<NonNullable<EventPayload["exception"]>> = {}): EventPayload {
  return {
    id: "0".repeat(32),
    timestamp: new Date().toISOString(),
    level: "error",
    sdk,
    exception: {
      type: "TypeError",
      value: "Cannot read properties of undefined (reading 'roles')",
      frames: [
        { file: "node_modules/discord.js/src/client.js", function: "emit", line: 9, inApp: false },
        {
          file: "apps/mainframe/src/commands/promote.ts",
          function: "execute",
          line: 18,
          inApp: true,
        },
        {
          file: "apps/mainframe/src/commands/promote.ts",
          function: "resolveTarget",
          line: 41,
          inApp: true,
        },
      ],
      ...over,
    },
  };
}

describe("fingerprint", () => {
  test("ignores line numbers and messages when in-app frames exist", async () => {
    const a = errorEvent();
    const b = errorEvent({
      value: "something else",
      frames: (a.exception?.frames ?? []).map((f) => ({ ...f, line: (f.line ?? 0) + 7 })),
    });
    expect(await fingerprint(a)).toBe(await fingerprint(b));
  });

  test("differs when the throwing function differs", async () => {
    const a = errorEvent();
    const frames = [...(a.exception?.frames ?? [])];
    frames[2] = { ...frames[2], function: "other", inApp: true };
    expect(await fingerprint(a)).not.toBe(await fingerprint(errorEvent({ frames })));
  });

  test("falls back to a normalised message", async () => {
    const a = errorEvent({ frames: [], value: "Unknown member 123456789012345678 in guild 2" });
    const b = errorEvent({ frames: [], value: "Unknown member 987654321098765432 in guild 7" });
    expect(await fingerprint(a)).toBe(await fingerprint(b));
    expect(normalizeMessage("user 'kaan' hit https://x.y/z 3 times")).toBe(
      "user <str> hit <url> <n> times",
    );
  });

  test("custom fingerprints, with {{default}}", async () => {
    const a = { ...errorEvent(), fingerprint: ["rate-limit"] };
    const b = { ...errorEvent({ type: "Other" }), fingerprint: ["rate-limit"] };
    expect(await fingerprint(a)).toBe(await fingerprint(b));
    const c = { ...errorEvent(), fingerprint: ["{{default}}", "guild-1"] };
    expect(await fingerprint(c)).not.toBe(await fingerprint(errorEvent()));
  });

  test("title and culprit", () => {
    const e = errorEvent();
    expect(issueTitle(e)).toBe("TypeError: Cannot read properties of undefined (reading 'roles')");
    expect(culprit(e)).toBe("resolveTarget (apps/mainframe/src/commands/promote.ts:41)");
  });
});

describe("cron", () => {
  test("next run in a time zone", () => {
    // Mondays at 03:00 in Istanbul (UTC+3, no DST).
    const c = parseCron("0 3 * * 1");
    const next = nextRun(c, new Date("2026-11-03T12:00:00Z"), "Europe/Istanbul");
    expect(next?.toISOString()).toBe("2026-11-09T00:00:00.000Z");
  });

  test("steps, ranges, names and macros", () => {
    const c = parseCron("*/15 9-17 * * mon-fri");
    expect(nextRun(c, new Date("2026-11-07T10:00:00Z"))?.toISOString()).toBe(
      "2026-11-09T09:00:00.000Z",
    );
    expect(nextRun(parseCron("@hourly"), new Date("2026-01-01T10:30:00Z"))?.toISOString()).toBe(
      "2026-01-01T11:00:00.000Z",
    );
    expect(parseCron("0 0 * * 7").weekdays.has(0)).toBe(true);
  });

  test("day-of-month OR day-of-week when both are set", () => {
    const c = parseCron("0 0 1 * 5");
    // 2026-11-03 is a Tuesday; the next Friday (Nov 6) comes before Dec 1.
    expect(nextRun(c, new Date("2026-11-03T00:00:00Z"))?.toISOString()).toBe(
      "2026-11-06T00:00:00.000Z",
    );
  });

  test("rejects bad input and impossible dates", () => {
    expect(() => parseCron("61 * * * *")).toThrow();
    expect(() => parseCron("* * *")).toThrow();
    expect(nextRun(parseCron("0 0 31 2 *"), new Date())).toBeNull();
  });

  test("describes common shapes", () => {
    expect(describeCron("0 3 * * 1")).toBe("Mondays at 03:00");
    expect(describeCron("*/5 * * * *")).toBe("Every 5 minutes");
    expect(describeCron("30 * * * *")).toBe("Hourly at :30");
    expect(describeCron("@daily")).toBe("Daily at 00:00");
  });
});

describe("schedule", () => {
  test("deadline adds the grace period", () => {
    const at = new Date("2026-01-01T00:00:00Z");
    expect(deadline({ kind: "interval", intervalSeconds: 300 }, at, 60).toISOString()).toBe(
      "2026-01-01T00:06:00.000Z",
    );
  });

  test("validation", () => {
    expect(validateSchedule({ kind: "interval", intervalSeconds: 10 })).toMatch(/one minute/);
    expect(validateSchedule({ kind: "cron", cron: "0 3 * * 1", timezone: "Mars/Base" })).toMatch(
      /time zone/,
    );
    expect(
      validateSchedule({ kind: "cron", cron: "0 3 * * 1", timezone: "Europe/Istanbul" }),
    ).toBeNull();
    expect(describeSchedule({ kind: "cron", cron: "0 3 * * 1", timezone: "Europe/Istanbul" })).toBe(
      "Mondays at 03:00 (Europe/Istanbul)",
    );
  });

  test("formatDuration", () => {
    expect(formatDuration(90)).toBe("1m 30s");
    expect(formatDuration(93_600)).toBe("1d 2h");
    expect(formatDuration(0)).toBe("0s");
  });
});

describe("alerts", () => {
  const project = { id: "p", slug: "vante-bots", name: "Vante bots", url: "https://x/p" };

  test("discord embed for a new issue", () => {
    const body = discordPayload({
      kind: "issue.new",
      project,
      issue: {
        id: "i",
        shortId: "VANTE-12",
        title: "TypeError: boom",
        culprit: "execute (promote.ts:18)",
        level: "error",
        count: 3,
        firstSeen: "",
        lastSeen: "",
        url: "https://x/i",
        tags: { bot: "mainframe", command: "promote", other: "hidden" },
        release: null,
      },
    });
    const embed = body.embeds[0];
    expect(embed?.title).toBe("VANTE-12 · TypeError: boom");
    expect(embed?.description).toContain("`bot` mainframe");
    expect(embed?.description).not.toContain("hidden");
    expect(body.allowed_mentions.parse).toEqual([]);
  });

  test("standard webhooks signature round-trips", async () => {
    const secret = webhookSecret();
    const body = JSON.stringify(webhookPayload({ kind: "test", project }, "msg_1"));
    const ts = Math.floor(Date.now() / 1000);
    const signature = await signWebhook(secret, "msg_1", ts, body);
    expect(signature).toStartWith("v1,");
    expect(
      await verifyWebhook(secret, { id: "msg_1", timestamp: String(ts), signature }, body),
    ).toBe(true);
    expect(
      await verifyWebhook(secret, { id: "msg_1", timestamp: String(ts), signature }, `${body} `),
    ).toBe(false);
  });
});

describe("tokens and schema", () => {
  test("random strings and slugs", () => {
    expect(randomString(30)).toMatch(/^[0-9A-Za-z]{30}$/);
    expect(slugify("Haftalık Model Eğitimi!")).toBe("haftalik-model-egitimi");
  });

  test("event schema accepts SDK output and rejects empty events", () => {
    const ok = eventSchema.safeParse(errorEvent());
    expect(ok.success).toBe(true);
    const bad = eventSchema.safeParse({ id: "0".repeat(32), timestamp: new Date().toISOString() });
    expect(bad.success).toBe(false);
  });
});
