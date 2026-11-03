import { z } from "zod";

/** Validates what arrives at `POST /api/v1/ingest`. Mirrors `EventPayload` in @vantedev/faultline-sdk. */

const level = z.enum(["fatal", "error", "warning", "info"]);

const frame = z.object({
  function: z.string().max(500).optional(),
  file: z.string().max(1000).optional(),
  line: z.number().int().nonnegative().optional(),
  column: z.number().int().nonnegative().optional(),
  inApp: z.boolean().default(true),
});

const exceptionBase = z.object({
  type: z.string().min(1).max(200),
  value: z.string().max(8_000),
  frames: z.array(frame).max(100).default([]),
  stack: z.string().max(20_000).optional(),
});

export const eventSchema = z
  .object({
    id: z.string().regex(/^[0-9a-f]{32}$/, "32 lowercase hex characters"),
    timestamp: z.iso.datetime({ offset: true }),
    level: level.default("error"),
    message: z.string().max(8_000).optional(),
    exception: exceptionBase
      .extend({ causes: z.array(exceptionBase).max(5).optional() })
      .optional(),
    tags: z.record(z.string().max(64), z.string().max(200)).optional(),
    user: z
      .object({ id: z.string().max(200).optional(), name: z.string().max(200).optional() })
      .optional(),
    extra: z.record(z.string(), z.unknown()).optional(),
    breadcrumbs: z
      .array(
        z.object({
          timestamp: z.string().max(40),
          message: z.string().max(1_000),
          category: z.string().max(100).optional(),
          level: level.optional(),
          data: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .max(100)
      .optional(),
    release: z.string().max(200).optional(),
    environment: z.string().max(64).optional(),
    server: z.string().max(200).optional(),
    runtime: z.object({ name: z.string().max(40), version: z.string().max(40) }).optional(),
    fingerprint: z.array(z.string().max(200)).max(10).optional(),
    sdk: z.object({ name: z.string().max(60), version: z.string().max(40) }).default({
      name: "unknown",
      version: "0",
    }),
  })
  .refine((e) => e.exception || e.message, "an event needs an exception or a message");

export type IngestEvent = z.infer<typeof eventSchema>;
