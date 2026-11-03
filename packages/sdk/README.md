# @vantedev/faultline-sdk

Error tracking and heartbeat monitoring for Bun and Node.js 18+, with helpers for Discord bots. No dependencies, and it never throws into your code.

```sh
bun add @vantedev/faultline-sdk     # or npm install @vantedev/faultline-sdk
```

## Errors

```ts
import { init } from "@vantedev/faultline-sdk";

const faultline = init({
  dsn: process.env.FAULTLINE_DSN, // https://flp_…@faultline.vante.app
  release: process.env.GIT_SHA,
  tags: { bot: "mainframe" },
});

try {
  await command.execute(ctx);
} catch (err) {
  faultline.capture(err, { tags: { command: command.name, guild: ctx.guild.id } });
}
```

From `init` on, uncaught exceptions and unhandled rejections are reported too. Without a `dsn` the client is a silent no-op.

## Discord

```ts
import { interactionContext, messageContext } from "@vantedev/faultline-sdk/discord";

faultline.capture(err, interactionContext(interaction)); // guild, channel, command + subcommand, user
faultline.capture(err, messageContext(message, "ban")); // for prefix commands
```

## Heartbeats

```ts
// Start and finish pings around a job; a throw sends a fail ping and is captured.
await faultline.monitor("giveaway-sweep", () => endExpiredGiveaways());

// Or ping directly: "success" (default), "start" or "fail".
await faultline.heartbeat("nightly-backup");
```

## Verifying signed alerts

```ts
import { verifyWebhook } from "@vantedev/faultline-sdk/webhooks";

const ok = await verifyWebhook(
  secret,
  {
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signature: req.headers.get("webhook-signature"),
  },
  rawBody,
);
```

## API

| Function                               | What it does                                          |
| -------------------------------------- | ----------------------------------------------------- |
| `init(options)`                        | Creates the default client; hooks uncaught errors     |
| `capture(error, context?)`             | Reports an error, returns the event id                |
| `captureMessage(message, context?)`    | Reports a message (level `info` by default)           |
| `client.scope(context)`                | A child client that adds tags, a user or extras       |
| `client.addBreadcrumb(message, data?)` | Adds to the trail sent with the next events           |
| `heartbeat(slug, kind?, body?)`        | Pings a monitor                                       |
| `monitor(slug, job)`                   | Runs a job between start and finish pings             |
| `flush(timeoutMs?)`                    | Waits for queued events; call before `process.exit()` |

Options, grouping and the wire format are documented at **[faultline.vante.app/docs/sdk](https://faultline.vante.app/docs/sdk)**.

## License

[GNU General Public License v3.0](LICENSE)
