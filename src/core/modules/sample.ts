import { createHash } from "node:crypto";
import { eq, getTableColumns, sql, type SQL } from "drizzle-orm";
import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";
import type { Database } from "@/core/db/connection";
import { workspaces } from "@/core/db/schema";
import type { ModuleDefinition } from "./define";
import { deleteModuleRows, workspaceTables } from "./lifecycle";

/**
 * A module's sample data as plain rows, identical on every server instance: the seed runs once
 * per instance and hour in a throwaway workspace, and each visitor's rows are derived from it with
 * ids computed from the workspace, the hour and the row's position. A list rendered by one instance
 * therefore links to a detail page any other instance can open.
 */

export type Row = Record<string, unknown>;

export interface ModuleTable {
  table: PgTable;
  workspaceIdColumn: PgColumn;
  columns: { key: string; isDate: boolean }[];
  /** Column keys that identify a row within the workspace. */
  identity: string[];
}

export interface Sample {
  /** Rows per table, in the order of `moduleTables`. */
  rows: Row[][];
  /** Changes when the sample content changes, so a stored change list is never applied to other rows. */
  hash: string;
}

/** The module's tenant tables, referenced tables first. */
export function moduleTables(schema: Record<string, unknown>): ModuleTable[] {
  const found = workspaceTables(schema);
  const pending = new Map(found.map((entry) => [entry.table, entry]));
  const ordered: typeof found = [];
  while (pending.size > 0) {
    const ready = [...pending.values()].filter(({ table }) =>
      getTableConfig(table).foreignKeys.every((key) => {
        const target = key.reference().foreignTable;
        return target === table || !pending.has(target);
      }),
    );
    // A reference cycle has no order; inserting then relies on deferred checks (see visitor-copy).
    for (const entry of ready.length > 0 ? ready : [...pending.values()]) {
      ordered.push(entry);
      pending.delete(entry.table);
    }
  }
  return ordered.map(({ table, workspaceIdColumn }) => {
    const columns = Object.entries(getTableColumns(table));
    const { primaryKeys } = getTableConfig(table);
    const keyColumns =
      primaryKeys.length > 0
        ? primaryKeys.flatMap((key) => key.columns.map((c) => c.name))
        : columns.flatMap(([, c]) => (c.primary ? [c.name] : []));
    return {
      table,
      workspaceIdColumn,
      columns: columns
        .filter(([key]) => key !== "workspaceId")
        .map(([key, c]) => ({ key, isDate: c.dataType === "date" })),
      identity: columns
        .filter(([, column]) => keyColumns.includes(column.name))
        .map(([key]) => key)
        .filter((key) => key !== "workspaceId"),
    };
  });
}

/** Every row the workspace owns in the module, in insertion order. */
export async function readRows(
  db: Database<Record<string, unknown>>,
  tables: ModuleTable[],
  workspaceId: string,
): Promise<Row[][]> {
  const result: Row[][] = [];
  for (const { table, workspaceIdColumn } of tables) {
    result.push(
      await db
        .select()
        .from(table)
        .where(eq(workspaceIdColumn, workspaceId))
        .orderBy(sql`ctid`),
    );
  }
  return result;
}

const TEMPLATE_REF = /^\u0000(\d+)\.(\d+)$/;

/** Runs the seed for the moment `at` and returns its rows with ids replaced by position marks. */
export async function buildTemplate<TSchema extends Record<string, unknown>>(
  db: Database<TSchema>,
  module: ModuleDefinition<TSchema>,
  at: number,
  owner?: string,
): Promise<Sample> {
  const tables = moduleTables(module.schema);
  const workspaceId = owner ?? crypto.randomUUID();
  await db.insert(workspaces).values({ id: workspaceId }).onConflictDoNothing();
  if (owner) await deleteModuleRows(db, module, owner);
  try {
    const { rows, insertedAt } = await db.transaction(async (tx) => {
      const [clock] = await tx
        .select({ now: sql`now()`.mapWith(workspaces.createdAt) as SQL<Date> })
        .from(workspaces)
        .limit(1);
      await module.seed(tx as unknown as Database<TSchema>, workspaceId, new Date(at));
      return { rows: await readRows(tx as never, tables, workspaceId), insertedAt: clock.now.getTime() };
    });
    const marks = new Map(rows.flatMap((list, t) => list.map((row, i) => [row.id, `\u0000${t}.${i}`] as const)));
    const template = mapValues(rows, (value) => {
      if (typeof value === "string") return value === workspaceId ? "" : (marks.get(value) ?? value);
      // `defaultNow()` columns carry the real clock: move them to the sample's own moment.
      return value instanceof Date && value.getTime() === insertedAt ? new Date(at) : value;
    });
    return { rows: template, hash: createHash("sha256").update(JSON.stringify(template)).digest("hex").slice(0, 10) };
  } finally {
    if (owner) await deleteModuleRows(db, module, owner);
    else await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  }
}

/** The template as one visitor's own rows. */
export function sampleFor(template: Sample, workspaceId: string, at: number): Row[][] {
  const ids = template.rows.map((list, t) => list.map((_, i) => derivedId(`${workspaceId}|${at}|${t}|${i}`)));
  const rows = mapValues(template.rows, (value) => {
    const ref = typeof value === "string" ? TEMPLATE_REF.exec(value) : null;
    return ref ? ids[Number(ref[1])][Number(ref[2])] : value;
  });
  for (const list of rows) for (const row of list) row.workspaceId = workspaceId;
  return rows;
}

/** A stable UUID (version 5 layout) for a name. */
export function derivedId(name: string): string {
  const hex = createHash("sha256").update(name).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Copies rows, passing every leaf (also inside arrays and JSON columns) through `map`. */
function mapValues(rows: Row[][], map: (value: unknown) => unknown): Row[][] {
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === "object" && !(value instanceof Date)) {
      return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, visit(inner)]));
    }
    return map(value);
  };
  return rows.map((list) => list.map((row) => visit(row) as Row));
}
