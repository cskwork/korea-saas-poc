import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { seoulDateKey } from "@/core/format";
import { resetModule, seedModuleIfNeeded } from "@/core/modules/lifecycle";
import { createTestDatabase, type TestDatabase } from "@/core/testing/database";
import * as schema from "../db/schema";
import { orderInput } from "../domain/inputs";
import { addDays } from "../domain/dates";
import { contentAgency } from "../module";
import { createOrder, listOrders } from "../server/store/orders";
import { exportBackup, parseBackup, restoreBackup } from "./backup";

let t: TestDatabase<typeof schema>;
beforeAll(async () => {
  t = await createTestDatabase(schema);
  await seedModuleIfNeeded(t.db, contentAgency, t.workspaceId);
});
afterAll(() => t.close());

const today = seoulDateKey();
const added = orderInput.parse({
  clientName: "백업 상회",
  industry: "F&B",
  kind: "blog",
  topic: "백업에 담을 의뢰",
  tone: "friendly",
  length: "short",
  dueDate: addDays(today, 3),
});

it("brings back every row, including delivered drafts, after the data is gone", async () => {
  await createOrder(t.db, t.workspaceId, added, today);
  const file = await exportBackup(t.db, t.workspaceId);
  expect(file).not.toContain(t.workspaceId);

  await resetModule(t.db, contentAgency, t.workspaceId);
  expect((await listOrders(t.db, t.workspaceId)).some((order) => order.clientName === "백업 상회")).toBe(false);

  await restoreBackup(t.db, t.workspaceId, parseBackup(file));
  const sorted = (text: string) =>
    Object.fromEntries(
      Object.entries(parseBackup(text).tables).map(([name, rows]) => [name, rows.map((row) => JSON.stringify(row)).sort()]),
    );
  expect(sorted(await exportBackup(t.db, t.workspaceId))).toEqual(sorted(file));
  const delivered = await t.db.select().from(schema.orders).where(eq(schema.orders.status, "delivered"));
  expect(delivered.length).toBeGreaterThan(0);
  expect(delivered.some((order) => order.deliveredDraftId)).toBe(true);
});

it("refuses files that are not a backup and keeps current data when a row is broken", async () => {
  expect(() => parseBackup("안녕")).toThrow("백업 파일이 아니에요");
  expect(() => parseBackup("{}")).toThrow("백업 파일이 아니거나");
  const file = await exportBackup(t.db, t.workspaceId);
  expect(() => parseBackup(file.replace('"version":1', '"version":9'))).toThrow("더 새로운");

  const before = await listOrders(t.db, t.workspaceId);
  const broken = parseBackup(file);
  broken.tables.drafts[0].kind = "novel";
  await expect(restoreBackup(t.db, t.workspaceId, broken)).rejects.toThrow("지금 데이터는 그대로");
  expect(await listOrders(t.db, t.workspaceId)).toEqual(before);
});
