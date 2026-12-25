import "server-only";
import { env } from "@/core/env";
import { logger, serializeError } from "@/core/logger";
import { openConnection, type Connection, type Database } from "./connection";
import { createFailover, databaseErrorCode, type Failover } from "./failover";
import * as platformSchema from "./schema";

export type { Database } from "./connection";
export { databaseErrorCode, refusesWrites } from "./failover";
export { platformSchema };

/**
 * Process-wide database, opened lazily on first use.
 *
 * Stored on `globalThis` so dev-server hot reloads reuse one pool (and one
 * PGlite instance — two instances on the same data dir would corrupt it).
 */
const globalForDb = globalThis as typeof globalThis & { __kspDatabase?: Failover };

function resolvePgliteDir(): string {
  const { PGLITE_DATA_DIR, VERCEL, NODE_ENV } = env();
  if (PGLITE_DATA_DIR) return PGLITE_DATA_DIR;
  // Serverless file systems are read-only (and per-instance), so fall back to memory there.
  if (VERCEL || NODE_ENV === "test") return "memory://";
  return ".data/pglite";
}

async function openPrimary(): Promise<Connection> {
  const { DATABASE_URL, DB_POOL_MAX, NODE_ENV } = env();
  const connection = await openConnection({
    url: DATABASE_URL,
    pgliteDataDir: resolvePgliteDir(),
    poolMax: DB_POOL_MAX,
  });

  // PGlite is private to this process, so it is always migrated on start.
  // A shared Postgres is migrated by `npm run db:migrate` (the Vercel build runs it),
  // except in development where auto-migrating keeps `npm run dev` one step.
  const autoMigrate = process.env.DB_AUTO_MIGRATE
    ? process.env.DB_AUTO_MIGRATE === "true"
    : connection.kind === "pglite" || NODE_ENV === "development";

  if (autoMigrate) await connection.migrate();

  if (connection.kind === "pglite" && env().VERCEL) {
    logger.warn(
      "db",
      "DATABASE_URL is not set: using an in-memory PGlite database. Data is per-instance and temporary.",
    );
  } else {
    logger.info("db", `connected to ${connection.target}`);
  }
  return connection;
}

/** In-memory PGlite that stands in while the shared Postgres is out. */
async function openStandby(): Promise<Connection> {
  const connection = await openConnection({ pgliteDataDir: "memory://" });
  await connection.migrate();
  return connection;
}

function database(): Failover {
  globalForDb.__kspDatabase ??= createFailover({
    openPrimary,
    openStandby: env().DATABASE_URL ? openStandby : undefined,
    onOutage: (error) =>
      logger.error("db", "primary database cannot serve requests: using a temporary in-memory database", {
        ...serializeError(error),
        code: databaseErrorCode(error),
      }),
  });
  return globalForDb.__kspDatabase;
}

/** The connection requests use right now (the primary, or the standby during an outage). */
export const getConnection = (): Promise<Connection> => database().active();

/** The configured database even during an outage: health checks and maintenance only. */
export const getPrimaryConnection = (): Promise<Connection> => database().primary();

/**
 * The in-memory database visitors' copies live in (see core/modules/visitor-copy), or undefined when
 * this process owns a lasting PGlite directory and can simply keep everything there.
 */
export async function getMemoryConnection(): Promise<Connection | undefined> {
  if (env().DATABASE_URL) return database().standby();
  return resolvePgliteDir().startsWith("memory://") ? getConnection() : undefined;
}

/** Runs idempotent work, moving it to the standby database when the primary cannot serve it. */
export const withDatabase = <T>(work: (connection: Connection) => Promise<T>): Promise<T> => database().run(work);

/** True while the configured database is out, or when a server has none (health check). */
export async function isStorageTemporary(): Promise<boolean> {
  if (database().onStandby()) return true;
  return Boolean(env().VERCEL) && (await getConnection()).kind === "pglite";
}

/** A drizzle instance bound to the given schema (use your module's schema for `db.query.*`). */
export async function getDb<TSchema extends Record<string, unknown> = typeof platformSchema>(
  schema?: TSchema,
): Promise<Database<TSchema>> {
  const connection = await getConnection();
  return connection.db((schema ?? platformSchema) as TSchema);
}
