# @vantedev/faultline-cli

Wrap cron jobs with heartbeats and triage [Faultline](https://faultline.vante.app) issues from your terminal. Node.js 18+ or Bun, no dependencies.

```sh
npm install -g @vantedev/faultline-cli
```

## Watch a job

```sh
export FAULTLINE_DSN=https://flp_…@faultline.vante.app
faultline run model-training -- bun run train:model
```

`run` sends a start ping, runs the command with your terminal attached, then a success ping, or the exit code and the last 10 KB of output if it failed. It exits with the command's exit code. Network trouble never fails your job.

In a crontab:

```sh
0 3 * * 1  faultline run model-training -- /usr/local/bin/bun run train:model
```

A monitor can also be a ping URL: `faultline run https://faultline.vante.app/hb/flm_… -- ./backup.sh`.

## Ping

```sh
faultline ping nightly-backup
faultline ping nightly-backup --start
faultline ping nightly-backup --fail -m "disk full"
```

## Triage

```sh
faultline login --token fla_… --project bots
faultline issues                    # --status resolved|muted|all
faultline resolve VANTE-41
faultline mute VANTE-38 --for 1d    # 1h, 8h, 1d, 7d
faultline unresolve VANTE-41
faultline monitors
```

| Variable            | Used for                                           |
| ------------------- | -------------------------------------------------- |
| `FAULTLINE_DSN`     | Monitor slugs in `run` and `ping`                  |
| `FAULTLINE_URL`     | API server (default `https://faultline.vante.app`) |
| `FAULTLINE_TOKEN`   | API token, overrides the saved one                 |
| `FAULTLINE_PROJECT` | Default project for API commands                   |

Full guide: **[faultline.vante.app/docs/cli](https://faultline.vante.app/docs/cli)**.

## License

[GNU General Public License v3.0](LICENSE)
