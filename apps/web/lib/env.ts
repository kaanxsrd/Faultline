import "server-only";
import { DEFAULT_DATABASE_URL } from "@faultline/db";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().default(DEFAULT_DATABASE_URL),
  APP_URL: z.url().default("http://localhost:3000"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET needs at least 32 characters"),
  ALLOW_SIGNUPS: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  /** Optional: Faultline reports its own errors to a project. */
  FAULTLINE_DSN: z.string().optional(),
});

let cached: z.infer<typeof schema> | undefined;

/** Validated lazily so `next build` works without production secrets. */
export function env() {
  cached ??= schema.parse({
    ...process.env,
    BETTER_AUTH_SECRET:
      process.env.BETTER_AUTH_SECRET ??
      (process.env.NEXT_PHASE === "phase-production-build" ? "x".repeat(32) : undefined),
  });
  return cached;
}

export const appUrl = () => env().APP_URL.replace(/\/$/, "");
