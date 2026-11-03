# Architecture

Faultline is a Next.js app, a Bun worker and PostgreSQL. This page explains how the pieces fit and why they are shaped the way they are.

## Services

| Service    | Code              | Job                                                                                 |
| ---------- | ----------------- | ----------------------------------------------------------------------------------- |
| Web        | `apps/web`        | Dashboard, docs, auth, `POST /api/v1/ingest`, `/hb/*` pings, REST API, status pages |
| Worker     | `services/worker` | Missed heartbeats, alert delivery with retries, expired mutes, retention            |
| PostgreSQL |                   | All state, including the alert outbox                                               |

The domain logic that both processes need (ingest, heartbeat state changes, the outbox and delivery) lives in `packages/db/src/ops`, next to the schema it writes. Pure logic with no database (fingerprints, cron, schedules, alert payloads, webhook signing) is in `packages/core` and is unit-tested without one.

## Data model

```text
organization ─┬─ member ── user (Better Auth: user, session, account, verification)
              ├─ invitation
              ├─ api_token
              └─ project ─┬─ issue ─┬─ event
                          │         └─ issue_hourly
                          ├─ monitor ─┬─ ping
                          │           └─ monitor_incident
                          ├─ alert_channel ── notification
                          └─ status_notice
```

- **issue** is one row per `(project, fingerprint)`. Counters (`count`, `last_seen`, `last_tags`) are updated in place under a row lock, so a burst of the same error is cheap to read later.
- **event** keeps the raw payload as `jsonb` for the issue page, de-duplicated on `(project, event_id)` so an SDK retry never double counts. Events expire per project; issues do not.
- **issue_hourly** holds counts per issue per hour for sparklines and charts, so lists never scan events.
- **monitor** carries its own state: `status`, `due_at` (no success ping after this means down) and `run_deadline_at` (a started run must finish by this). The worker only needs `due_at < now()`.
- **monitor_incident** is one row per outage and feeds uptime percentages and the status page's daily bars.
- **notification** is the outbox: one row per alert per channel, with attempts, the next attempt time, and the last status and error.

## Ingest

`POST /api/v1/ingest` takes up to 50 events. Each event is validated with zod, then handled in its own transaction:

1. Skip it if `(project, event_id)` already exists.
2. Compute the fingerprint (`packages/core/src/fingerprint.ts`): an explicit `fingerprint` if sent; else the exception type and the file and function of the innermost five in-app frames; else the type and a message with numbers, ids, snowflakes, UUIDs, URLs and quoted values masked. Line numbers never count.
3. `SELECT … FOR UPDATE` the issue. If there is none, bump the project's issue counter for the short id and insert it; if it was resolved, flip it back to unresolved and mark the regression.
4. Insert the event and upsert the hourly bucket.
5. For a new issue or a regression, insert notifications for every subscribed channel.

Because step 5 is in the same transaction as step 3, an alert exists if and only if the change that caused it was committed. A crash between the two cannot lose an alert or send one for a change that rolled back.

## Heartbeats

A ping (`/hb/<token>` or `/hb/<project key>/<slug>`) locks the monitor row and:

- **start**: records `last_start_at`, and `run_deadline_at` if the monitor has a max run time.
- **success**: records the duration since the start ping, sets `due_at` to the next expected run plus grace, and if the monitor was down, closes the incident and queues a recovery alert.
- **fail** (or a non-zero exit code): the same bookkeeping, then the monitor goes down with reason `failed`, and the ping body (the job's output tail) goes into the alert.

The next expected run is `last ping + interval`, or the next match of the cron expression after the ping, evaluated in the monitor's time zone (`packages/core/src/cron.ts`). The evaluator walks forward minute by minute but skips whole hours and days that cannot match, so a yearly schedule resolves in a few thousand steps.

## The worker

Every `WORKER_TICK_SECONDS`:

1. **Overdue monitors**: `SELECT … WHERE status IN ('new','up') AND (due_at < now() OR run_deadline_at < now()) FOR UPDATE SKIP LOCKED`, mark them down (`missed` or `timeout`), open an incident and queue an alert, all in one transaction.
2. **Expired mutes**: muted issues past `muted_until` go back to unresolved.
3. **Delivery**: claim due notifications with `SKIP LOCKED` in a short transaction that only pushes `next_attempt_at` two minutes ahead, then send outside it. A worker that dies mid-send leaves the row to be retried. Retries back off 10 s, 1 min, 5 min, 30 min, 2 h; a `429` waits as long as asked; other `4xx` stop at once.
4. **Retention**, hourly: events past each project's retention, pings and hourly buckets past 90 days, notifications past 30 days.

Every claim uses `SKIP LOCKED` and every write is idempotent, so running a second worker removes the single point of failure without coordination.

## Alerts

Payloads are built in `packages/core/src/alerts.ts`. Discord gets embeds with mentions disabled. Webhooks get JSON signed per [Standard Webhooks](https://www.standardwebhooks.com): `webhook-id`, `webhook-timestamp`, and `webhook-signature: v1,<base64 HMAC-SHA256 of id.timestamp.body>`. `@vantedev/faultline-sdk/webhooks` verifies it, constant-time and with a five-minute replay window.

## Auth and access

[Better Auth](https://www.better-auth.com) handles accounts and sessions (email and password; `ALLOW_SIGNUPS=false` closes sign-up). Organizations, members, invitations and API tokens are Faultline's own tables. Every dashboard page resolves the organization through the signed-in user's membership, so a slug from another organization is a 404, never a leak.

Credentials are split by blast radius:

| Credential     | Prefix   | Stored  | Can                                                                          |
| -------------- | -------- | ------- | ---------------------------------------------------------------------------- |
| Project key    | `flp_`   | plain   | Send events and pings to one project. Nothing else.                          |
| Monitor token  | `flm_`   | plain   | Ping one monitor.                                                            |
| API token      | `fla_`   | SHA-256 | Read one organization; with write access, resolve, mute and manage monitors. |
| Webhook secret | `whsec_` | plain   | Sign alerts to one channel.                                                  |

Project keys and monitor tokens are meant to sit in a bot's `.env` or a crontab, so they can do nothing but report.

## Decisions

- **PostgreSQL only.** An outbox table with `SKIP LOCKED` is a durable queue; a separate broker would add a second thing to back up and monitor for no gain at this scale.
- **One transaction per event**, not per batch: a malformed event never costs the rest of the batch, and per-issue row locks keep concurrent ingest of the same error correct.
- **No line numbers in fingerprints.** Grouping that changes on every deploy trains people to ignore alerts.
- **Monitors go down if they never ping.** A job that was never wired up is a job that is not running.
- **The SDK has no dependencies and never throws.** It runs inside the process it watches; it must not be the thing that breaks it.
