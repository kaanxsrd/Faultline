import { describe, expect, test } from "bun:test";
import { Faultline } from "./client";
import { interactionContext, messageContext } from "./discord";
import { heartbeatUrl, parseDsn } from "./dsn";
import { parseStack, toException } from "./stack";

const STACK = `TypeError: Cannot read properties of undefined (reading 'roles')
    at resolveTarget (/srv/vante/apps/mainframe/src/app/commands/(staff)/promote.ts:41:23)
    at async Object.execute (/srv/vante/apps/mainframe/src/app/commands/(staff)/promote.ts:18:5)
    at async Router.run (/srv/vante/packages/@vante/core/src/router.ts:120:7)
    at process.processTicksAndRejections (node:internal/process/task_queues:95:5)
    at Client.emit (/srv/vante/node_modules/discord.js/src/client/Client.js:88:12)`;

describe("parseStack", () => {
  test("parses V8 frames outermost first, relative to the root", () => {
    const frames = parseStack(STACK, "/srv/vante");
    expect(frames).toHaveLength(5);
    expect(frames.at(-1)).toEqual({
      function: "resolveTarget",
      file: "apps/mainframe/src/app/commands/(staff)/promote.ts",
      line: 41,
      column: 23,
      inApp: true,
    });
    expect(frames[0]?.inApp).toBe(false);
    expect(frames[1]?.file).toBe("node:internal/process/task_queues");
    expect(frames[1]?.inApp).toBe(false);
    expect(frames.at(-2)?.function).toBe("Object.execute");
  });

  test("handles frames without a function name and file:// urls", () => {
    const frames = parseStack("Error: x\n    at file:///app/src/main.ts:3:9", "/app");
    expect(frames).toEqual([{ file: "src/main.ts", line: 3, column: 9, inApp: true }]);
  });

  test("ignores lines that are not frames", () => {
    expect(parseStack("just a message\nand another")).toEqual([]);
  });
});

describe("toException", () => {
  test("keeps the class name and follows causes", () => {
    class DiscordAPIError extends Error {}
    const err = new DiscordAPIError("Missing Permissions", { cause: new Error("inner") });
    const info = toException(err);
    expect(info.type).toBe("DiscordAPIError");
    expect(info.value).toBe("Missing Permissions");
    expect(info.causes?.[0]?.value).toBe("inner");
  });

  test("wraps non-errors", () => {
    expect(toException("boom")).toEqual({ type: "Error", value: "boom", frames: [] });
    expect(toException({ code: 50013 }).value).toBe('{"code":50013}');
  });
});

describe("dsn", () => {
  test("parses the key and base", () => {
    expect(parseDsn("https://flp_abc@faultline.vante.app/")).toEqual({
      key: "flp_abc",
      base: "https://faultline.vante.app",
    });
  });

  test("rejects a DSN without a key", () => {
    expect(() => parseDsn("https://faultline.vante.app")).toThrow();
  });

  test("builds heartbeat urls", () => {
    const dsn = parseDsn("http://flp_k@localhost:3000");
    expect(heartbeatUrl(dsn, "daily-report")).toBe("http://localhost:3000/hb/flp_k/daily-report");
    expect(heartbeatUrl(dsn, "daily-report", "fail")).toBe(
      "http://localhost:3000/hb/flp_k/daily-report/fail",
    );
  });
});

function recorder() {
  const calls: { url: string; body: string; headers: Record<string, string> }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body), headers: init.headers as Record<string, string> });
    return new Response("{}", { status: 202 });
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch };
}

