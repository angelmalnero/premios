import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { SCHEMA_SQL } from "./schema-sql";

export type Database = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __premiosDb?: Promise<Database>;
};

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

  if (url) {
    // Producción (Neon, Supabase o cualquier Postgres).
    const client = postgres(url, { prepare: false, max: 5, idle_timeout: 20 });
    await client.begin(async (tx) => {
      // Evita que dos arranques en frío creen las tablas a la vez.
      await tx`select pg_advisory_xact_lock(727274)`;
      await tx.unsafe(SCHEMA_SQL);
    });
    return drizzle(client, { schema });
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Falta DATABASE_URL: conecta una base de datos Postgres en Vercel.",
    );
  }

  // Desarrollo: Postgres embebido en un archivo local (.data/pglite).
  const { mkdirSync } = await import("node:fs");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  await client.exec(SCHEMA_SQL);
  return drizzlePglite(client, { schema }) as unknown as Database;
}

export function getDb(): Promise<Database> {
  if (!globalForDb.__premiosDb) {
    globalForDb.__premiosDb = connect().catch((error) => {
      globalForDb.__premiosDb = undefined;
      throw error;
    });
  }
  return globalForDb.__premiosDb;
}

export { schema };
