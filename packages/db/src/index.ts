import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export * from "./schema";
export { schema };

export type Database = ReturnType<typeof createDatabase>;
export type Db = Database["db"];

/** Opens a connection pool and a typed Drizzle client over it. Call close() on shutdown. */
export function createDatabase(url: string, options: { max?: number } = {}) {
  const client = postgres(url, {
    max: options.max ?? 10,
    onnotice: () => {},
  });
  const db = drizzle(client, { schema });
  return { db, client, close: () => client.end({ timeout: 5 }) };
}

export const DEFAULT_DATABASE_URL = "postgres://faultline:faultline@localhost:5434/faultline";
