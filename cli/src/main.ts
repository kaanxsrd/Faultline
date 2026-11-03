#!/usr/bin/env node
/**
 * faultline: wrap cron jobs with heartbeats and triage issues from a terminal.
 * Runs on Node 18+ and Bun; no dependencies.
 */
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { pingUrl, tail } from "./ping";

const VERSION = "1.0.0";

const HELP = `faultline ${VERSION}: error tracking and cron monitoring

Usage
  faultline run <monitor> -- <command> [args...]   run a job between start and finish pings
  faultline ping <monitor> [--start | --fail] [-m text]
  faultline login [--url <url>] --token <fla_...>   save an API token
  faultline issues [-p project] [--status unresolved|resolved|muted|all]
  faultline resolve <ISSUE-ID> [-p project]
  faultline mute <ISSUE-ID> [--for 1h|1d|7d] [-p project]
  faultline monitors [-p project]

<monitor> is a ping URL (https://…/hb/flm_…) or a monitor slug. A slug
needs FAULTLINE_DSN (or --dsn) so the CLI knows the project key.

Environment
  FAULTLINE_DSN     project DSN, for monitor slugs
  FAULTLINE_URL     server for API commands (default https://faultline.vante.app)
  FAULTLINE_TOKEN   API token, overrides the saved one
  FAULTLINE_PROJECT default project slug for API commands
`;

interface Config {
  url?: string;
  token?: string;
  project?: string;
}

const CONFIG_PATH = path.join(
  process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config"),
  "faultline",
  "config.json",
);

async function loadConfig(): Promise<Config> {
  try {
    return JSON.parse(await readFile(CONFIG_PATH, "utf8")) as Config;
  } catch {
    return {};
  }
}

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: number) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = paint(31);
const green = paint(32);
const yellow = paint(33);
const dim = paint(2);
const bold = paint(1);

function fail(message: string, code = 1): never {
  process.stderr.write(`${red("error")} ${message}\n`);
  process.exit(code);
}

async function sendPing(url: string, body?: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "text/plain", "user-agent": `faultline-cli/${VERSION}` },
        body: body ?? "",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return true;
      if (res.status < 500) {
        process.stderr.write(
          `${yellow("warn")} ping rejected: HTTP ${res.status} ${await res.text()}\n`,
        );
        return false;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  process.stderr.write(`${yellow("warn")} could not reach ${new URL(url).host}\n`);
  return false;
}

