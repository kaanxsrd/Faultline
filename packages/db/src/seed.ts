/**
 * Demo data: an organization running a fleet of Discord bots, with issues,
 * monitors, incidents, alerts and a public status page. Safe to re-run: the
 * demo organization and user are replaced each time.
 *
 *   bun run db:seed      →  admin@faultline.local / faultline-dev-password
 */
import { deadline, monitorToken, projectKey, toSchedule } from "@faultline/core";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { createDatabase, DEFAULT_DATABASE_URL } from "./index";
import { ingestEvents, projectByIngestKey } from "./ops/ingest";
import {
  account,
  alertChannel,
  apiToken,
  issue,
  member,
  monitor,
  monitorIncident,
  notification,
  organization,
  ping,
  project,
  statusNotice,
  user,
} from "./schema";

const EMAIL = "admin@faultline.local";
const PASSWORD = "faultline-dev-password";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

const database = createDatabase(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL, { max: 4 });
const db = database.db;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const now = Date.now();

// mulberry32: a small deterministic PRNG in 32-bit integer math, so every seed looks the same.
let state = 42;
const rand = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T;
const hex = () =>
  Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(rand() * 16)]).join("");

const GUILDS = [
  "1194385710223",
  "1194385710223",
  "1194385710223",
  "1023774190518",
  "1302950117446",
];
const GUILD_IDS = GUILDS.map((g) => `${g}${String(Math.floor(rand() * 90_000) + 10_000)}`);
const USERS = [
  { id: "206819403118764032", name: "kaan" },
  { id: "349218770654330880", name: "deniz.exe" },
  { id: "512097345612783616", name: "mert" },
  { id: "771230984511250432", name: "elif" },
  { id: "883410276590051348", name: "baran" },
  { id: "914562389017264128", name: "zeynep" },
];
const RELEASES = ["3f9c2a1", "7b10e4d", "c4a8e02"];

type Frame = { file: string; function?: string; line: number; column?: number; inApp: boolean };

const lib = (file: string, fn: string, line: number): Frame => ({
  file: `node_modules/${file}`,
  function: fn,
  line,
  column: 12,
  inApp: false,
});
const app = (file: string, fn: string, line: number): Frame => ({
  file,
  function: fn,
  line,
  column: 9,
  inApp: true,
});
const core = app("packages/@vante/core/src/structures/Router.ts", "Router.dispatch", 214);

interface IssueSpec {
  key: string;
  bot: string;
  command?: string;
  type?: string;
  value?: string;
  message?: string;
  level?: "fatal" | "error" | "warning" | "info";
  frames?: Frame[];
  causes?: { type: string; value: string; frames: Frame[] }[];
  /** Events, and over how many days back they spread. */
  count: number;
  days: number;
  /** Fraction of events in the last 24 hours, for a lively sparkline. */
  recent?: number;
  extra?: () => Record<string, unknown>;
  breadcrumbs?: string[];
  status?: "resolved" | "muted" | "regressed";
  noUser?: boolean;
}

