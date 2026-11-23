# Deployment

Faultline runs as three containers (web, worker, PostgreSQL) behind Caddy. Everything durable is in PostgreSQL.

## Docker Compose

On a host with Docker, ports 80 and 443 open and a DNS record for your domain pointing at it:

```sh
git clone https://github.com/kaanxsrd/faultline && cd faultline
cp deploy/production.env.example .env.production
```

Fill in `.env.production`:

```sh
DOMAIN=faultline.example.com
BETTER_AUTH_SECRET=$(openssl rand -base64 32)
POSTGRES_PASSWORD=$(openssl rand -hex 24)
```

Then:

```sh
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

Caddy gets a certificate for `DOMAIN`, the web container applies migrations and starts, and the worker starts after it. Open `https://<DOMAIN>`, create the first account, then set `ALLOW_SIGNUPS=false` and run the same command again. Invite links keep working.

## Configuration

| Variable              | Required | Default                 |                                                      |
| --------------------- | -------- | ----------------------- | ---------------------------------------------------- |
| `DATABASE_URL`        | yes      |                         | PostgreSQL 16+                                       |
| `APP_URL`             | yes      | `http://localhost:3000` | Public URL; DSNs, ping URLs and alert links use it   |
| `BETTER_AUTH_SECRET`  | yes      |                         | 32+ random characters; also keys rate-limit counters |
| `ALLOW_SIGNUPS`       |          | `true`                  | `false` closes sign-up                               |
| `WORKER_TICK_SECONDS` |          | `10`                    | Deadline and outbox check interval                   |
| `WORKER_PORT`         |          | `8081`                  | Worker health check port                             |
| `FAULTLINE_DSN`       |          |                         | Lets the worker report its own errors                |

Alert URLs must use `https://` unless `APP_URL` itself is `http://`.

## Health checks

| Check                        | Healthy when                            |
| ---------------------------- | --------------------------------------- |
| `GET /healthz` (web)         | The database answers                    |
| `GET :8081/healthz` (worker) | A tick completed within three intervals |

The compose file wires both into Docker health checks. Also point an outside uptime checker at `/healthz`: Faultline cannot tell you that Faultline is down.

## Backups

```sh
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U faultline -Fc faultline > faultline-$(date +%F).dump
```

Wrap it in `faultline run` (pointed at another Faultline, or this one) so a skipped backup is noticed:

```sh
0 4 * * *  faultline run db-backup -- /opt/faultline/backup.sh
```

Restore with `pg_restore --clean --if-exists -d faultline`.

## Upgrades

```sh
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Migrations run before the web app starts. They are additive within a major version, so rolling back the code one release is safe.

## Scaling

- **Web** is stateless; run several behind Caddy. Rate limits are counted in Postgres (groundwork's `gw_rate_limits` table), so they hold across instances. The worker deletes expired counters with its hourly retention.
- **Worker**: run two for redundancy. Rows are claimed with `SKIP LOCKED`; there is no leader to elect.
- **Database**: the hot paths are indexed (`issue (project, fingerprint)`, `monitor (due_at)` for unpaused monitors, `notification (next_attempt_at)` for pending ones). Lower `retention_days` on chatty projects to keep `event` small.

## Without Docker

Requires Bun 1.3+ and PostgreSQL 16+.

```sh
bun install --frozen-lockfile
DATABASE_URL=… bun packages/db/src/migrate.ts
bun run build
cd apps/web && bun --bun next start --port 3000   # with the variables above
bun services/worker/src/main.ts                   # in another process
```

Use systemd, launchd or your process manager of choice for both.
