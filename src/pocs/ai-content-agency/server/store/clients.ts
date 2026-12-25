import { and, eq } from "drizzle-orm";
import { seoulDateKey } from "@/core/format";
import { drafts, orders } from "../../db/schema";
import type { ClientOrder } from "../../domain/clients";
import { countCharacters } from "../../domain/content";
import type { Db } from "./db";

/** Every order with what was delivered for it: the source of the client book and the monthly report. */
export async function listClientOrders(db: Db, workspaceId: string): Promise<ClientOrder[]> {
  const rows = await db
    .select({ order: orders, title: drafts.title, body: drafts.body })
    .from(orders)
    .leftJoin(drafts, and(eq(drafts.id, orders.deliveredDraftId), eq(drafts.workspaceId, workspaceId)))
    .where(eq(orders.workspaceId, workspaceId));
  return rows.map(({ order, title, body }) => ({
    id: order.id,
    number: order.number,
    clientName: order.clientName,
    industry: order.industry,
    contactName: order.contactName,
    contactEmail: order.contactEmail,
    topic: order.topic,
    kind: order.kind,
    status: order.status,
    keywords: order.keywords,
    tone: order.tone,
    length: order.length,
    createdOn: seoulDateKey(order.createdAt),
    dueDate: order.dueDate,
    deliveredOn: order.deliveredAt ? seoulDateKey(order.deliveredAt) : null,
    delivered: title !== null && body !== null ? { title, characters: countCharacters(body).withSpaces } : null,
  }));
}
