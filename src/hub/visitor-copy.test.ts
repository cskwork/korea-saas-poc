import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { openConnection, type Connection } from "@/core/db/connection";
import { affiliateMarketing } from "@/pocs/affiliate-marketing/module";
import { contentAgency } from "@/pocs/ai-content-agency/module";
import { aiDesignVideo } from "@/pocs/ai-design-video/module";
import { automationAgency } from "@/pocs/automation-agency/module";
import { devFreelancing } from "@/pocs/dev-freelancing/module";
import { microSaasModule } from "@/pocs/micro-saas/module";
import { newsletterCommunity } from "@/pocs/newsletter-community/module";
import { nicheCommunity } from "@/pocs/niche-community/module";
import { onlineEducation } from "@/pocs/online-education/module";
import { OPEN_MODULE_SLUGS } from "@/pocs/slugs";
import { smartStore } from "@/pocs/smart-store/module";
import type { ModuleDefinition } from "@/core/modules/define";
import { moduleTables, readRows } from "@/core/modules/sample";
import { ChangesTooLarge, dropVisitorCopy, moveToDatabase, openVisitorCopy, saveVisitorCopy } from "@/core/modules/visitor-copy";

const MODULES = [
  affiliateMarketing,
  contentAgency,
  aiDesignVideo,
  automationAgency,
  devFreelancing,
  microSaasModule,
  newsletterCommunity,
  nicheCommunity,
  onlineEducation,
  smartStore,
] as unknown as ModuleDefinition<Record<string, unknown>>[];

const AT = Date.parse("2026-12-25T06:00:00Z");
const LIMIT = 10_000;

const start = async () => {
  const connection = await openConnection({ pgliteDataDir: "memory://" });
  await connection.migrate();
  return connection;
};

/** Two server instances with nothing in common but the browser's cookies. */
describe("a visitor's copy across server instances", { timeout: 60_000 }, () => {
  let one: Connection;
  let two: Connection;
  beforeAll(async () => {
    [one, two] = [await start(), await start()];
  }, 120_000);
  afterAll(async () => {
    await one.close();
    await two.close();
  });

  const rowsOf = async (connection: Connection, entry: (typeof MODULES)[number], ws: string) => {
    const tables = moduleTables(entry.schema);
    const rows = await readRows(connection.db(entry.schema), tables, ws);
    return rows.map((list) => list.map((row) => JSON.stringify(row)).sort());
  };

  const same = async (entry: (typeof MODULES)[number], ws: string) =>
    JSON.stringify(await rowsOf(one, entry, ws)) === JSON.stringify(await rowsOf(two, entry, ws));

  it("covers every open module", () => {
    expect(MODULES.map((entry) => entry.id).sort()).toEqual([...OPEN_MODULE_SLUGS].sort());
  });

  for (const entry of MODULES) {
    it(`${entry.id}: a list from one instance opens on another, and changes travel with the browser`, async () => {
      const ws = crypto.randomUUID();
      await openVisitorCopy(one, entry, ws, { at: AT });
      await new Promise((resolve) => setTimeout(resolve, 20));
      await openVisitorCopy(two, entry, ws, { at: AT });
      expect(await same(entry, ws)).toBe(true);
      expect(await saveVisitorCopy(one, entry, ws, LIMIT), "an untouched copy needs no storage").toBeNull();

      const tables = moduleTables(entry.schema);
      const { table, workspaceIdColumn } = tables.find((entry) => entry.identity[0] === "id")!;
      const db = one.db(entry.schema);
      const id = (table as never as Record<string, never>).id;
      const [first] = await db.select().from(table).where(eq(workspaceIdColumn, ws)).limit(1);
      await db.delete(table).where(and(eq(id, (first as { id: string }).id as never), eq(workspaceIdColumn, ws)));
      const saved = await saveVisitorCopy(one, entry, ws, LIMIT);
      expect(saved?.revision).toBe(1);

      await openVisitorCopy(two, entry, ws, { at: AT, stored: { ...saved!, standIn: false } });
      expect(await same(entry, ws)).toBe(true);
    });
  }

  it("never lets a request that raced a save undo it", async () => {
    const ws = crypto.randomUUID();
    const entry = microSaasModule;
    const { customers } = entry.schema;
    const names = async () =>
      (await one.db(entry.schema).select().from(customers).where(eq(customers.workspaceId, ws))).map((c) => c.name);
    await openVisitorCopy(one, entry, ws, { at: AT });
    await one.db(entry.schema).insert(customers).values({ workspaceId: ws, name: "박정희", phone: "010-5555-1234" });
    await saveVisitorCopy(one, entry, ws, LIMIT);
    await openVisitorCopy(one, entry, ws, { at: AT });
    expect(await names()).toContain("박정희");
  });

  it("refuses changes the browser cannot hold and goes back to what it does hold", async () => {
    const ws = crypto.randomUUID();
    const entry = microSaasModule;
    const { customers } = entry.schema;
    await openVisitorCopy(one, entry, ws, { at: AT });
    const noise = Array.from({ length: 900 }, () => crypto.randomUUID()).join("");
    await one
      .db(entry.schema)
      .insert(customers)
      .values({ workspaceId: ws, name: "긴 메모", phone: "010-5555-1234", memo: noise });
    await expect(saveVisitorCopy(one, entry, ws, LIMIT)).rejects.toThrow(ChangesTooLarge);

    await moveToDatabase(one, two, entry, ws);
    expect(
      (await two.db(entry.schema).select().from(customers).where(eq(customers.workspaceId, ws))).some(
        (c) => c.memo === noise,
      ),
    ).toBe(true);

    dropVisitorCopy(one, entry.id, ws);
    await openVisitorCopy(one, entry, ws, { at: AT });
    expect(
      (await one.db(entry.schema).select().from(customers).where(eq(customers.workspaceId, ws))).some(
        (c) => c.memo === noise,
      ),
    ).toBe(false);
  });

  it("starts over instead of applying changes to a different sample", async () => {
    const ws = crypto.randomUUID();
    await openVisitorCopy(one, MODULES[9], ws, {
      at: AT,
      stored: { revision: 4, at: AT, hash: "other", payload: "abc", standIn: false },
    });
    await openVisitorCopy(two, MODULES[9], ws, { at: AT });
    expect(await same(MODULES[9], ws)).toBe(true);
  });
});
