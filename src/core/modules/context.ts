import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { UserError, setActionScope } from "@/core/actions";
import { getMemoryConnection, getPrimaryConnection, refusesWrites, withDatabase, type Database } from "@/core/db";
import type { Connection } from "@/core/db/connection";
import { workspaceModules } from "@/core/db/schema";
import { logger, serializeError } from "@/core/logger";
import { ensureWorkspace, getWorkspaceId } from "@/core/workspace";
import { MAX_CHANGES_LENGTH, readSampleTime, readStored, writeSampleTime, writeStored } from "@/core/workspace/visit";
import type { ModuleDefinition } from "./define";
import { deleteModuleRows, resetModule, seedModuleIfNeeded } from "./lifecycle";
import {
  ChangesTooLarge,
  dropVisitorCopy,
  moveToDatabase,
  openVisitorCopy,
  sampleMoment,
  saveVisitorCopy,
} from "./visitor-copy";

export interface ModuleContext<TSchema extends Record<string, unknown>> {
  db: Database<TSchema>;
  workspaceId: string;
  /** The visitor's own rows are out of reach for now: they see sample data instead. */
  standIn: boolean;
}

type AnyModule = ModuleDefinition<Record<string, unknown>>;

/**
 * Entry point for every module query and action: resolves the tenant (workspace) and the database
 * that holds its rows. Where they live:
 *
 *  - a lasting PGlite directory (local): there, seeded on the first visit;
 *  - the shared Postgres: visitors who already have rows in it, and modules others open by address;
 *  - otherwise: an in-memory copy rebuilt from the sample plus the changes the browser carries,
 *    so looking around never writes to the shared database.
 *
 * ```ts
 * const { db, workspaceId } = await getModuleContext(smartStore);
 * return db.select().from(products).where(eq(products.workspaceId, workspaceId));
 * ```
 */
export async function getModuleContext<TSchema extends Record<string, unknown>>(
  module: ModuleDefinition<TSchema>,
): Promise<ModuleContext<TSchema>> {
  return openModule(module) as Promise<ModuleContext<TSchema>>;
}

/** Once per module and render: the layout, the page and the storage notice share one lookup. */
const openModule = cache(async <TSchema extends Record<string, unknown>>(module: ModuleDefinition<TSchema>) => {
  // Reading the cookie first makes the page dynamic before `next build` can open the database.
  const workspaceId = await getWorkspaceId();
  const memory = await getMemoryConnection();
  if (!memory) {
    return withDatabase(async (connection): Promise<ModuleContext<TSchema>> => {
      await ensureWorkspace(connection);
      const db = connection.db(module.schema);
      await seedModuleIfNeeded(db, module, workspaceId);
      return { db, workspaceId, standIn: false };
    });
  }

  const [time, stored] = await Promise.all([readSampleTime(), readStored()]);
  const mayBeInDatabase = module.opensToOthers || time.inDatabase;
  let standIn = false;
  if (mayBeInDatabase && !(stored && !stored.standIn)) {
    const lasting = await openInDatabase(module, workspaceId, memory);
    if (lasting === "out") standIn = true;
    else if (lasting) return { db: lasting, workspaceId, standIn };
  }

  await openVisitorCopy(memory, module, workspaceId, { at: time.at, stored });
  actionCopies.getStore()?.set(module.id, { module: module as unknown as AnyModule, memory, workspaceId, standIn });
  return { db: memory.db(module.schema), workspaceId, standIn };
});

/** The visitor's rows in the configured database: undefined when they have none, "out" when it cannot say. */
async function openInDatabase<TSchema extends Record<string, unknown>>(
  module: ModuleDefinition<TSchema>,
  workspaceId: string,
  memory: Connection,
): Promise<Database<TSchema> | "out" | undefined> {
  return withDatabase(async (connection) => {
    if (connection === memory) return "out";
    const db = connection.db(module.schema);
    const seeded = await db
      .select({ moduleId: workspaceModules.moduleId })
      .from(workspaceModules)
      .where(and(eq(workspaceModules.workspaceId, workspaceId), eq(workspaceModules.moduleId, module.id)))
      .limit(1);
    if (seeded.length === 0 && !module.opensToOthers) return undefined;
    try {
      await ensureWorkspace(connection);
      if (seeded.length === 0) await seedModuleIfNeeded(db, module, workspaceId);
    } catch (error) {
      // A full database still shows what it holds.
      if (!refusesWrites(error)) throw error;
      if (seeded.length === 0) return "out";
    }
    return db;
  });
}

/** Restores the current workspace's demo data for the module ("데모 데이터 초기화"). */
export async function resetModuleData<TSchema extends Record<string, unknown>>(module: ModuleDefinition<TSchema>) {
  const { db, workspaceId, standIn } = await getModuleContext(module);
  const memory = await getMemoryConnection();
  if (!memory || module.opensToOthers) {
    await resetModule(db, module, workspaceId);
    return;
  }
  if (db !== memory.db(module.schema)) {
    // Fresh sample data needs no room in the shared database; if it refuses even this, the browser's copy still wins.
    await deleteModuleRows(db, module, workspaceId).catch((error: unknown) => {
      logger.warn("workspace", "could not delete a reset workspace's rows", serializeError(error));
    });
  }
  actionCopies.getStore()?.delete(module.id);
  dropVisitorCopy(memory, module.id, workspaceId);
  const revision = ((await readStored())?.revision ?? 0) + 1;
  await writeStored(module.id, { revision, at: sampleMoment(), hash: "", standIn, payload: "" });
}

interface ActionCopy {
  module: AnyModule;
  memory: Connection;
  workspaceId: string;
  standIn: boolean;
}

/** The copies a server action opened: saved to the browser once the action succeeds. */
const actionCopies = new AsyncLocalStorage<Map<string, ActionCopy>>();

setActionScope(async (handler) => {
  const opened = new Map<string, ActionCopy>();
  return actionCopies.run(opened, () =>
    handler(async () => {
      for (const copy of opened.values()) await keepInBrowser(copy);
    }),
  );
});

async function keepInBrowser({ module, memory, workspaceId, standIn }: ActionCopy) {
  try {
    const saved = await saveVisitorCopy(memory, module, workspaceId, MAX_CHANGES_LENGTH);
    if (saved) await writeStored(module.id, { ...saved, standIn });
  } catch (error) {
    if (!(error instanceof ChangesTooLarge)) throw error;
    // More than a browser cookie holds: this visitor gets a place in the shared database, if it has room.
    const primary = await getPrimaryConnection();
    const moved =
      primary !== memory &&
      !standIn &&
      (await moveToDatabase(memory, primary, module, workspaceId).then(
        () => true,
        (reason: unknown) => {
          logger.warn("workspace", "no room for a large workspace", serializeError(reason));
          return false;
        },
      ));
    dropVisitorCopy(memory, module.id, workspaceId);
    if (!moved) {
      throw new UserError(
        "체험판에 담아 둘 수 있는 양을 넘어서 이번 내용은 저장하지 못했어요. 필요 없는 기록을 지우거나 데모 데이터를 초기화한 뒤 다시 시도해 주세요.",
      );
    }
    await writeStored(module.id, null);
    await writeSampleTime({ ...(await readSampleTime()), inDatabase: true });
  }
}