const BOT_ISSUES: IssueSpec[] = [
  {
    key: "promote",
    bot: "mainframe",
    command: "promote",
    type: "TypeError",
    value: "Cannot read properties of null (reading 'roles')",
    frames: [
      lib(
        "discord.js/src/client/actions/InteractionCreate.js",
        "InteractionCreateAction.handle",
        97,
      ),
      core,
      app("apps/mainframe/src/app/commands/(staff)/promote.ts", "execute", 18),
      app("apps/mainframe/src/app/utils/(staff)/ranks.ts", "nextRankFor", 63),
      app("apps/mainframe/src/app/commands/(staff)/promote.ts", "resolveTarget", 41),
    ],
    count: 37,
    days: 0.15,
    recent: 1,
    extra: () => ({ target: pick(USERS).id, reason: "Haftalık görev hedefi tamamlandı" }),
    breadcrumbs: ["interaction promote", "db select staff_ranks", "fetch member"],
  },
  {
    key: "missing-perms",
    bot: "security",
    command: "antinuke punish",
    type: "DiscordAPIError[50013]",
    value: "Missing Permissions",
    frames: [
      lib("@discordjs/rest/dist/index.js", "handleErrors", 727),
      lib("@discordjs/rest/dist/index.js", "SequentialHandler.runRequest", 1128),
      app("packages/@plugin/security/src/security.ts", "punishExecutor", 188),
      app("packages/@plugin/security/src/flags.ts", "applyQuarantine", 72),
    ],
    count: 214,
    days: 10,
    recent: 0.12,
    extra: () => ({
      action: "ban",
      executor: pick(USERS).id,
      rolePosition: 14,
      botRolePosition: 9,
    }),
    breadcrumbs: ["audit log entry CHANNEL_DELETE", "threshold reached 3/3", "punish executor"],
  },
  {
    key: "kick-timeout",
    bot: "mainframe",
    type: "ConnectTimeoutError",
    value: "Connect Timeout Error (attempted address: api.kick.com:443, timeout: 10000ms)",
    frames: [
      lib("undici/lib/core/connect.js", "onConnectTimeout", 237),
      app("packages/@plugin/kick/src/client.ts", "KickClient.request", 54),
      app("packages/@plugin/kick/src/streams.ts", "fetchLiveStreams", 31),
      app("apps/mainframe/src/app/utils/(kick)/kick-streams.ts", "pollPartners", 88),
    ],
    causes: [{ type: "Error", value: "connect ETIMEDOUT 104.18.12.33:443", frames: [] }],
    count: 143,
    days: 3,
    recent: 0.45,
    noUser: true,
  },
  {
    key: "unknown-member",
    bot: "voucher",
    type: "DiscordAPIError[10007]",
    value: "Unknown Member",
    frames: [
      lib("@discordjs/rest/dist/index.js", "handleErrors", 727),
      app("apps/voucher/src/app/events/(names)/guild-member-update.ts", "execute", 22),
      app("apps/voucher/src/app/utils/(names)/enforce-tag.ts", "enforceTag", 47),
    ],
    count: 88,
    days: 12,
    recent: 0.08,
    level: "warning",
  },
  {
    key: "image-timeout",
    bot: "essence",
    type: "AbortError",
    value: "The operation was aborted due to timeout",
    frames: [
      app("apps/essence/src/app/events/(activity)/message-create.ts", "execute", 31),
      app("apps/essence/src/app/utils/(activity)/level-up.ts", "announceLevelUp", 52),
      app("packages/@vante/image/src/render.ts", "renderCard", 119),
      app("packages/@vante/image/src/fetch-avatar.ts", "fetchAvatar", 18),
    ],
    count: 61,
    days: 6,
    recent: 0.2,
    extra: () => ({
      level: Math.floor(rand() * 40) + 5,
      avatar: "https://cdn.discordapp.com/avatars/…/a_….webp",
    }),
  },
  {
    key: "wallet-dup",
    bot: "mainframe",
    command: "daily",
    type: "PostgresError",
    value: 'duplicate key value violates unique constraint "economy_wallet_pkey"',
    frames: [
      lib("postgres/src/connection.js", "ErrorResponse", 790),
      app("packages/@repo/db/src/economy.ts", "creditDaily", 140),
      app("packages/@plugin/economy/src/daily.ts", "claimDaily", 66),
      app("apps/mainframe/src/app/commands/(economy)/daily.ts", "execute", 24),
    ],
    count: 19,
    days: 9,
    recent: 0.25,
    status: "regressed",
    extra: () => ({ amount: 250, streak: Math.floor(rand() * 20) }),
  },
  {
    key: "remind",
    bot: "mainframe",
    command: "remind",
    type: "RangeError",
    value: "Invalid time value",
    frames: [
      app("apps/mainframe/src/app/commands/(utility)/remind.ts", "execute", 37),
      app("packages/@repo/utils/src/duration.ts", "parseDuration", 12),
    ],
    count: 7,
    days: 4,
    extra: () => ({ input: pick(["3gün", "1 saat sonra", "yarın 9"]) }),
  },
  {
    key: "reconnect",
    bot: "welcome",
    message: "Voice gateway reconnect storm: 12 resumes in 60s on shard 0",
    level: "warning",
    count: 12,
    days: 2,
    recent: 0.5,
    noUser: true,
  },
  {
    key: "lastfm",
    bot: "mainframe",
    command: "lastfm",
    type: "SyntaxError",
    value: "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON",
    frames: [app("apps/mainframe/src/app/utils/(lastfm)/client.ts", "recentTracks", 29)],
    count: 44,
    days: 20,
    status: "resolved",
  },
  {
    key: "ollama",
    bot: "mainframe",
    type: "Error",
    value: 'Ollama request failed: model "gemma3:4b" not found, try pulling it first',
    frames: [
      app("apps/mainframe/src/app/utils/(reports)/coach-note.ts", "writeCoachNote", 58),
      app("packages/@repo/utils/src/local-ai.ts", "generate", 33),
    ],
    count: 26,
    days: 8,
    status: "muted",
    noUser: true,
  },
];

