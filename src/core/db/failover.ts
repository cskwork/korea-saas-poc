import type { Connection } from "./connection";

/**
 * Keeps the demos usable while the shared Postgres cannot serve them (storage quota reached,
 * compute suspended, migrations missing, unreachable): work that fails for such a reason runs
 * again on a temporary standby database, and the primary is tried again after a pause.
 *
 * Framework-agnostic and free of globals so it can be tested with real PGlite connections.
 */

export interface FailoverOptions {
  openPrimary: () => Promise<Connection>;
  /** Omitted when the primary is already the private PGlite database: there is nothing to fall back to. */
  openStandby?: () => Promise<Connection>;
  /** How long the standby serves before the primary gets another chance. */
  retryAfterMs?: number;
  now?: () => number;
  onOutage?: (error: unknown) => void;
}

export interface Failover {
  /** The connection requests use right now. */
  active(): Promise<Connection>;
  /** The configured database, whatever its state (health check, maintenance jobs). */
  primary(): Promise<Connection>;
  /** The temporary standby, opened on first use; undefined when there is none. */
  standby(): Promise<Connection> | undefined;
  /** Runs idempotent `work` on the active connection, and again on the standby if the primary is out. */
  run<T>(work: (connection: Connection) => Promise<T>): Promise<T>;
  onStandby(): boolean;
  close(): Promise<void>;
}

export function createFailover(options: FailoverOptions): Failover {
  const { retryAfterMs = 5 * 60_000, now = Date.now } = options;
  const primary = once(options.openPrimary);
  const standby = options.openStandby ? once(options.openStandby) : undefined;
  let standbyUntil = 0;

  const onStandby = () => standby !== undefined && now() < standbyUntil;

  return {
    onStandby,
    primary: primary.get,
    standby: () => standby?.get(),
    active: () => (standby && onStandby() ? standby.get() : primary.get()),
    async run(work) {
      if (standby && onStandby()) return work(await standby.get());
      const onPrimary = async () => work(await primary.get());
      try {
        return await onPrimary().catch((error: unknown) => {
          if (standby && isMomentary(error)) return onPrimary();
          throw error;
        });
      } catch (error) {
        if (!standby || !isDatabaseOutage(error)) throw error;
        standbyUntil = now() + retryAfterMs;
        options.onOutage?.(error);
        return work(await standby.get());
      }
    },
    async close() {
      await Promise.all([primary.close(), standby?.close()]);
    },
  };
}

/** Memoizes an async open; a failed attempt is forgotten so the next call tries again. */
function once(open: () => Promise<Connection>) {
  let pending: Promise<Connection> | undefined;
  return {
    get() {
      pending ??= open().catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
      return pending;
    },
    async close() {
      const connection = await pending?.catch(() => undefined);
      pending = undefined;
      await connection?.close();
    },
  };
}

/**
 * SQLSTATE classes that mean "this database cannot serve us", as opposed to a bad query or value:
 * connection (08), authorization (28), read-only (25), unknown database/schema (3D, 3F),
 * insufficient resources such as a full disk (53), operator intervention (57), system error (58),
 * and XX, which managed Postgres uses for exhausted quotas.
 */
const OUTAGE_CLASSES = new Set(["08", "25", "28", "3D", "3F", "53", "57", "58", "XX"]);
/** Tables or columns are missing: migrations have not been applied. */
const MISSING_SCHEMA = new Set(["42P01", "42703"]);
const NETWORK_CODE = /^(ECONN|ENOTFOUND|EAI_|ETIMEDOUT|EHOST|ENET|EPIPE|CONNECT_TIMEOUT|CONNECTION_)/;

/** A dropped connection or cancelled statement: a second try on a fresh connection often succeeds. */
const MOMENTARY = new Set(["57P01", "57014", "08006", "ECONNRESET", "EPIPE", "CONNECTION_CLOSED", "CONNECTION_ENDED"]);
const isMomentary = (error: unknown) => MOMENTARY.has(databaseErrorCode(error) ?? "");

/**
 * The database still answers but does not take new data: disk or quota full, read-only, or a status
 * added by a migration that a full database could not apply yet. What it holds can be read.
 */
export function refusesWrites(error: unknown): boolean {
  const code = databaseErrorCode(error) ?? "";
  return /^(53|25|XX)/.test(code) || (code === "22P02" && /invalid input value for enum/.test(causes(error)));
}

const causes = (error: unknown): string => (error instanceof Error ? `${error.message}\n${causes(error.cause)}` : "");

export function isDatabaseOutage(error: unknown): boolean {
  const code = databaseErrorCode(error);
  if (!code) return false;
  return (
    NETWORK_CODE.test(code) || MISSING_SCHEMA.has(code) || (code.length === 5 && OUTAGE_CLASSES.has(code.slice(0, 2)))
  );
}

/** The driver's error code, looking through the wrapper Drizzle puts around query errors. */
export function databaseErrorCode(error: unknown): string | undefined {
  for (let current = error, depth = 0; current instanceof Error && depth < 5; current = current.cause, depth++) {
    const { code } = current as { code?: unknown };
    if (typeof code === "string") return code;
  }
  return undefined;
}
