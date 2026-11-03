import "server-only";
import { createDatabase, type Db } from "@faultline/db";
import { env } from "./env";

const globalForDb = globalThis as unknown as { faultlineDb?: ReturnType<typeof createDatabase> };

/** One pool per process, kept across hot reloads in development. */
export function getDb(): Db {
  globalForDb.faultlineDb ??= createDatabase(env().DATABASE_URL, { max: 10 });
  return globalForDb.faultlineDb.db;
}