const WEB_ISSUES: IssueSpec[] = [
  {
    key: "trpc",
    bot: "web",
    type: "TRPCClientError",
    value: "fetch failed",
    frames: [
      app("app/(dashboard)/guilds/[id]/page.tsx", "GuildPage", 44),
      app("lib/trpc.ts", "callBots", 21),
    ],
    count: 23,
    days: 5,
    recent: 0.1,
  },
  {
    key: "hydration",
    bot: "web",
    type: "Error",
    value: "Hydration failed because the server rendered HTML didn't match the client.",
    frames: [app("components/leaderboard.tsx", "Leaderboard", 88)],
    count: 9,
    days: 3,
    level: "warning",
  },
];

function eventsFor(spec: IssueSpec) {
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < spec.count; i++) {
    const recent = spec.recent !== undefined && rand() < spec.recent;
    const span = recent ? DAY : spec.days * DAY;
    // Old events skew older, so charts look like real traffic.
    const ago = Math.min(span, rand() ** (recent ? 1 : 0.7) * span) + rand() * MIN;
    const u = pick(USERS);
    const release = ago < 2 * DAY ? RELEASES[2] : ago < 6 * DAY ? RELEASES[1] : RELEASES[0];
    const tags: Record<string, string> = { bot: spec.bot, guild: pick(GUILD_IDS) };
    if (spec.command) {
      tags.command = spec.command;
      tags.kind = spec.command.includes(" ") || rand() < 0.5 ? "slash" : "prefix";
    }
    const event: Record<string, unknown> = {
      id: hex(),
      timestamp: new Date(now - ago).toISOString(),
      level: spec.level ?? "error",
      tags,
      release,
      environment: "production",
      server: `vds-1/${spec.bot}`,
      runtime: { name: "bun", version: "1.4.4" },
      sdk: { name: "@vantedev/faultline-sdk", version: "1.0.0" },
    };
    if (!spec.noUser) event.user = { id: u.id, name: u.name };
    if (spec.message) event.message = spec.message;
    else {
      event.exception = {
        type: spec.type,
        value: spec.value,
        frames: spec.frames,
        ...(spec.causes ? { causes: spec.causes } : {}),
      };
    }
    if (spec.extra) event.extra = { guildName: "Vante", ...spec.extra() };
    if (spec.breadcrumbs) {
      event.breadcrumbs = spec.breadcrumbs.map((message, j) => ({
        timestamp: new Date(now - ago - (spec.breadcrumbs!.length - j) * 400).toISOString(),
        message,
        category: message.split(" ")[0],
      }));
    }
    out.push(event);
  }
  return out.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
}

async function reset() {
  await db.delete(organization).where(eq(organization.slug, "vante"));
  await db.delete(user).where(eq(user.email, EMAIL));
  await db.delete(user).where(sql`${user.email} like '%@vante.example'`);
}

async function createUser(name: string, email: string) {
  const id = crypto.randomUUID().replace(/-/g, "");
  await db.insert(user).values({ id, name, email, emailVerified: true });
  await db.insert(account).values({
    id: crypto.randomUUID().replace(/-/g, ""),
    accountId: id,
    providerId: "credential",
    userId: id,
    password: await hashPassword(PASSWORD),
  });
  return id;
}

