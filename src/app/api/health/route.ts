import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { databaseErrorCode, getPrimaryConnection, isStorageTemporary, platformSchema } from "@/core/db";
import type { Connection } from "@/core/db/connection";
import { aiStatus } from "@/core/ai";
import { serializeError, logger } from "@/core/logger";

export const dynamic = "force-dynamic";

/**
 * Liveness + dependency check for uptime monitors. `status` is "degraded" when the database
 * answers but refuses writes: pages then run on temporary in-memory data.
 */
export async function GET() {
  const startedAt = Date.now();
  try {
    const connection = await getPrimaryConnection();
    await connection
      .db(platformSchema)
      .select({ ok: sql<number>`1` })
      .from(sql`(select 1) as probe`);
    const writeError = await probeWrite(connection);
    return NextResponse.json({
      status: writeError ? "degraded" : "ok",
      database: {
        driver: connection.kind,
        target: connection.target,
        persistent: connection.kind === "postgres" || !process.env.VERCEL,
        writable: !writeError,
        ...(writeError ? { errorCode: writeError } : {}),
        servingTemporaryData: await isStorageTemporary(),
      },
      ai: aiStatus(),
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    logger.error("health", "database check failed", serializeError(error));
    return NextResponse.json({ status: "error", database: "unreachable" }, { status: 503 });
  }
}

class Rollback extends Error {}

/** Tries a workspace insert and rolls it back. Returns the SQLSTATE when the database refuses it. */
async function probeWrite(connection: Connection): Promise<string | null> {
  try {
    await connection.db(platformSchema).transaction(async (tx) => {
      await tx.insert(platformSchema.workspaces).values({ id: crypto.randomUUID() });
      throw new Rollback();
    });
    return null;
  } catch (error) {
    if (error instanceof Rollback) return null;
    logger.error("health", "database refuses writes", serializeError(error));
    return databaseErrorCode(error) ?? "unknown";
  }
}