async function cmdRun(monitor: string, dsn: string | undefined, command: string[]) {
  if (!command.length) fail("nothing to run: faultline run <monitor> -- <command>");
  const target = (kind?: "start" | "fail" | number) => pingUrl(monitor, dsn, kind);
  await sendPing(target("start"));
  const started = Date.now();
  const output = tail(10_000);
  const [cmd, ...args] = command as [string, ...string[]];
  const child = spawn(cmd, args, { stdio: ["inherit", "pipe", "pipe"], shell: false });
  child.stdout.on("data", (d: Buffer) => {
    process.stdout.write(d);
    output.push(d);
  });
  child.stderr.on("data", (d: Buffer) => {
    process.stderr.write(d);
    output.push(d);
  });
  const forward = (sig: NodeJS.Signals) => child.kill(sig);
  process.on("SIGINT", forward);
  process.on("SIGTERM", forward);
  const code: number = await new Promise((resolve) => {
    child.on("error", (err) => {
      output.push(Buffer.from(`faultline: ${err.message}\n`));
      resolve(127);
    });
    child.on("close", (c, signal) => resolve(c ?? (signal ? 128 : 1)));
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  // A non-zero exit code becomes a fail ping carrying the output's tail.
  await sendPing(target(code), output.text());
  process.stderr.write(
    dim(
      `faultline: ${code === 0 ? green("ok") : red(`exit ${code}`)} in ${seconds}s, reported to ${monitor}\n`,
    ),
  );
  process.exit(code);
}

async function api(config: Config, method: string, route: string, body?: unknown) {
  const token = process.env.FAULTLINE_TOKEN ?? config.token;
  if (!token) fail("not logged in: faultline login --token fla_…");
  const base = (process.env.FAULTLINE_URL ?? config.url ?? "https://faultline.vante.app").replace(
    /\/$/,
    "",
  );
  const res = await fetch(`${base}/api/v1${route}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & Record<
    string,
    unknown
  >;
  if (!res.ok) fail(json.error?.message ?? `HTTP ${res.status}`);
  return json;
}

function projectOf(config: Config, flag?: string): string {
  const p = flag ?? process.env.FAULTLINE_PROJECT ?? config.project;
  if (!p) fail("which project? pass -p <slug> or set FAULTLINE_PROJECT");
  return p;
}

const ago = (iso: string) => {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

const DURATIONS: Record<string, number> = { "1h": 3600, "8h": 28_800, "1d": 86_400, "7d": 604_800 };

async function main() {
  const argv = process.argv.slice(2);
  const dashdash = argv.indexOf("--");
  const own = dashdash === -1 ? argv : argv.slice(0, dashdash);
  const command = dashdash === -1 ? [] : argv.slice(dashdash + 1);
  const { values, positionals } = parseArgs({
    args: own,
    allowPositionals: true,
    options: {
      dsn: { type: "string" },
      start: { type: "boolean" },
      fail: { type: "boolean" },
      message: { type: "string", short: "m" },
      url: { type: "string" },
      token: { type: "string" },
      project: { type: "string", short: "p" },
      status: { type: "string" },
      for: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  const [sub, arg] = positionals;
  if (values.version) return void process.stdout.write(`${VERSION}\n`);
  if (values.help || !sub) return void process.stdout.write(HELP);
  const dsn = values.dsn ?? process.env.FAULTLINE_DSN;
  const config = await loadConfig();

  switch (sub) {
    case "run":
      if (!arg) fail("faultline run <monitor> -- <command>");
      return cmdRun(arg, dsn, command);

    case "ping": {
      if (!arg) fail("faultline ping <monitor>");
      const kind = values.fail ? "fail" : values.start ? "start" : undefined;
      const ok = await sendPing(pingUrl(arg, dsn, kind), values.message);
      process.stdout.write(ok ? `${green("✓")} pinged ${arg}${kind ? ` (${kind})` : ""}\n` : "");
      return process.exit(ok ? 0 : 1);
    }

    case "login": {
      if (!values.token?.startsWith("fla_"))
        fail("pass the API token: faultline login --token fla_…");
      const next: Config = { ...config, token: values.token };
      if (values.url) next.url = values.url;
      if (values.project) next.project = values.project;
      const me = (await api(next, "GET", "/projects")) as { projects?: { slug: string }[] };
      await mkdir(path.dirname(CONFIG_PATH), { recursive: true });
      await writeFile(CONFIG_PATH, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
      process.stdout.write(
        `${green("✓")} logged in, ${me.projects?.length ?? 0} project(s) visible. Saved to ${CONFIG_PATH}\n`,
      );
      return;
    }

    case "issues": {
      const p = projectOf(config, values.project);
      const status = values.status ?? "unresolved";
      const res = (await api(config, "GET", `/projects/${p}/issues?status=${status}&limit=50`)) as {
        issues: {
          shortId: string;
          title: string;
          count: number;
          lastSeen: string;
          status: string;
          culprit: string | null;
        }[];
      };
      if (!res.issues.length)
        return void process.stdout.write(`${green("✓")} no ${status} issues in ${p}\n`);
      for (const i of res.issues) {
        process.stdout.write(
          `${bold(i.shortId.padEnd(10))} ${i.title.slice(0, 70)}\n${" ".repeat(11)}${dim(
            `${i.count}× · ${ago(i.lastSeen)}${i.culprit ? ` · ${i.culprit.slice(0, 60)}` : ""}`,
          )}\n`,
        );
      }
      return;
    }

    case "resolve":
    case "mute":
    case "unresolve": {
      if (!arg) fail(`faultline ${sub} <ISSUE-ID>`);
      const p = projectOf(config, values.project);
      const body: Record<string, unknown> = {
        status: sub === "resolve" ? "resolved" : sub === "mute" ? "muted" : "unresolved",
      };
      if (sub === "mute" && values.for) {
        const s = DURATIONS[values.for];
        if (!s) fail("--for takes 1h, 8h, 1d or 7d");
        body.mutedForSeconds = s;
      }
      const res = (await api(
        config,
        "PATCH",
        `/projects/${p}/issues/${arg.toUpperCase()}`,
        body,
      )) as {
        issue: { shortId: string; status: string };
      };
      process.stdout.write(`${green("✓")} ${res.issue.shortId} is now ${res.issue.status}\n`);
      return;
    }

    case "monitors": {
      const p = projectOf(config, values.project);
      const res = (await api(config, "GET", `/projects/${p}/monitors`)) as {
        monitors: { slug: string; status: string; schedule: string; lastPingAt: string | null }[];
      };
      const mark = { up: green("●"), down: red("●"), new: dim("○"), paused: yellow("‖") };
      for (const m of res.monitors) {
        process.stdout.write(
          `${mark[m.status as keyof typeof mark] ?? "?"} ${m.slug.padEnd(28)} ${dim(m.schedule.padEnd(36))} ${
            m.lastPingAt ? ago(m.lastPingAt) : dim("never")
          }\n`,
        );
      }
      return;
    }

    default:
      fail(`unknown command "${sub}". Run faultline --help`);
  }
}

main().catch((err: Error) => fail(err.message));
