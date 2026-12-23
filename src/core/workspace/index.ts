import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { getConnection, platformSchema } from "@/core/db";
import type { Connection } from "@/core/db/connection";
import { FALLBACK_WORKSPACE_ID, WORKSPACE_COOKIE, isWorkspaceId } from "./constants";

export { WORKSPACE_COOKIE } from "./constants";

/** The current visitor's workspace id (the tenant every module scopes its data to). */
export const getWorkspaceId = cache(async (): Promise<string> => {
  const value = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  return isWorkspaceId(value) ? value.toLowerCase() : FALLBACK_WORKSPACE_ID;
});

/**
 * Makes sure the workspace row exists and refreshes `last_seen_at` at most once
 * an hour (so idle workspaces can be purged without a write on every request).
 * Remembered per connection, so a request that moves to the standby database registers there too.
 */
const registerWorkspace = cache(async (connection: Connection): Promise<string> => {
  const workspaceId = await getWorkspaceId();
  const db = connection.db(platformSchema);
  const { workspaces } = platformSchema;
  await db
    .insert(workspaces)
    .values({ id: workspaceId })
    .onConflictDoUpdate({
      target: workspaces.id,
      set: { lastSeenAt: sql`now()` },
      setWhere: sql`${workspaces.lastSeenAt} < now() - interval '1 hour'`,
    });
  return workspaceId;
});

export async function ensureWorkspace(connection?: Connection): Promise<string> {
  return registerWorkspace(connection ?? (await getConnection()));
}