async function seedIssues(projectId: string, key: string, specs: IssueSpec[]) {
  const proj = await projectByIngestKey(db, key);
  if (!proj) throw new Error("project not found");
  for (const spec of specs) {
    const events = eventsFor(spec);
    for (let i = 0; i < events.length; i += 50) {
      const r = await ingestEvents(db, proj, events.slice(i, i + 50), APP_URL, new Date(now));
      if (r.rejected.length)
        console.warn(`${spec.key}: ${r.rejected.length} rejected (${r.rejected[0]?.error})`);
    }
  }
  // Statuses that only make sense after the fact.
  const rows = await db.select().from(issue).where(eq(issue.projectId, projectId));
  for (const spec of specs) {
    const title = spec.message ?? `${spec.type}: ${spec.value}`;
    const row = rows.find((r) => r.title === title.slice(0, 300));
    if (!row) continue;
    if (spec.status === "resolved") {
      await db
        .update(issue)
        .set({ status: "resolved", resolvedAt: new Date(row.lastSeen.getTime() + 3 * HOUR) })
        .where(eq(issue.id, row.id));
    } else if (spec.status === "muted") {
      await db
        .update(issue)
        .set({ status: "muted", mutedUntil: new Date(now + 6 * DAY) })
        .where(eq(issue.id, row.id));
    } else if (spec.status === "regressed") {
      await db
        .update(issue)
        .set({ regressedAt: new Date(now - 5 * HOUR), firstRelease: RELEASES[0] })
        .where(eq(issue.id, row.id));
    }
  }
}

interface MonitorSpec {
  slug: string;
  name: string;
  interval?: number;
  cron?: string;
  tz?: string;
  grace: number;
  maxRuntime?: number;
  isPublic?: boolean;
  status: "up" | "down" | "new" | "paused";
  reason?: "missed" | "failed" | "timeout";
  /** Typical run time in ms, for durations. */
  duration?: number;
  /** Random past outages over 90 days. */
  outages?: number;
  lastPingAgo?: number;
  output?: string;
}

const MONITORS: MonitorSpec[] = [
  {
    slug: "mainframe",
    name: "Mainframe",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "up",
    outages: 2,
  },
  {
    slug: "essence",
    name: "Essence",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "up",
    outages: 1,
  },
  {
    slug: "security",
    name: "Security",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "up",
    outages: 0,
  },
  {
    slug: "voucher",
    name: "Voucher",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "up",
    outages: 1,
  },
  {
    slug: "welcome-bots",
    name: "Welcome bots",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "down",
    reason: "missed",
    outages: 4,
    lastPingAgo: 14 * MIN,
  },
  {
    slug: "synchronize",
    name: "Synchronize",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "up",
    outages: 1,
  },
  {
    slug: "site-api",
    name: "Site API",
    interval: 60,
    grace: 120,
    isPublic: true,
    status: "up",
    outages: 0,
  },
  {
    slug: "model-training",
    name: "Weekly model training",
    cron: "0 3 * * 1",
    tz: "Europe/Istanbul",
    grace: 3600,
    maxRuntime: 7200,
    status: "down",
    reason: "failed",
    duration: 284_000,
    lastPingAgo: 5 * HOUR,
    output:
      "→ 412 new samples since 2026-10-26\n→ training bert-base-turkish-offensive, 3 epochs\n→ epoch 3/3 · f1 0.947 (current model 0.941)\n→ uploading release chat-model-2026-11-02\nerror: release upload failed: 502 Bad Gateway",
  },
  {
    slug: "staff-duty-check",
    name: "Staff duty check",
    cron: "0 * * * *",
    grace: 600,
    status: "up",
    duration: 4_200,
  },
  {
    slug: "giveaway-sweep",
    name: "Giveaway sweep",
    interval: 300,
    grace: 120,
    status: "up",
    duration: 900,
  },
  {
    slug: "reminders",
    name: "Reminder dispatcher",
    interval: 60,
    grace: 60,
    status: "up",
    duration: 120,
  },
  {
    slug: "db-backup",
    name: "Database backup",
    cron: "0 4 * * *",
    tz: "Europe/Istanbul",
    grace: 1800,
    maxRuntime: 3600,
    status: "up",
    duration: 96_000,
  },
  {
    slug: "daily-report",
    name: "Daily staff report",
    cron: "0 21 * * *",
    tz: "Europe/Istanbul",
    grace: 900,
    status: "up",
    duration: 31_000,
  },
  {
    slug: "emoji-sync",
    name: "Emoji sync",
    interval: 21_600,
    grace: 900,
    status: "up",
    duration: 12_500,
  },
  {
    slug: "kick-partner-poll",
    name: "Kick partner poll",
    interval: 120,
    grace: 180,
    status: "up",
    duration: 1_400,
    outages: 3,
  },
];

