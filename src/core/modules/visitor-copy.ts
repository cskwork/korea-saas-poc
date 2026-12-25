import { and, eq, inArray, sql } from "drizzle-orm";
import type { Connection, Database } from "@/core/db/connection";
import { workspaceModules, workspaces } from "@/core/db/schema";
import { logger } from "@/core/logger";
import { applyChanges, encodeChanges } from "./changes";
import type { ModuleDefinition } from "./define";
import { buildTemplate, moduleTables, readRows, sampleFor, type ModuleTable, type Row, type Sample } from "./sample";

/**
 * The visitor's copy of a module when no lasting database holds it: sample data plus the changes
 * the browser carries. Any server instance rebuilds the same rows in its in-memory database, so
 * what a visitor saved is still there on the next request, whichever instance answers.
 *
 * Free of `next/headers`, so tests can play several instances against one browser.
 */

/** What the browser stores for one module. */
export interface Stored {
  /** Counts saves; a request carrying an older number raced a newer save. */
  revision: number;
  /** The moment the sample was laid out around (ms, on the hour). */
  at: number;
  hash: string;
  /** Written while the visitor's own database rows were out of reach: those win once they are back. */
  standIn: boolean;
  payload: string;
}

interface Copy {
  revision: number;
  at: number;
  payload: string;
  tables: ModuleTable[];
  base: Row[][];
  sample: Sample;
  savedAt: number;
  usedAt: number;
}

interface Instance {
  copies: Map<string, Copy>;
  templates: Map<string, Promise<Sample>>;
  queues: Map<string, Promise<unknown>>;
}

/** Kept with the connection, not in a module variable: Next bundles this file once per route. */
const REGISTRY = Symbol.for("ksp.visitor-copies");
const holder = globalThis as typeof globalThis & { [REGISTRY]?: WeakMap<Connection, Instance> };
function instanceOf(connection: Connection): Instance {
  const registry = (holder[REGISTRY] ??= new WeakMap());
  let instance = registry.get(connection);
  if (!instance) registry.set(connection, (instance = { copies: new Map(), templates: new Map(), queues: new Map() }));
  return instance;
}

const HOUR = 3_600_000;
const MAX_TEMPLATES = 24;
const MAX_COPIES = 300;
/** A copy used this recently may still be read by a running request. */
const IDLE_MS = 10 * 60_000;
/** Requests that left the browser before a save reached it arrive within this time. */
const RACE_MS = 10_000;

export const sampleMoment = (now = Date.now()) => Math.floor(now / HOUR) * HOUR;

export class ChangesTooLarge extends Error {}

/** Makes sure this instance holds the visitor's rows, exactly as their browser last saw them. */
export async function openVisitorCopy<TSchema extends Record<string, unknown>>(
  connection: Connection,
  module: ModuleDefinition<TSchema>,
  workspaceId: string,
  visit: { at: number; stored?: Stored },
): Promise<void> {
  const instance = instanceOf(connection);
  const key = `${module.id}|${workspaceId}`;
  await inTurn(instance, key, async () => {
    const want = visit.stored ?? { revision: 0, at: visit.at, payload: "", hash: "" };
    const have = instance.copies.get(key);
    if (have) {
      const same = have.revision === want.revision && have.at === want.at && have.payload === want.payload;
      const raced = have.revision > want.revision && Date.now() - have.savedAt < RACE_MS;
      if (same || raced) {
        have.usedAt = Date.now();
        return;
      }
    }

    const tables = moduleTables(module.schema);
    const sample = await templateOf(instance, connection, module, want.at, workspaceId);
    const base = sampleFor(sample, workspaceId, want.at);
    let rows = base;
    if (want.payload && want.hash !== sample.hash) {
      logger.warn("workspace", "sample data changed since the visitor's last save: starting over", {
        module: module.id,
      });
    } else if (want.payload) {
      try {
        rows = applyChanges(tables, base, want.payload, sample, want.at);
      } catch {
        logger.warn("workspace", "a visitor's stored changes could not be read: starting over", { module: module.id });
      }
    }
    await replaceRows(connection, module, tables, workspaceId, rows);
    instance.copies.set(key, {
      revision: want.revision,
      at: want.at,
      payload: want.payload,
      tables,
      base,
      sample,
      savedAt: 0,
      usedAt: Date.now(),
    });
    await forgetIdle(instance, connection, module);
  });
}

/**
 * Compares the visitor's rows with the sample after a mutation. Returns what the browser must now
 * keep, or null when nothing changed. Throws `ChangesTooLarge` (after dropping the unsaved copy)
 * when it does not fit in `limit` characters.
 */
