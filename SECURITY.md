# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through [GitHub's security advisories](https://github.com/kaanxsrd/faultline/security/advisories/new), not in a public issue. Include what you found, how to reproduce it, and what you think the impact is.

You will get an answer within three days. Once a fix is ready we publish it, credit you if you want, and describe the issue in the changelog.

## Scope

In scope: the web app, the worker, the REST API, ingest and heartbeat endpoints, `@vantedev/faultline-sdk` and `@vantedev/faultline-cli`.

Things that are by design:

- Project keys (`flp_…`) and monitor tokens (`flm_…`) are not secret in the strong sense: they are meant to live in a bot's environment or a crontab and can only send events and pings.
- Status pages and `/api/v1/status/<slug>` are public once published.

## Supported versions

Security fixes go into the latest release.
