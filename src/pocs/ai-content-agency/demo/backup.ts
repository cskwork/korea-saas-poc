import { eq, getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import { UserError } from "@/core/actions";
import * as schema from "../db/schema";
import type { Db } from "../server/store/db";

/**
 * The browser demo's only copy lives in this browser's IndexedDB. A backup file carries every
 * row of the workspace, so work survives cleared site data and moves to another browser.
 */

export const BACKUP_MAX_BYTES = 20_000_000;
const FORMAT = "geulpum-backup";
/** Raise together with a change to the module's tables, and convert older files in `parseBackup`. */
const VERSION = 1;

/** Parents before children. `orders.deliveredDraftId` points forward to `drafts` and is set last. */
const TABLES = {
  orders: schema.orders,
  drafts: schema.drafts,
  orderEvents: schema.orderEvents,
  draftVersions: schema.draftVersions,
  portfolioItems: schema.portfolioItems,
  planChanges: schema.planChanges,
  inquiries: schema.inquiries,
} satisfies Record<string, PgTable>;
type TableName = keyof typeof TABLES;
const TABLE_NAMES = Object.keys(TABLES) as TableName[];

type Row = Record<string, unknown>;
export interface Backup {
  exportedAt: string;
  tables: Record<TableName, Row[]>;
}

export async function exportBackup(db: Db, workspaceId: string, now: Date = new Date()): Promise<string> {
  const entries = await Promise.all(
    TABLE_NAMES.map(async (name) => {
      const table: PgTable = TABLES[name];
      const rows: Row[] = await db.select().from(table).where(eq(TABLES[name].workspaceId, workspaceId));
      // The workspace id belongs to this browser, not to the file.
      return [name, rows.map((row) => ({ ...row, workspaceId: undefined }))] as const;
    }),
  );
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), tables: Object.fromEntries(entries) });
}

const rows = z.array(z.record(z.string(), z.unknown())).max(50_000);
const envelope = z.object({
  format: z.literal(FORMAT),
  version: z.number().int().positive(),
  exportedAt: z.iso.datetime(),
  tables: z.object(Object.fromEntries(TABLE_NAMES.map((name) => [name, rows])) as Record<TableName, typeof rows>),
});

export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new UserError("글품 백업 파일이 아니에요. ‘백업 받기’로 저장한 .json 파일을 골라 주세요.");
  }
  const parsed = envelope.safeParse(json);
  if (!parsed.success) throw new UserError("글품 백업 파일이 아니거나 내용이 빠져 있어요. 다른 파일을 골라 주세요.");
  if (parsed.data.version > VERSION) throw new UserError("더 새로운 글품에서 만든 백업이에요. 페이지를 새로고침한 뒤 다시 시도해 주세요.");
  return parsed.data;
}

/**
 * Replaces the workspace's rows with the file's, all or nothing. Column types, required values,
 * enums and references are checked by the database itself; any violation leaves current data as it was.
 */
export async function restoreBackup(db: Db, workspaceId: string, backup: Backup): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const name of [...TABLE_NAMES].reverse()) {
        await tx.delete(TABLES[name]).where(eq(TABLES[name].workspaceId, workspaceId));
      }
      for (const name of TABLE_NAMES) {
        const table: PgTable = TABLES[name];
        const values = backup.tables[name].map((row) => toInsert(table, row, workspaceId));
        for (let start = 0; start < values.length; start += 200) {
          await tx.insert(table).values(values.slice(start, start + 200));
        }
      }
      for (const { id, deliveredDraftId } of backup.tables.orders) {
        if (typeof id !== "string" || typeof deliveredDraftId !== "string") continue;
        await tx.update(schema.orders).set({ deliveredDraftId }).where(eq(schema.orders.id, id));
      }
    });
  } catch {
    throw new UserError("백업 파일의 내용이 맞지 않아 불러오지 못했어요. 지금 데이터는 그대로 있어요.");
  }
}

/** Known columns only, with JSON timestamps turned back into dates and the row claimed by this workspace. */
function toInsert(table: PgTable, row: Row, workspaceId: string): Row {
  const values: Row = {};
  for (const [key, column] of Object.entries(getTableColumns(table))) {
    const value = row[key];
    if (value === undefined || key === "deliveredDraftId") continue;
    values[key] = column.dataType === "date" && typeof value === "string" ? new Date(value) : value;
  }
  return { ...values, workspaceId };
}
