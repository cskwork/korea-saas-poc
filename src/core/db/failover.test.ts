import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openConnection, type Connection } from "./connection";
import { createFailover, isDatabaseOutage, refusesWrites, type Failover } from "./failover";
import * as platformSchema from "./schema";

const memory = () => openConnection({ pgliteDataDir: "memory://" });
const migrated = async () => {
  const connection = await memory();
  await connection.migrate();
  return connection;
};
const coded = (code: string) => Object.assign(new Error(code), { code });
const { workspaces } = platformSchema;
const id = "11111111-1111-4111-8111-111111111111";
const register = async (connection: Connection) => {
  const db = connection.db(platformSchema);
  await db.insert(workspaces).values({ id }).onConflictDoNothing();
  return (await db.select().from(workspaces).where(eq(workspaces.id, id))).length;
};

describe("isDatabaseOutage", () => {
  it("recognises exhausted storage, quotas, missing migrations and network failures, also when wrapped", () => {
    for (const code of ["53100", "XX000", "25006", "42P01", "ECONNREFUSED", "CONNECT_TIMEOUT"]) {
      expect(isDatabaseOutage(coded(code)), code).toBe(true);
      expect(isDatabaseOutage(new Error("Failed query", { cause: coded(code) })), `wrapped ${code}`).toBe(true);
    }
  });

  it("tells a database that takes no new data from a wrong value", () => {
    const pending = Object.assign(new Error('invalid input value for enum micro_saas.booking_status: "no_show"'), {
      code: "22P02",
    });
    expect(refusesWrites(coded("53100"))).toBe(true);
    expect(refusesWrites(new Error("Failed query", { cause: pending }))).toBe(true);
    expect(refusesWrites(coded("22P02"))).toBe(false);
  });

  it("leaves bad data, conflicts and programming errors alone", () => {
    for (const error of [
      coded("23505"),
      coded("40001"),
      coded("22P02"),
      coded("ERR_INVALID_ARG_TYPE"),
      new Error("x"),
      "x",
    ]) {
      expect(isDatabaseOutage(error)).toBe(false);
    }
  });
});

// Each test opens and migrates several databases, which is slow on a busy machine.
describe("createFailover", { timeout: 120_000 }, () => {
  let failover: Failover | undefined;
  afterEach(() => failover?.close());

  it("moves work to the standby when the primary has no tables, then returns once it recovers", async () => {
    let now = 0;
    const primary = await memory();
    const onOutage = vi.fn();
    failover = createFailover({
      openPrimary: async () => primary,
      openStandby: migrated,
      retryAfterMs: 1_000,
      now: () => now,
      onOutage,
    });

    expect(await failover.run(register)).toBe(1);
    expect(failover.onStandby()).toBe(true);
    expect(await failover.active()).not.toBe(primary);
    expect(await failover.primary()).toBe(primary);
    // Later requests go straight to the standby and find the same data.
    expect(await failover.run(register)).toBe(1);
    expect(onOutage).toHaveBeenCalledTimes(1);

    await primary.migrate();
    now = 1_000;
    expect(await failover.run(async (connection) => connection)).toBe(primary);
    expect(failover.onStandby()).toBe(false);
  });

  it("tries the primary once more after a dropped connection before switching", async () => {
    failover = createFailover({ openPrimary: migrated, openStandby: migrated });
    const primary = await failover.primary();
    const dropped = vi.fn(async (connection: Connection) => connection).mockRejectedValueOnce(coded("57P01"));
    expect(await failover.run(dropped)).toBe(primary);
    expect(failover.onStandby()).toBe(false);

    const down = vi.fn(async (connection: Connection) => {
      if (connection === primary) throw coded("ECONNRESET");
      return connection;
    });
    expect(await failover.run(down)).not.toBe(primary);
    expect(down).toHaveBeenCalledTimes(3);
    expect(failover.onStandby()).toBe(true);
  });

  it("opens one standby for simultaneous failures", async () => {
    const openStandby = vi.fn(migrated);
    failover = createFailover({ openPrimary: () => Promise.reject(coded("ECONNREFUSED")), openStandby });
    expect(await Promise.all([failover.run(register), failover.run(register), failover.run(register)])).toEqual([
      1, 1, 1,
    ]);
    expect(openStandby).toHaveBeenCalledTimes(1);
  });

  it("does not hide ordinary errors, or outages without a standby", async () => {
    failover = createFailover({ openPrimary: migrated, openStandby: migrated });
    await expect(failover.run(() => Promise.reject(coded("23505")))).rejects.toThrow("23505");
    expect(failover.onStandby()).toBe(false);

    const alone = createFailover({ openPrimary: memory });
    await expect(alone.run(register)).rejects.toThrow();
    await alone.close();
  });
});
