import {
  Activity,
  ArrowRight,
  Bell,
  Bot,
  Code2,
  Globe,
  Layers,
  Server,
  Terminal,
  Users,
} from "lucide-react";
import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { GITHUB_URL } from "@/components/marketing/site-header";
import { HeroVisual } from "@/components/marketing/visuals";
import { buttonClass } from "@/components/ui/button";

const FEATURES = [
  {
    icon: Layers,
    title: "Errors, grouped",
    body: "Every event is fingerprinted by its type and in-app frames, never by line number, so one bug stays one issue across deploys. First seen, last seen, counts, releases and regressions.",
  },
  {
    icon: Bot,
    title: "Context from your bots",
    body: "Tag events with the bot, command, guild and user. The Discord helpers turn an interaction or a message into context in one call; facets show which command is on fire.",
  },
  {
    icon: Activity,
    title: "Heartbeat monitors",
    body: "Interval or cron schedules in any time zone, with grace periods and max run times. Missed, failed and stuck jobs all go down, and recover by themselves.",
  },
  {
    icon: Terminal,
    title: "One-line cron wrapper",
    body: "faultline run sends start and finish pings around any command and reports the exit code with the last 10 KB of output, so a failed run explains itself.",
  },
  {
    icon: Bell,
    title: "Alerts that arrive",
    body: "Discord webhooks and signed JSON webhooks, delivered from a durable outbox with retries and backoff. Every attempt is logged.",
  },
  {
    icon: Globe,
    title: "A public status page",
    body: "Pick the monitors your users care about. Ninety days of uptime bars, notices for maintenance and incidents, and a JSON feed for your bot's /status command.",
  },
  {
    icon: Code2,
    title: "API and CLI",
    body: "Resolve and mute from the terminal or from a button in your staff channel. Declare monitors in code with an idempotent PUT on deploy.",
  },
  {
    icon: Users,
    title: "Built for a team",
    body: "Organizations with owners, admins and members, invite links, per-person API tokens with read or write access.",
  },
  {
    icon: Server,
    title: "Yours to run",
    body: "Next.js, a Bun worker and PostgreSQL. One docker compose file, no Redis, no queue to babysit. Free software under the GPL.",
  },
];

const SDK = `import { init } from "@vantedev/faultline-sdk";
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
});`;

const HEARTBEATS = `// In a scheduled job: start and finish pings, failures captured.
await faultline.monitor("giveaway-sweep", async () => {
  await endExpiredGiveaways();
});`;

const CRONTAB = `# Or around any command, from cron or launchd:
0 3 * * 1  faultline run model-training -- bun run train:model`;

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-5 pt-14 pb-20 sm:pt-20 sm:pb-24 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <Link
              href="/docs/discord-bots"
              className="bg-card text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs"
            >
              <span className="bg-primary size-1.5 rounded-full" />
              Made for Discord bots and background jobs
              <ArrowRight className="size-3" />
            </Link>
            <h1 className="text-gradient text-[2.6rem] leading-[1.05] font-semibold tracking-tighter text-balance sm:text-6xl">
              Catch every error. Miss no cron.
            </h1>
            <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed text-pretty">
              Faultline groups your errors with the context that matters, tells you the moment a
              scheduled job does not run, and gives your users a status page to check. Alerts land
              in Discord.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/sign-up" className={buttonClass("default", "lg")}>
                Start for free <ArrowRight />
              </Link>
              <Link href="/docs" className={buttonClass("outline", "lg")}>
                Read the docs
              </Link>
            </div>
            <p className="text-muted-foreground mt-6 font-mono text-xs">
              bun add @vantedev/faultline-sdk · npm i -g @vantedev/faultline-cli
            </p>
          </div>
          <HeroVisual />
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="mb-12 max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight">Two ways things break</h2>
            <p className="text-muted-foreground mt-3 text-lg">
              Code throws, and jobs quietly stop running. Logs catch neither once they scroll away.
              Faultline catches both.
            </p>
          </div>
          <div className="bg-border grid grid-cols-1 gap-px overflow-hidden rounded-2xl border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-background p-6">
                <div className="bg-primary/10 text-primary mb-4 flex size-9 items-center justify-center rounded-lg">
                  <f.icon className="size-4.5" />
                </div>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-muted/30 border-t">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 py-20 lg:grid-cols-2">
          <div>
            <span className="text-primary font-mono text-xs font-medium">01 · ERRORS</span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Three lines in your bot</h2>
            <p className="text-muted-foreground mt-3 mb-6">
              Uncaught errors and unhandled rejections are reported from the moment you call{" "}
              <code>init</code>. Wrap your command router to add the guild, channel, user and
              command to every event.
            </p>
            <CodeBlock title="mainframe/src/main.ts" code={SDK} />
          </div>
          <div>
            <span className="text-primary font-mono text-xs font-medium">02 · JOBS</span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              One line around every job
            </h2>
            <p className="text-muted-foreground mt-3 mb-6">
              A monitor knows when a job should run. If it does not ping in time, reports a failure
              or never finishes, you hear about it in your staff channel.
            </p>
            <div className="grid gap-4">
              <CodeBlock title="mainframe/src/jobs.ts" code={HEARTBEATS} />
              <CodeBlock title="crontab" lang="sh" code={CRONTAB} />
            </div>
          </div>
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto max-w-6xl px-5 py-20 text-center">
          <h2 className="text-3xl font-semibold tracking-tight">Run it yourself, or use ours</h2>
          <p className="text-muted-foreground mx-auto mt-3 max-w-xl">
            The hosted service at faultline.vante.app, or your own server with one docker compose
            file. Same code, free software under the GPL.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/sign-up" className={buttonClass("default", "lg")}>
              Create an account
            </Link>
            <a href={GITHUB_URL} className={buttonClass("outline", "lg")}>
              View on GitHub
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
