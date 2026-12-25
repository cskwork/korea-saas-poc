import { and, asc, eq, inArray } from "drizzle-orm";
import { UserError } from "@/core/actions";
import { catalogItems, listings, orders } from "../../db/schema";
import type { SmartStoreDb } from "../../db/types";
import type { PurchaseOrder } from "../../domain/purchase";
import { parseTrackingSheet, type TrackingRow } from "../../domain/tracking-sheet";

/** Orders still to be sent by a wholesaler (신규주문 and 발주확인), oldest first. */
export async function openPurchaseOrders(db: SmartStoreDb, workspaceId: string): Promise<PurchaseOrder[]> {
  const rows = await db
    .select({
      id: orders.id,
      orderNo: orders.orderNo,
      status: orders.status,
      title: orders.productName,
      originalName: listings.originalName,
      itemCode: catalogItems.code,
      supplier: listings.supplier,
      quantity: orders.quantity,
      unitCost: orders.unitCost,
      shippingCost: orders.shippingCost,
      customerName: orders.customerName,
      region: orders.region,
    })
    .from(orders)
    .leftJoin(listings, and(eq(listings.id, orders.listingId), eq(listings.workspaceId, workspaceId)))
    .leftJoin(catalogItems, and(eq(catalogItems.id, listings.catalogItemId), eq(catalogItems.workspaceId, workspaceId)))
    .where(and(eq(orders.workspaceId, workspaceId), inArray(orders.status, ["new", "confirmed"])))
    .orderBy(asc(orders.orderedAt));
  return rows.map(({ title, originalName, ...row }) => ({ ...row, itemName: originalName ?? title }));
}

/** 신규주문 → 발주확인 for the orders on one sheet. Orders that already moved on are left alone. */
export async function confirmOrders(
  db: SmartStoreDb,
  workspaceId: string,
  ids: readonly string[],
  now: Date = new Date(),
): Promise<number> {
  const moved = await db
    .update(orders)
    .set({ status: "confirmed", confirmedAt: now })
    .where(and(eq(orders.workspaceId, workspaceId), inArray(orders.id, [...ids]), eq(orders.status, "new")))
    .returning({ id: orders.id });
  if (moved.length === 0) throw new UserError("이미 처리한 주문이에요. 새로고침해 주세요.");
  return moved.length;
}

/**
 * 발주확인 → 배송중 for every usable row of a pasted tracking sheet, all in one transaction.
 * `skipped` holds the line numbers that were not used, so the seller can finish them.
 */
export async function shipFromSheet(
  db: SmartStoreDb,
  workspaceId: string,
  text: string,
  now: Date = new Date(),
): Promise<{ shipped: number; skipped: number[] }> {
  return db.transaction(async (tx) => {
    const waiting = await tx
      .select({ id: orders.id, orderNo: orders.orderNo })
      .from(orders)
      .where(and(eq(orders.workspaceId, workspaceId), eq(orders.status, "confirmed")))
      .for("update");
    const rows = parseTrackingSheet(text, waiting);
    const usable = rows.filter((row): row is Extract<TrackingRow, { ok: true }> => row.ok);
    if (usable.length === 0) throw new UserError("등록할 수 있는 송장이 없어요. 표시된 문제를 고쳐 주세요.");
    for (const row of usable) {
      await tx
        .update(orders)
        .set({ status: "shipping", shippedAt: now, courier: row.courier, trackingNumber: row.trackingNumber })
        .where(and(eq(orders.workspaceId, workspaceId), eq(orders.id, row.id)));
    }
    return { shipped: usable.length, skipped: rows.filter((row) => !row.ok).map((row) => row.line) };
  });
}