export async function saveVisitorCopy<TSchema extends Record<string, unknown>>(
  connection: Connection,
  module: ModuleDefinition<TSchema>,
  workspaceId: string,
  limit: number,
): Promise<Omit<Stored, "standIn"> | null> {
  const instance = instanceOf(connection);
  const key = `${module.id}|${workspaceId}`;
  return inTurn(instance, key, async () => {
    const copy = instance.copies.get(key);
    if (!copy) return null;
    const current = await readRows(connection.db(module.schema) as never, copy.tables, workspaceId);
    const payload = encodeChanges(copy.tables, copy.base, current, copy.sample, copy.at);
    if (payload === copy.payload) return null;
    if (payload.length > limit) throw new ChangesTooLarge();
    copy.revision += 1;
    copy.payload = payload;
    copy.savedAt = Date.now();
    return { revision: copy.revision, at: copy.at, hash: copy.sample.hash, payload };
  });
}

/** Drops this instance's rows, so the next request rebuilds them from the browser. */
export function dropVisitorCopy(connection: Connection, moduleId: string, workspaceId: string): void {
  instanceOf(connection).copies.delete(`${moduleId}|${workspaceId}`);
}

/** Writes the visitor's current rows to a lasting database (their changes outgrew the browser). */
export async function moveToDatabase<TSchema extends Record<string, unknown>>(
  from: Connection,
  to: Connection,
  module: ModuleDefinition<TSchema>,
  workspaceId: string,
): Promise<void> {
  const tables = moduleTables(module.schema);
  const rows = await readRows(from.db(module.schema) as never, tables, workspaceId);
  await to.db(module.schema).transaction(async (tx) => {
    await tx.insert(workspaces).values({ id: workspaceId }).onConflictDoNothing();
    await tx.insert(workspaceModules).values({ workspaceId, moduleId: module.id }).onConflictDoNothing();
    for (const { table, workspaceIdColumn } of tables) await tx.delete(table).where(eq(workspaceIdColumn, workspaceId));
    await insertRows(tx as never, tables, rows);
  });
}

async function replaceRows<TSchema extends Record<string, unknown>>(
  connection: Connection,
  module: ModuleDefinition<TSchema>,
  tables: ModuleTable[],
  workspaceId: string,
  rows: Row[][],
) {
  await connection.db(module.schema).transaction(async (tx) => {
    // The rows were consistent when they were read; this skips foreign-key order (PGlite only).
    await tx.execute(sql`set local session_replication_role = 'replica'`);
    await tx.insert(workspaces).values({ id: workspaceId }).onConflictDoNothing();
    await tx.insert(workspaceModules).values({ workspaceId, moduleId: module.id }).onConflictDoNothing();
    for (const { table, workspaceIdColumn } of tables) await tx.delete(table).where(eq(workspaceIdColumn, workspaceId));
    await insertRows(tx as never, tables, rows);
  });
}

async function insertRows(db: Database<Record<string, unknown>>, tables: ModuleTable[], rows: Row[][]) {
  for (const [t, { table }] of tables.entries()) {
    for (let i = 0; i < rows[t].length; i += 200) await db.insert(table).values(rows[t].slice(i, i + 200) as never);
  }
}

function templateOf<TSchema extends Record<string, unknown>>(
  instance: Instance,
  connection: Connection,
  module: ModuleDefinition<TSchema>,
  at: number,
  workspaceId: string,
): Promise<Sample> {
  // Rows others open by address carry codes unique to their owner, so those samples are not shared.
  const owner = module.opensToOthers ? workspaceId : undefined;
  const key = `${module.id}|${at}|${owner ?? ""}`;
  let template = instance.templates.get(key);
  if (!template) {
    template = buildTemplate(connection.db(module.schema), module, at, owner);
    instance.templates.set(key, template);
    template.catch(() => instance.templates.delete(key));
    if (instance.templates.size > MAX_TEMPLATES) instance.templates.delete(instance.templates.keys().next().value!);
  }
  return template;
}

/** Keeps an instance's memory bounded: the browser holds everything needed to rebuild a copy. */
async function forgetIdle<TSchema extends Record<string, unknown>>(
  instance: Instance,
  connection: Connection,
  module: ModuleDefinition<TSchema>,
) {
  if (instance.copies.size <= MAX_COPIES) return;
  const prefix = `${module.id}|`;
  const idle = [...instance.copies].filter(
    ([key, copy]) => key.startsWith(prefix) && Date.now() - copy.usedAt > IDLE_MS,
  );
  if (idle.length === 0) return;
  for (const [key] of idle) instance.copies.delete(key);
  const ids = idle.map(([key]) => key.slice(prefix.length));
  const db = connection.db(module.schema);
  for (const { table, workspaceIdColumn } of moduleTables(module.schema)) {
    await db.delete(table).where(inArray(workspaceIdColumn, ids));
  }
  await db
    .delete(workspaceModules)
    .where(and(inArray(workspaceModules.workspaceId, ids), eq(workspaceModules.moduleId, module.id)));
}

/** One rebuild or save at a time per visitor and module. */
async function inTurn<T>(instance: Instance, key: string, work: () => Promise<T>): Promise<T> {
  const before = instance.queues.get(key);
  const mine = (async () => {
    await before?.catch(() => undefined);
    return work();
  })();
  instance.queues.set(key, mine);
  try {
    return await mine;
  } finally {
    if (instance.queues.get(key) === mine) instance.queues.delete(key);
  }
}
