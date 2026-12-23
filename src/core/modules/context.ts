import "server-only";
import { cache } from "react";
import { withDatabase, type Database } from "@/core/db";
import { ensureWorkspace, getWorkspaceId } from "@/core/workspace";
import type { ModuleDefinition } from "./define";
import { resetModule, seedModuleIfNeeded } from "./lifecycle";

export interface ModuleContext<TSchema extends Record<string, unknown>> {
  db: Database<TSchema>;
  workspaceId: string;
}

/**
 * Entry point for every module query and action: resolves the tenant
 * (workspace) and seeds the module's demo data on its first visit.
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
  await getWorkspaceId();
  return withDatabase(async (connection): Promise<ModuleContext<TSchema>> => {
    const workspaceId = await ensureWorkspace(connection);
    const db = connection.db(module.schema);
    await seedModuleIfNeeded(db, module, workspaceId);
    return { db, workspaceId };
  });
});

/** Restores the current workspace's demo data for the module ("데모 데이터 초기화"). */
export async function resetModuleData<TSchema extends Record<string, unknown>>(module: ModuleDefinition<TSchema>) {
  await withDatabase(async (connection) => {
    const workspaceId = await ensureWorkspace(connection);
    await resetModule(connection.db(module.schema), module, workspaceId);
  });
}
