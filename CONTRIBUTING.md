# Contributing

Thanks for helping. Issues and pull requests are welcome; for anything large, open an issue first so we can agree on the shape.

## Setup

See [Develop](README.md#develop). You need Bun 1.3+ and PostgreSQL (Docker Compose starts one on port 5434).

## Before you push

```sh
bun run check
```

That runs Biome (lint and format), TypeScript in every package and all tests. The database tests in `packages/db/src/ops` run when `TEST_DATABASE_URL` points at a migrated database other than your development one (they move clocks forward and would mark your demo monitors down); CI always runs them.

End-to-end tests run against a running instance with the demo data:

```sh
bun run db:seed && bun run build
bun run --cwd apps/web start   # in another terminal
bun run test:e2e
```

They walk a new account through onboarding, errors, monitors, alerts, tokens and a status page, and check that every page fits a phone screen without sideways scrolling.

## Conventions

- **TypeScript strict**, no `any`, no non-null assertions outside tests and the seed.
- **Biome** formats; don't hand-format. `bun run check:fix` applies fixes.
- **Where code goes**: pure logic with no I/O in `packages/core` (and a test next to it); anything that reads or writes the database and is shared by the web app and the worker in `packages/db/src/ops`; web-only code in `apps/web/lib`.
- **The SDK and CLI have no runtime dependencies.** Keep it that way; they run inside other people's processes.
- **Copy** in the UI and docs is plain, specific and calm. Say what happened and what to do.

## Database changes

1. Edit `packages/db/src/schema.ts`.
2. `bun run db:generate` writes a migration to `packages/db/migrations`. Read it.
3. `bun run db:migrate` applies it locally.
4. Commit the schema change and the migration together.

Migrations must be additive within a major version (add columns with defaults, add tables, add indexes concurrently where it matters); a release must be able to roll back one version.

## Docs

The docs are MDX pages under `apps/web/app/docs`, listed in `apps/web/lib/docs-nav.ts`. The search box (⌘K) reads `apps/web/lib/docs-index.json`: run `bun run docs:index` after adding a page or changing a `##` heading. `bun run test` fails while the index is stale.

## Images

`bun run readme:images` regenerates everything in `docs/assets` from a seeded local instance. Run it when a change alters a screenshot.

## Releasing the packages

Bump the version in `packages/sdk/package.json` (and `SDK_VERSION` in `src/client.ts`) or `cli/package.json`, add a CHANGELOG entry, then push a tag: `sdk-v1.0.1` or `cli-v1.0.1`. The publish workflow builds, tests and publishes to npm with provenance.