describe("Faultline client", () => {
  test("batches events with scope tags and sends the key", async () => {
    const { calls, fetch } = recorder();
    const fl = Faultline.create({
      dsn: "http://flp_k@localhost:3000",
      tags: { bot: "mainframe" },
      release: "abc123",
      fetch,
    });
    const scoped = fl.scope({ tags: { command: "ban" } });
    scoped.capture(new Error("one"), { tags: { guild: "1" } });
    fl.captureMessage("two", { level: "warning" });
    expect(await fl.flush()).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("http://localhost:3000/api/v1/ingest");
    expect(calls[0]?.headers["x-faultline-key"]).toBe("flp_k");
    const { events } = JSON.parse(calls[0]?.body ?? "{}");
    expect(events).toHaveLength(2);
    expect(events[0].tags).toEqual({ bot: "mainframe", command: "ban", guild: "1" });
    expect(events[0].exception.value).toBe("one");
    expect(events[0].release).toBe("abc123");
    expect(events[1].level).toBe("warning");
    expect(events[1].tags).toEqual({ bot: "mainframe" });
  });

  test("reports the same error object once", async () => {
    const { calls, fetch } = recorder();
    const fl = Faultline.create({ dsn: "http://flp_k@localhost", fetch });
    const err = new Error("twice");
    expect(fl.capture(err)).toBeString();
    expect(fl.capture(err)).toBeUndefined();
    await fl.flush();
    expect(JSON.parse(calls[0]?.body ?? "{}").events).toHaveLength(1);
  });

  test("beforeSend can drop events and circular extras are safe", async () => {
    const { calls, fetch } = recorder();
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    const fl = Faultline.create({
      dsn: "http://flp_k@localhost",
      fetch,
      beforeSend: (e) => (e.message === "drop" ? null : e),
    });
    fl.captureMessage("drop");
    fl.captureMessage("keep", { extra: { circular, big: 10n } });
    await fl.flush();
    const { events } = JSON.parse(calls[0]?.body ?? "{}");
    expect(events).toHaveLength(1);
    expect(events[0].extra).toEqual({ circular: { a: 1, self: "[circular]" }, big: "10" });
  });

  test("is a no-op without a DSN", async () => {
    const fl = Faultline.create();
    expect(fl.enabled).toBe(false);
    expect(fl.capture(new Error("x"))).toBeUndefined();
    expect(await fl.heartbeat("job")).toBe(false);
  });

  test("monitor sends start and success, or fail and rethrows", async () => {
    const { calls, fetch } = recorder();
    const fl = Faultline.create({ dsn: "http://flp_k@localhost", fetch });
    expect(await fl.monitor("ok", () => 42)).toBe(42);
    await expect(
      fl.monitor("bad", async () => {
        throw new Error("nope");
      }),
    ).rejects.toThrow("nope");
    await fl.flush();
    const urls = calls.map((c) => c.url);
    expect(urls).toContain("http://localhost/hb/flp_k/ok/start");
    expect(urls).toContain("http://localhost/hb/flp_k/ok");
    expect(urls).toContain("http://localhost/hb/flp_k/bad/fail");
    const ingest = calls.find((c) => c.url.endsWith("/ingest"));
    expect(JSON.parse(ingest?.body ?? "{}").events[0].tags.monitor).toBe("bad");
  });
});

describe("discord helpers", () => {
  test("interaction context", () => {
    const ctx = interactionContext({
      id: "9",
      guildId: "111",
      channelId: "222",
      commandName: "ban",
      user: { id: "333", username: "kaan" },
      isChatInputCommand: () => true,
      options: { getSubcommand: () => "add" },
    });
    expect(ctx.tags).toMatchObject({
      guild: "111",
      channel: "222",
      command: "ban add",
      kind: "slash",
    });
    expect(ctx.user).toEqual({ id: "333", name: "kaan" });
  });

  test("message context", () => {
    const ctx = messageContext({ guildId: null, author: { id: "1" }, content: ".ban" }, "ban");
    expect(ctx.tags).toMatchObject({ guild: "dm", command: "ban", kind: "prefix" });
  });
});

describe("webhooks", () => {
  test("verifies what the server signs, and rejects tampering and old timestamps", async () => {
    const { sign, verifyWebhook } = await import("./webhooks");
    const secret = `whsec_${btoa("0123456789abcdef0123456789abcdef")}`;
    const ts = Math.floor(Date.now() / 1000);
    const body = '{"type":"test"}';
    const signature = await sign(secret, "msg_1", ts, body);
    const headers = { id: "msg_1", timestamp: String(ts), signature };
    expect(await verifyWebhook(secret, headers, body)).toBe(true);
    expect(await verifyWebhook(secret, headers, `${body} `)).toBe(false);
    expect(await verifyWebhook(secret, { ...headers, timestamp: String(ts - 3600) }, body)).toBe(
      false,
    );
    expect(await verifyWebhook(secret, { ...headers, signature: null }, body)).toBe(false);
  });
});
