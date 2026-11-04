# Changelog

All notable changes to Faultline. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org).

## [Unreleased]

### Added

- Docs search: ⌘K, Ctrl+K or `/` searches every docs page and section heading from anywhere on the site, with arrow-key navigation.
- Bulk actions on the issue list: tick issues (shift-click for a range, or all at once) to resolve, mute or reopen them together.
- A menu on phones and tablets in the site header, with every link, GitHub and sign-in.

### Changed

- The site header shows which section you are in, keeps every control the same height, and moves GitHub, search and the theme toggle together on the right.
- The header, footer, landing page and docs share one container, so their edges line up at every width; the docs sidebar text lines up with the logo.

### Fixed

- The dashboard's issue status action validates its input, like the REST API does.

## [1.1.0] - 2026-11-03

### Changed

- The npm packages are now `@vantedev/faultline-sdk` and `@vantedev/faultline-cli`. The command is still `faultline`.
- Faultline is licensed under the GNU General Public License v3.0.
- The SDK and CLI build on Windows.

### Added

- Syntax highlighting in every code block (docs, dashboard and site) with a Faultline colour theme, language labels, terminal-style shell panels with `$` prompts, and a coloured hero terminal.
- Mobile support: a collapsible menu in the dashboard, stacked issue and monitor lists, a docs menu on phones, and layouts that never scroll sideways.
- Playwright end-to-end tests: a new account through onboarding, errors, monitors, alerts, tokens and a status page, plus phone-width checks on every page. They run in CI.

## [1.0.0] - 2026-11-03

### Added

- Error tracking: ingest API with batching, de-duplication by event id, grouping by type and in-app frames, issue short ids, regressions, resolve and timed mutes.
- Issue pages with stack traces (library frames folded), causes, breadcrumbs, tag facets, users affected, 14-day charts and releases.
- Heartbeat monitors with interval and five-field cron schedules in any IANA time zone, grace periods, max run times, start/success/fail/exit-code pings, output tails, durations, incidents and uptime.
- Monitors that create themselves on first ping, and an idempotent `PUT` to declare them in code.
- Alerts to Discord webhooks and Standard Webhooks-signed JSON, from a transactional outbox with retries, backoff and a delivery log.
- Public status pages with 90-day uptime bars, notices and a JSON feed.
- Organizations with owners, admins and members, invite links, and read or read-write API tokens.
- REST API described by `api/openapi.yaml`.
- `@vantedev/faultline-sdk` 1.0.0 for Bun and Node.js 18+, with Discord helpers and webhook verification.
- `@vantedev/faultline-cli` 1.0.0 with `run`, `ping`, `issues`, `resolve`, `mute`, `unresolve` and `monitors`.
- Docker Compose deployment with Caddy, and a demo seed.
