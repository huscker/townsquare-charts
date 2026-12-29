import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";

export type Db = PgDatabase<PgQueryResultHKT>;

const migrationsFolder = `${import.meta.dirname}/../drizzle`;

export async function openDb(
  databaseUrl?: string,
  pgliteDir?: string,
): Promise<Db> {
  if (databaseUrl) {
    const db = drizzlePg(databaseUrl);
    await migratePg(db, { migrationsFolder });
    return db;
  }
  const db = drizzlePglite({ connection: { dataDir: pgliteDir } });
  await migratePglite(db, { migrationsFolder });
  return db;
}
