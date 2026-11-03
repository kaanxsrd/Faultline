import { Faultline, type FaultlineOptions } from "./client";
import type { CaptureContext } from "./types";

export { Faultline, type FaultlineOptions, SDK_NAME, SDK_VERSION } from "./client";
export { type Dsn, heartbeatUrl, ingestUrl, parseDsn } from "./dsn";
export { isInApp, normalizePath, parseStack, toException } from "./stack";
export type * from "./types";

let current: Faultline | undefined;
let hooked = false;

/**
 * Creates the default client used by the top-level `capture()` helpers and,
 * unless `captureUnhandled: false`, reports uncaught errors and unhandled
 * rejections. Calling it again replaces the default client.
 */
export function init(options: FaultlineOptions = {}): Faultline {
  current = Faultline.create(options);
  if (
    options.captureUnhandled !== false &&
    !hooked &&
    typeof process !== "undefined" &&
    process.on
  ) {
    hooked = true;
    process.on("unhandledRejection", (reason) => {
      current?.capture(reason, { tags: { handled: "no", mechanism: "unhandledRejection" } });
    });
    process.on("uncaughtExceptionMonitor", (err) => {
      current?.capture(err, {
        level: "fatal",
        tags: { handled: "no", mechanism: "uncaughtException" },
      });
      // The process is about to die: give the batch a moment to leave.
      void current?.flush(2_000);
    });
  }
  return current;
}

/** The client `init()` made, or a disabled one. */
export function client(): Faultline {
  current ??= Faultline.create();
  return current;
}

export const capture = (error: unknown, ctx?: CaptureContext) => client().capture(error, ctx);
export const captureMessage = (message: string, ctx?: CaptureContext) =>
  client().captureMessage(message, ctx);
export const heartbeat = (...args: Parameters<Faultline["heartbeat"]>) =>
  client().heartbeat(...args);
export const monitor = <T>(slug: string, job: () => Promise<T> | T) => client().monitor(slug, job);
export const flush = (timeoutMs?: number) => client().flush(timeoutMs);