async function seedMonitors(projectId: string) {
  const ids: Record<string, string> = {};
  for (const m of MONITORS) {
    const scheduleKind = m.cron ? "cron" : "interval";
    const schedule = toSchedule({
      scheduleKind,
      intervalSeconds: m.interval,
      cron: m.cron,
      timezone: m.tz,
    });
    const step = m.interval
      ? m.interval * 1000
      : m.cron?.startsWith("0 *")
        ? HOUR
        : m.cron?.endsWith("* * 1")
          ? 7 * DAY
          : DAY;
    const lastPing = new Date(now - (m.lastPingAgo ?? Math.min(step * rand(), step * 0.9)));
    const [row] = await db
      .insert(monitor)
      .values({
        projectId,
        slug: m.slug,
        name: m.name,
        token: monitorToken(),
        scheduleKind,
        intervalSeconds: m.interval ?? null,
        cron: m.cron ?? null,
        timezone: m.tz ?? "UTC",
        graceSeconds: m.grace,
        maxRuntimeSeconds: m.maxRuntime ?? null,
        status: m.status,
        downReason: m.reason ?? null,
        isPublic: m.isPublic ?? false,
        lastPingAt: lastPing,
        lastDurationMs: m.duration ? Math.round(m.duration * (0.8 + rand() * 0.4)) : null,
        dueAt:
          m.status === "down" && m.reason === "missed"
            ? null
            : deadline(schedule, lastPing, m.grace),
        createdAt: new Date(now - 92 * DAY),
      })
      .returning();
    if (!row) continue;
    ids[m.slug] = row.id;

    // Recent pings: the last 40 finishes, with start pings for timed jobs.
    const pings: (typeof ping.$inferInsert)[] = [];
    for (let i = 0; i < 40; i++) {
      const at = new Date(lastPing.getTime() - i * step);
      const failed =
        (m.status === "down" && m.reason === "failed" && i === 0) || (m.outages && rand() < 0.04);
      const dur = m.duration ? Math.round(m.duration * (0.7 + rand() * 0.6)) : null;
      if (dur)
        pings.push({ monitorId: row.id, kind: "start", receivedAt: new Date(at.getTime() - dur) });
      pings.push({
        monitorId: row.id,
        kind: failed ? "fail" : "success",
        receivedAt: at,
        durationMs: dur,
        exitCode: m.duration ? (failed ? 1 : 0) : null,
        body: failed ? (i === 0 && m.output ? m.output : "error: exited with status 1") : null,
        sourceIp: "203.0.113.24",
        userAgent: m.duration ? "faultline-cli/1.0.0" : "faultline-sdk/1.0.0",
      });
    }
    await db.insert(ping).values(pings);
    const latest = pings.find((p) => p.kind !== "start");
    if (latest?.durationMs) {
      await db
        .update(monitor)
        .set({ lastDurationMs: latest.durationMs })
        .where(eq(monitor.id, row.id));
    }

    // Past outages spread over 90 days, and the current one if down.
    const incidents: (typeof monitorIncident.$inferInsert)[] = [];
    for (let i = 0; i < (m.outages ?? 0); i++) {
      const start = now - (3 + rand() * 85) * DAY;
      const minutes = pick([4, 7, 12, 26, 48, 95, 140]);
      incidents.push({
        monitorId: row.id,
        reason: pick(["missed", "missed", "failed"] as const),
        startedAt: new Date(start),
        resolvedAt: new Date(start + minutes * MIN),
      });
    }
    if (m.status === "down") {
      incidents.push({
        monitorId: row.id,
        reason: m.reason ?? "missed",
        startedAt: new Date(now - (m.lastPingAgo ?? 0) + m.grace * 1000),
      });
    }
    if (incidents.length) await db.insert(monitorIncident).values(incidents);
  }
  return ids;
}

