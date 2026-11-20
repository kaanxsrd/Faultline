import { groundworkTables } from "@vantedev/groundwork/schema";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => tstz("created_at").notNull().defaultNow();
const id = () => uuid("id").primaryKey().defaultRandom();

/* ------------------------------------------------------------------ auth --
 * Tables used by Better Auth. Property names must match its model fields;
 * ids are text because Better Auth generates them.
 */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: tstz("expires_at").notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: tstz("access_token_expires_at"),
    refreshTokenExpiresAt: tstz("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: tstz("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/* --------------------------------------------------------- organizations -- */

export const roleEnum = pgEnum("member_role", ["owner", "admin", "member"]);

export const organization = pgTable("organization", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const member = pgTable(
  "member",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull().default("member"),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId] }),
    index("member_user_idx").on(t.userId),
  ],
);

export const invitation = pgTable("invitation", {
  id: id(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull().default("member"),
  /** SHA-256 of the token in the invite link. */
  tokenHash: text("token_hash").notNull().unique(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  expiresAt: tstz("expires_at").notNull(),
  acceptedAt: tstz("accepted_at"),
  createdAt: createdAt(),
});

/** Personal tokens for the REST API, scoped to one organization. */
export const apiToken = pgTable(
  "api_token",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    /** First characters, shown in the list so a token can be recognised. */
    prefix: text("prefix").notNull(),
    canWrite: boolean("can_write").notNull().default(false),
    lastUsedAt: tstz("last_used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("api_token_org_idx").on(t.organizationId)],
);

/* -------------------------------------------------------------- projects -- */

export const project = pgTable(
  "project",
  {
    id: id(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    /** Issue ids read `VANTE-12`. */
    shortPrefix: text("short_prefix").notNull(),
    issueCounter: integer("issue_counter").notNull().default(0),
    /** The ingest-only key in the DSN. */
    ingestKey: text("ingest_key").notNull().unique(),
    retentionDays: integer("retention_days").notNull().default(30),
    /** A ping for an unknown slug creates the monitor (hourly, 5 minutes grace). */
    autoCreateMonitors: boolean("auto_create_monitors").notNull().default(true),
    statusEnabled: boolean("status_enabled").notNull().default(false),
    statusSlug: text("status_slug").unique(),
    statusTitle: text("status_title"),
    statusDescription: text("status_description"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("project_org_slug_idx").on(t.organizationId, t.slug)],
);

/* ---------------------------------------------------------------- issues -- */

export const issueStatusEnum = pgEnum("issue_status", ["unresolved", "resolved", "muted"]);
export const levelEnum = pgEnum("level", ["fatal", "error", "warning", "info"]);

export const issue = pgTable(
  "issue",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    shortNumber: integer("short_number").notNull(),
    fingerprint: text("fingerprint").notNull(),
    title: text("title").notNull(),
    culprit: text("culprit"),
    level: levelEnum("level").notNull(),
    status: issueStatusEnum("status").notNull().default("unresolved"),
    /** Muted issues unmute themselves at this time; null mutes until unmuted. */
    mutedUntil: tstz("muted_until"),
    resolvedAt: tstz("resolved_at"),
    regressedAt: tstz("regressed_at"),
    firstSeen: tstz("first_seen").notNull(),
    lastSeen: tstz("last_seen").notNull(),
    count: bigint("count", { mode: "number" }).notNull().default(0),
    firstRelease: text("first_release"),
    lastRelease: text("last_release"),
    /** The latest event's tags, for the list view. */
    lastTags: jsonb("last_tags").$type<Record<string, string>>().notNull().default({}),
  },
  (t) => [
    uniqueIndex("issue_fingerprint_idx").on(t.projectId, t.fingerprint),
    uniqueIndex("issue_short_idx").on(t.projectId, t.shortNumber),
    index("issue_list_idx").on(t.projectId, t.status, t.lastSeen.desc()),
  ],
);

export const event = pgTable(
  "event",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    /** The SDK's id; resending it is a no-op. */
    eventId: text("event_id").notNull(),
    occurredAt: tstz("occurred_at").notNull(),
    receivedAt: tstz("received_at").notNull().defaultNow(),
    level: levelEnum("level").notNull(),
    release: text("release"),
    environment: text("environment"),
    userId: text("user_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    uniqueIndex("event_dedupe_idx").on(t.projectId, t.eventId),
    index("event_issue_idx").on(t.issueId, t.receivedAt.desc()),
    index("event_received_idx").on(t.receivedAt),
  ],
);

/** Event counts per issue per hour, for sparklines and charts. */
export const issueHourly = pgTable(
  "issue_hourly",
  {
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    hour: tstz("hour").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.issueId, t.hour] }),
    index("issue_hourly_project_idx").on(t.projectId, t.hour),
  ],
);

/* -------------------------------------------------------------- monitors -- */

export const monitorStatusEnum = pgEnum("monitor_status", ["new", "up", "down", "paused"]);
export const scheduleKindEnum = pgEnum("schedule_kind", ["interval", "cron"]);
export const pingKindEnum = pgEnum("ping_kind", ["success", "start", "fail"]);
export const downReasonEnum = pgEnum("down_reason", ["missed", "failed", "timeout"]);

export const monitor = pgTable(
  "monitor",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    /** For `/hb/<token>`, which needs no project key. */
    token: text("token").notNull().unique(),
    scheduleKind: scheduleKindEnum("schedule_kind").notNull().default("interval"),
    intervalSeconds: integer("interval_seconds"),
    cron: text("cron"),
    timezone: text("timezone").notNull().default("UTC"),
    graceSeconds: integer("grace_seconds").notNull().default(300),
    /** A start ping not followed by a finish within this is a timeout. */
    maxRuntimeSeconds: integer("max_runtime_seconds"),
    status: monitorStatusEnum("status").notNull().default("new"),
    downReason: downReasonEnum("down_reason"),
    /** Shown on the project's public status page. */
    isPublic: boolean("is_public").notNull().default(false),
    lastPingAt: tstz("last_ping_at"),
    lastStartAt: tstz("last_start_at"),
    lastDurationMs: integer("last_duration_ms"),
    /** Goes down if no success ping arrives before this. */
    dueAt: tstz("due_at"),
    /** Goes down if a started run has not finished by this. */
    runDeadlineAt: tstz("run_deadline_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("monitor_slug_idx").on(t.projectId, t.slug),
    index("monitor_due_idx").on(t.dueAt).where(sql`${t.status} <> 'paused'`),
  ],
);

export const ping = pgTable(
  "ping",
  {
    id: id(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitor.id, { onDelete: "cascade" }),
    kind: pingKindEnum("kind").notNull(),
    receivedAt: tstz("received_at").notNull().defaultNow(),
    durationMs: integer("duration_ms"),
    exitCode: integer("exit_code"),
    /** The tail of the job's output, if it sent one (10 KB at most). */
    body: text("body"),
    sourceIp: text("source_ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("ping_monitor_idx").on(t.monitorId, t.receivedAt.desc())],
);

/** One row per outage; feeds uptime numbers and the status page bars. */
export const monitorIncident = pgTable(
  "monitor_incident",
  {
    id: id(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitor.id, { onDelete: "cascade" }),
    reason: downReasonEnum("reason").notNull(),
    startedAt: tstz("started_at").notNull(),
    resolvedAt: tstz("resolved_at"),
  },
  (t) => [index("monitor_incident_idx").on(t.monitorId, t.startedAt.desc())],
);

/* ---------------------------------------------------------------- alerts -- */

export const channelTypeEnum = pgEnum("channel_type", ["discord", "webhook"]);
export const notificationStatusEnum = pgEnum("notification_status", ["pending", "sent", "failed"]);

export const alertChannel = pgTable(
  "alert_channel",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: channelTypeEnum("type").notNull(),
    url: text("url").notNull(),
    /** Standard Webhooks secret for `webhook` channels. */
    secret: text("secret"),
    kinds: text("kinds").array().notNull(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("alert_channel_project_idx").on(t.projectId)],
);

/** The outbox. The worker delivers these with retries and keeps the result. */
export const notification = pgTable(
  "notification",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => alertChannel.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    summary: text("summary").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: notificationStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: tstz("next_attempt_at").notNull().defaultNow(),
    lastStatus: integer("last_status"),
    lastError: text("last_error"),
    sentAt: tstz("sent_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("notification_due_idx").on(t.nextAttemptAt).where(sql`${t.status} = 'pending'`),
    index("notification_project_idx").on(t.projectId, t.createdAt.desc()),
  ],
);

/* ----------------------------------------------------------- status page -- */

export const noticeSeverityEnum = pgEnum("notice_severity", [
  "info",
  "maintenance",
  "degraded",
  "outage",
]);

export const statusNotice = pgTable(
  "status_notice",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    severity: noticeSeverityEnum("severity").notNull().default("info"),
    createdAt: createdAt(),
    resolvedAt: tstz("resolved_at"),
  },
  (t) => [index("status_notice_project_idx").on(t.projectId, t.createdAt.desc())],
);

/* ------------------------------------------------------------ rate limits --
 * groundwork's counters, shared by every web instance through Postgres. The
 * table comes from groundwork and is migrated with the rest of this schema.
 */

export const { rateLimits } = groundworkTables();
