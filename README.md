<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.webp">
  <img alt="Faultline: Catch every error. Miss no cron." src="docs/assets/banner-light.webp" width="100%">
</picture>

<br>

**Error tracking and heartbeat monitoring for Discord bots and background jobs. Grouped errors with the context that matters, missed-cron alerts in Discord, and a public status page.**

<br>

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Bun](https://img.shields.io/badge/runtime-Bun-f9f1e1?style=flat-square&logo=bun&logoColor=black)](https://bun.sh)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle-4169e1?style=flat-square&logo=postgresql&logoColor=white)](https://orm.drizzle.team)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
<br>
[![SDK](https://img.shields.io/badge/SDK-%40vantedev%2Ffaultline--sdk-cb3837?style=flat-square&logo=npm&logoColor=white)](packages/sdk/README.md)
[![CLI](https://img.shields.io/badge/CLI-%40vantedev%2Ffaultline--cli-cb3837?style=flat-square&logo=npm&logoColor=white)](cli/README.md)
[![Discord ready](https://img.shields.io/badge/Discord-alerts_%26_helpers-5865f2?style=flat-square&logo=discord&logoColor=white)](https://faultline.vante.app/docs/discord-bots)
[![Standard Webhooks](https://img.shields.io/badge/webhooks-signed-e5532d?style=flat-square&logo=webauthn&logoColor=white)](https://www.standardwebhooks.com)
[![OpenAPI](https://img.shields.io/badge/API-OpenAPI_3.0-6ba539?style=flat-square&logo=openapiinitiative&logoColor=white)](api/openapi.yaml)
[![Biome](https://img.shields.io/badge/lint-Biome-60a5fa?style=flat-square&logo=biome&logoColor=white)](https://biomejs.dev)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-e5532d?style=flat-square)](LICENSE)

**[Website](https://faultline.vante.app)** ·
**[Docs](https://faultline.vante.app/docs)** ·
**[SDK](https://faultline.vante.app/docs/sdk)** ·
**[Heartbeats](https://faultline.vante.app/docs/heartbeats)** ·
**[CLI](https://faultline.vante.app/docs/cli)** ·
**[API](https://faultline.vante.app/docs/api)** ·
**[Self-hosting](docs/deployment.md)** ·
**[Changelog](CHANGELOG.md)**

</div>

<br>

<img alt="The Faultline home page: 'Catch every error. Miss no cron.' next to a failed cron run and the alerts it caused" src="docs/assets/screenshot-home.webp" width="100%">

<table>
  <tr>
    <td width="50%"><img alt="The issue list: errors from several Discord bots, grouped, with tags, 24-hour sparklines, counts and regression badges" src="docs/assets/screenshot-issues.webp"></td>
    <td width="50%"><img alt="An issue: a TypeError in the promote command with its stack trace, event chart and tag facets for bot, command and guild" src="docs/assets/screenshot-issue.webp"></td>
  </tr>
  <tr>
    <td align="center"><sub>Every error grouped into one issue, wherever it is thrown from.</sub></td>
    <td align="center"><sub>The stack, the command, the guild and the user, in one place.</sub></td>
  </tr>
</table>

## Why

Things break in two ways. **Code throws**, and the error scrolls past in a log nobody is reading. **Jobs stop running**, and nothing is logged at all, because a job that never ran writes no log. A bot fleet has plenty of both: commands that fail for one guild, a weekly training job on a Mac that went to sleep, a giveaway sweep that died with its process.

Faultline catches both, groups them, and tells your staff channel.

## Features

<table>
  <tr>
    <td width="50%" valign="top">

**Errors, grouped**<br>
Fingerprinted by type and in-app frames, never by line number, so one bug stays one issue across deploys. Counts, first and last seen, releases, and regressions when a resolved issue comes back.

</td>
    <td width="50%" valign="top">

**Context from your bots**<br>
Tag events with the bot, command, guild and user. `interactionContext()` and `messageContext()` turn discord.js objects into context in one call; facets show which command is on fire.

</td>
  </tr>
  <tr>
    <td valign="top">

**Heartbeat monitors**<br>
Interval or five-field cron schedules in any time zone, with grace periods and max run times. Missed, failed and stuck jobs go down; the next good ping brings them back with the downtime.

</td>
    <td valign="top">

**A one-line cron wrapper**<br>
`faultline run <monitor> -- <command>` sends start and finish pings, reports the exit code and the last 10 KB of output, and exits with the command's code.

</td>
  </tr>
  <tr>
    <td valign="top">

**Alerts that arrive**<br>
Discord webhooks and signed JSON webhooks (Standard Webhooks) from a transactional outbox, with retries, backoff, `429` handling and a full delivery log.

</td>
    <td valign="top">

**A public status page**<br>
Pick the monitors your users care about: 90 days of uptime bars, notices for maintenance and incidents, and a JSON feed for your bot's `/status` command.

</td>
  </tr>
  <tr>
    <td valign="top">

**API and CLI**<br>
A REST API described by [OpenAPI](api/openapi.yaml) and a CLI to list, resolve and mute issues. Declare monitors in code with an idempotent `PUT` on deploy.

</td>
    <td valign="top">

**Small enough to run yourself**<br>
Next.js, a Bun worker and PostgreSQL. No Redis, no queue to babysit: the worker claims rows with `SKIP LOCKED`, so two of them are as safe as one.

</td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img alt="The monitors list: bots that ping every minute, cron jobs with time zones, the last 30 runs as bars and 30-day uptime; the weekly model training is down because it failed" src="docs/assets/screenshot-monitors.webp"></td>
    <td width="50%"><img alt="A monitor: the weekly model training, down because the last run failed, with its pings, exit codes, output and ping URL snippets" src="docs/assets/screenshot-monitor.webp"></td>
  </tr>
  <tr>
    <td align="center"><sub>Every job that should run, and whether it did.</sub></td>
    <td align="center"><sub>Exit codes and the output tail, right next to the schedule.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img alt="The public status page: welcome bots degraded with a notice, and 90-day uptime bars for each bot" src="docs/assets/screenshot-status-light.webp"></td>
    <td width="50%"><img alt="The alerts page: a Discord channel and a signed webhook, with the delivery log of new issue, regression and monitor alerts" src="docs/assets/screenshot-alerts.webp"></td>
  </tr>
  <tr>
    <td align="center"><sub>A status page your users can check instead of your DMs.</sub></td>
    <td align="center"><sub>Discord or your own bot, with every attempt logged.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img alt="The organization overview: open issues, events in the last 24 hours, monitors up and down, alerts sent, an event volume chart and what needs attention" src="docs/assets/screenshot-overview.webp"></td>
    <td width="50%"><img alt="The documentation: the heartbeat monitors guide next to the docs navigation" src="docs/assets/screenshot-docs.webp"></td>
  </tr>
  <tr>
    <td align="center"><sub>What broke, or did not run, across every project.</sub></td>
    <td align="center"><sub>Guides for the SDK, Discord bots, heartbeats, the CLI and the API.</sub></td>
  </tr>
</table>

<img alt="Faultline on a phone: the issue list, a failed monitor and the public status page" src="docs/assets/screenshot-mobile.webp" width="100%">

<p align="center"><sub>Works on a phone too, for when the alert lands at 3 a.m.</sub></p>

## Quick start

Create a project at **[faultline.vante.app](https://faultline.vante.app)** and copy its DSN. Then, in your bot:

```sh
bun add @vantedev/faultline-sdk
```

```ts
import { init } from "@vantedev/faultline-sdk";
import { interactionContext } from "@vantedev/faultline-sdk/discord";

const faultline = init({
  dsn: process.env.FAULTLINE_DSN,
  release: process.env.GIT_SHA,
  tags: { bot: "mainframe" },
});

client.on("interactionCreate", async (interaction) => {
  try {
    await router.handle(interaction);
  } catch (err) {
    faultline.capture(err, interactionContext(interaction));
  }
});

// Scheduled work: start and finish pings, failures captured.
await faultline.monitor("giveaway-sweep", () => endExpiredGiveaways());
```

Uncaught exceptions and unhandled rejections are reported from the moment `init` runs. For jobs outside your app, wrap the command:

```sh
npm install -g @vantedev/faultline-cli
faultline run model-training -- bun run train:model
```

<img alt="A failed weekly training run in the terminal, followed by a 'Monitor down' alert and a 'New issue' alert in a staff channel" src="docs/assets/alerts.webp" width="100%">

## Install

| Package                                             | Command                                  | What                                                                    |
| --------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------- |
| [`@vantedev/faultline-sdk`](packages/sdk/README.md) | `bun add @vantedev/faultline-sdk`        | Errors, context, breadcrumbs and heartbeats for Bun and Node.js 18+     |
| [`@vantedev/faultline-cli`](cli/README.md)          | `npm install -g @vantedev/faultline-cli` | `run` and `ping` for cron jobs; `issues`, `resolve`, `mute`, `monitors` |

Both have no runtime dependencies. Anything that can send HTTP can use Faultline without them: `POST /api/v1/ingest` for events, `curl https://…/hb/<token>` for heartbeats.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.webp">
  <img alt="Bots, cron jobs and any HTTP client send to Faultline, which groups errors, watches deadlines and delivers alerts to the dashboard, Discord, signed webhooks and the status page" src="docs/assets/flow-light.webp" width="100%">
</picture>

<details>
<summary><b>Services and data</b></summary>

<br>

```mermaid
flowchart LR
  sdk([@vantedev/faultline-sdk]) -->|POST /api/v1/ingest| web
  cli([faultline run]) -->|/hb/…| web
  curl([curl, uptime tools]) -->|/hb/…| web
  browser([Dashboard, status page]) --> web
  web[Web · Next.js] --> pg[(PostgreSQL)]
  worker[Worker · Bun] --> pg
  worker -->|alerts, with retries| out([Discord, your webhook])
```

- The **web app** (Next.js) ingests events and pings, groups errors, and serves the dashboard, docs, REST API and status pages. State changes and the alerts they cause are written in the same transaction.
- The **worker** (Bun) marks monitors down when their deadline passes, delivers queued alerts with backoff, unmutes expired mutes and applies retention.
- **PostgreSQL** holds everything, including the alert outbox. There is nothing else to run.

More in [architecture](docs/architecture.md).

</details>

## Self-host

On a host with Docker, ports 80 and 443 open and a DNS record pointing at it:

```sh
git clone https://github.com/kaanxsrd/faultline && cd faultline
cp deploy/production.env.example .env.production   # domain and secrets
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

That starts Caddy with automatic HTTPS, the web app, the worker and PostgreSQL, and runs migrations first. The [deployment guide](docs/deployment.md) covers configuration, health checks, backups and upgrades.

## Develop

Requires [Bun](https://bun.sh) 1.3+ and Docker (or any PostgreSQL 16+).

```sh
cp .env.example .env
docker compose up -d     # PostgreSQL on :5434
bun install
bun run db:migrate
bun run db:seed          # demo org: admin@faultline.local / faultline-dev-password
bun run dev              # web :3000, worker :8081
```

The seed loads a fleet of Discord bots with issues, monitors, incidents, alerts and a status page at `/status/vante`.

<details>
<summary><b>Scripts</b></summary>

<br>

| Command                 | What it does                                                        |
| ----------------------- | ------------------------------------------------------------------- |
| `bun run dev`           | Web app and worker with hot reload                                  |
| `bun run check`         | Biome, TypeScript in every package, and all tests                   |
| `bun run test`          | Unit tests, plus database tests when `TEST_DATABASE_URL` is set     |
| `bun run test:e2e`      | Playwright: the full flow on desktop, and every page at phone width |
| `bun run build`         | Builds the SDK, the CLI and the web app                             |
| `bun run check:fix`     | Applies Biome fixes                                                 |
| `bun run db:migrate`    | Applies migrations                                                  |
| `bun run db:seed`       | Loads the demo data (safe to re-run)                                |
| `bun run db:generate`   | Generates a migration from schema changes                           |
| `bun run db:studio`     | Opens Drizzle Studio                                                |
| `bun run readme:images` | Regenerates the images in `docs/assets` from a seeded instance      |

</details>

<details>
<summary><b>Repository layout</b></summary>

<br>

```text
apps/web          Next.js: marketing site, docs, auth, dashboard, ingest, heartbeats, REST API, status pages
services/worker   Bun: missed heartbeats, alert delivery, mute expiry, retention
packages/sdk      @vantedev/faultline-sdk: the client library (npm)
packages/core     Grouping, cron schedules, alert payloads and webhook signing
packages/db       Drizzle schema, migrations, seed, and the ingest/heartbeat/delivery operations
cli               @vantedev/faultline-cli: run, ping, issues, resolve, mute, monitors (npm)
api/openapi.yaml  The REST API contract
deploy            Caddyfile and the production environment template
scripts           README image generation
docs              Architecture, deployment and the README images
```

</details>

## Documentation

| Guide                                                         | What's inside                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| [Getting started](https://faultline.vante.app/docs)           | A project, an error, a heartbeat and an alert in five minutes |
| [Discord bots](https://faultline.vante.app/docs/discord-bots) | Router wrappers, tags, staff-channel buttons and `/status`    |
| [SDK reference](https://faultline.vante.app/docs/sdk)         | `init`, `capture`, `scope`, `monitor` and every option        |
| [Grouping](https://faultline.vante.app/docs/grouping)         | Fingerprints, issue states and retention                      |
| [Heartbeats](https://faultline.vante.app/docs/heartbeats)     | Schedules, grace, ping URLs, monitors as code                 |
| [CLI](https://faultline.vante.app/docs/cli)                   | `run` for cron and launchd, and triage from the terminal      |
| [Alerts](https://faultline.vante.app/docs/alerts)             | Discord, signed webhooks, retries and verification            |
| [Status pages](https://faultline.vante.app/docs/status-pages) | Components, notices and the JSON feed                         |
| [API reference](https://faultline.vante.app/docs/api)         | Every endpoint, from [`api/openapi.yaml`](api/openapi.yaml)   |
| [Architecture](docs/architecture.md)                          | Services, data model and design decisions                     |
| [Deployment](docs/deployment.md)                              | Self-hosting, configuration, backups and upgrades             |
| [Contributing](CONTRIBUTING.md)                               | Conventions, database changes and tests                       |
| [Security policy](SECURITY.md)                                | How to report a vulnerability                                 |

## License

[GNU General Public License v3.0](LICENSE) © Vante. Faultline is free software: you can redistribute and modify it under the terms of the GPL, version 3. It comes with no warranty.

<div align="center">
<br>
<sub>Built for everyone whose cron job quietly stopped running.</sub>
</div>