async function main() {
  await reset();
  const adminId = await createUser("Kaan", EMAIL);
  const teamIds = [
    await createUser("Deniz", "deniz@vante.example"),
    await createUser("Elif", "elif@vante.example"),
  ];

  const [org] = await db
    .insert(organization)
    .values({ slug: "vante", name: "Vante", createdAt: new Date(now - 95 * DAY) })
    .returning();
  if (!org) throw new Error("org insert failed");
  await db.insert(member).values([
    { organizationId: org.id, userId: adminId, role: "owner" },
    { organizationId: org.id, userId: teamIds[0]!, role: "admin" },
    { organizationId: org.id, userId: teamIds[1]!, role: "member" },
  ]);

  const botsKey = projectKey();
  const webKey = projectKey();
  const [bots] = await db
    .insert(project)
    .values({
      organizationId: org.id,
      slug: "bots",
      name: "Vante bots",
      shortPrefix: "VANTE",
      ingestKey: botsKey,
      statusEnabled: true,
      statusSlug: "vante",
      statusTitle: "Vante",
      statusDescription: "Live status of the Vante Discord bots and the vante.app API.",
      createdAt: new Date(now - 95 * DAY),
    })
    .returning();
  const [web] = await db
    .insert(project)
    .values({
      organizationId: org.id,
      slug: "website",
      name: "Website",
      shortPrefix: "WEB",
      ingestKey: webKey,
    })
    .returning();
  if (!bots || !web) throw new Error("project insert failed");

  const [discord] = await db
    .insert(alertChannel)
    .values({
      projectId: bots.id,
      name: "#staff-alerts",
      type: "discord",
      url: "https://discord.com/api/webhooks/1301234567890123456/demo-token-not-real",
      kinds: ["issue.new", "issue.regressed", "monitor.down", "monitor.up"],
    })
    .returning();
  await db.insert(alertChannel).values({
    projectId: bots.id,
    name: "Mainframe receiver",
    type: "webhook",
    url: "https://api.vante.example/faultline",
    secret: "whsec_ZGVtby1zZWNyZXQtbm90LXJlYWwtMDEyMzQ1",
    kinds: ["issue.new", "issue.regressed"],
  });

  await seedIssues(bots.id, botsKey, BOT_ISSUES);
  await seedIssues(web.id, webKey, WEB_ISSUES);
  await seedMonitors(bots.id);

  // The ingest above queued real alerts; mark them delivered, as a running worker would have.
  const queued = await db.select().from(notification).where(eq(notification.projectId, bots.id));
  for (const [i, n] of queued.entries()) {
    const at = new Date(now - (queued.length - i) * 37 * MIN);
    await db
      .update(notification)
      .set({
        status: "sent",
        attempts: i === 2 ? 2 : 1,
        lastStatus: 204,
        sentAt: at,
        createdAt: at,
        lastError: null,
      })
      .where(eq(notification.id, n.id));
  }
  if (discord) {
    await db.insert(notification).values([
      {
        projectId: bots.id,
        channelId: discord.id,
        kind: "monitor.down",
        summary: "Weekly model training is down",
        payload: {},
        status: "sent",
        attempts: 1,
        lastStatus: 204,
        sentAt: new Date(now - 5 * HOUR + 2 * MIN),
        createdAt: new Date(now - 5 * HOUR + 2 * MIN),
      },
      {
        projectId: bots.id,
        channelId: discord.id,
        kind: "monitor.down",
        summary: "Welcome bots is down",
        payload: {},
        status: "sent",
        attempts: 2,
        lastStatus: 204,
        lastError: null,
        sentAt: new Date(now - 11 * MIN),
        createdAt: new Date(now - 12 * MIN),
      },
    ]);
  }

  await db.insert(statusNotice).values([
    {
      projectId: bots.id,
      title: "Welcome bots are reconnecting to voice",
      body: "The welcome bots dropped out of the waiting rooms after a Discord voice gateway incident. They are rejoining one by one.",
      severity: "degraded",
      createdAt: new Date(now - 10 * MIN),
    },
    {
      projectId: bots.id,
      title: "Database maintenance",
      body: "PostgreSQL was upgraded to 17. Commands were paused for about four minutes.",
      severity: "maintenance",
      createdAt: new Date(now - 6 * DAY),
      resolvedAt: new Date(now - 6 * DAY + 4 * MIN),
    },
  ]);

  await db.insert(apiToken).values({
    organizationId: org.id,
    userId: adminId,
    name: "mainframe staff buttons",
    tokenHash: "seeded-demo-token-hash",
    prefix: "fla_8xQe2W",
    canWrite: true,
    lastUsedAt: new Date(now - 26 * MIN),
  });

  console.log(`Seeded the Vante demo.
  sign in:  ${EMAIL} / ${PASSWORD}
  DSN:      ${APP_URL.replace("://", `://${botsKey}@`)}
  status:   ${APP_URL}/status/vante`);
}

try {
  await main();
} finally {
  await database.close();
}
