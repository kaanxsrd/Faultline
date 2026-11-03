import { defineConfig } from "drizzle-kit";

// Paths are relative to packages/db; drizzle-kit is always run from there.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://faultline:faultline@localhost:5434/faultline",
  },
  strict: true,
  verbose: true,
});
