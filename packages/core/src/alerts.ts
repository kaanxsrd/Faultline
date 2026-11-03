/**
 * Alert payloads. One `AlertEvent` is rendered per channel type: a Discord
 * webhook embed, or a signed JSON webhook following the Standard Webhooks
 * spec (https://www.standardwebhooks.com) for anything else, including your
 * own bot.
 */

import { formatDuration } from "./schedule";

export { ALERT_KINDS, type AlertKind } from "./kinds";

export interface IssueAlert {
  id: string;
  shortId: string;
  title: string;
  culprit: string | null;
  level: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  url: string;
  tags: Record<string, string>;
  release: string | null;
}

export interface MonitorAlert {
  id: string;
  slug: string;
  name: string;
  url: string;
  schedule: string;
  reason?: "missed" | "failed" | "timeout";
  lastPingAt: string | null;
  /** For monitor.up: how long it was down. */
  downtimeSeconds?: number;
  /** For `failed`: the tail of the job's output, if the ping carried one. */
  output?: string | null;
}

// One member per kind, so TypeScript can narrow on `kind` in both branches.
export type AlertEvent =
  | { kind: "issue.new"; project: ProjectRef; issue: IssueAlert }
  | { kind: "issue.regressed"; project: ProjectRef; issue: IssueAlert }
  | { kind: "monitor.down"; project: ProjectRef; monitor: MonitorAlert }
  | { kind: "monitor.up"; project: ProjectRef; monitor: MonitorAlert }
  | { kind: "test"; project: ProjectRef };

export interface ProjectRef {
  id: string;
  slug: string;
  name: string;
  url: string;
}

const COLORS = {
  red: 0xef4444,
  orange: 0xf97316,
  amber: 0xf59e0b,
  green: 0x22c55e,
  violet: 0x8b5cf6,
};

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const REASON_TEXT = {
  missed: "No ping arrived in time.",
  failed: "The job reported a failure.",
  timeout: "The job started but never finished.",
};

export function alertSummary(e: AlertEvent): string {
  switch (e.kind) {
    case "issue.new":
      return `New issue ${e.issue.shortId}: ${e.issue.title}`;
    case "issue.regressed":
      return `Regression ${e.issue.shortId}: ${e.issue.title}`;
    case "monitor.down":
      return `${e.monitor.name} is down`;
    case "monitor.up":
      return `${e.monitor.name} is back up`;
    case "test":
      return `Test alert from ${e.project.name}`;
  }
}

/** A Discord webhook body (`POST https://discord.com/api/webhooks/…`). */
export function discordPayload(e: AlertEvent) {
  const footer = { text: `Faultline · ${e.project.name}` };
  const timestamp = new Date().toISOString();
  const base = { username: "Faultline", allowed_mentions: { parse: [] as string[] } };

  if (e.kind === "test") {
    return {
      ...base,
      embeds: [
        {
          title: "Alerts are connected",
          description: `This channel will get alerts for **${e.project.name}**.`,
          url: e.project.url,
          color: COLORS.violet,
          footer,
          timestamp,
        },
      ],
    };
  }

  if (e.kind === "issue.new" || e.kind === "issue.regressed") {
    const i = e.issue;
    const tagLine = Object.entries(i.tags)
      .filter(([k]) => ["bot", "command", "guild", "environment"].includes(k))
      .map(([k, v]) => `\`${k}\` ${truncate(v, 40)}`)
      .join(" · ");
    const fields = [
      { name: "Events", value: i.count.toLocaleString("en-US"), inline: true },
      { name: "Level", value: i.level, inline: true },
    ];
    if (i.release)
      fields.push({ name: "Release", value: `\`${truncate(i.release, 20)}\``, inline: true });
    return {
      ...base,
      embeds: [
        {
          author: {
            name: e.kind === "issue.new" ? "New issue" : "Regression · resolved issue came back",
          },
          title: truncate(`${i.shortId} · ${i.title}`, 256),
          url: i.url,
          description: [i.culprit ? `\`${truncate(i.culprit, 180)}\`` : null, tagLine || null]
            .filter(Boolean)
            .join("\n"),
          color: e.kind === "issue.new" ? COLORS.red : COLORS.orange,
          fields,
          footer,
          timestamp,
        },
      ],
    };
  }

  const m = e.monitor;
  if (e.kind === "monitor.down") {
    const lines = [m.reason ? REASON_TEXT[m.reason] : null, `Schedule: ${m.schedule}`];
    lines.push(
      m.lastPingAt
        ? `Last ping: <t:${Math.floor(Date.parse(m.lastPingAt) / 1000)}:R>`
        : "Last ping: never",
    );
    if (m.output) lines.push(`\`\`\`\n${truncate(m.output.slice(-900), 900)}\n\`\`\``);
    return {
      ...base,
      embeds: [
        {
          author: { name: "Monitor down" },
          title: truncate(m.name, 256),
          url: m.url,
          description: lines.filter(Boolean).join("\n"),
          color: COLORS.red,
          footer,
          timestamp,
        },
      ],
    };
  }
  return {
    ...base,
    embeds: [
      {
        author: { name: "Monitor recovered" },
        title: truncate(m.name, 256),
        url: m.url,
        description:
          m.downtimeSeconds !== undefined
            ? `Back up after ${formatDuration(m.downtimeSeconds)} of downtime.`
            : "Back up.",
        color: COLORS.green,
        footer,
        timestamp,
      },
    ],
  };
}

/** The JSON body of a generic webhook. Stable: documented in the API reference. */
export function webhookPayload(e: AlertEvent, id: string) {
  const { kind, ...rest } = e;
  return { id, type: kind, createdAt: new Date().toISOString(), summary: alertSummary(e), ...rest };
}

function base64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

/**
 * Standard Webhooks signature: `v1,` + base64(HMAC-SHA256(secret, "id.timestamp.body")).
 * Secrets look like `whsec_<base64>`; the part after the prefix is the key.
 */
export async function signWebhook(
  secret: string,
  id: string,
  timestamp: number,
  body: string,
): Promise<string> {
  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const keyBytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${body}`),
  );
  return `v1,${base64(sig)}`;
}

/** Checks a signature the way a receiver would. Used by tests and documented for your bot. */
export async function verifyWebhook(
  secret: string,
  headers: { id: string; timestamp: string; signature: string },
  body: string,
  toleranceSeconds = 300,
): Promise<boolean> {
  const ts = Number(headers.timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) return false;
  const expected = await signWebhook(secret, headers.id, ts, body);
  return headers.signature.split(" ").some((s) => s === expected);
}
