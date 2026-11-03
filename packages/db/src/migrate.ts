/** Applies pending migrations. Run by `bun run db:migrate` and before the app starts in Docker. */
import path from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDatabase, DEFAULT_DATABASE_URL } from "./index";

const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
const database = createDatabase(url, { max: 1 });
try {
  await migrate(database.db, { migrationsFolder: path.join(import.meta.dir, "../migrations") });
  console.log("migrations applied");
} finally {
  await database.close();
}
