import { SUPPLIER_LABEL, type Supplier } from "./categories";
import type { OrderStatus } from "./orders";

/**
 * 발주서: open orders gathered per wholesaler, so the seller places one purchase per 도매처
 * instead of one per buyer. The same rows go out as a CSV whose empty 택배사·송장번호 columns
 * the wholesaler fills in; ./tracking-sheet reads that file back.
 */

export interface PurchaseOrder {
  id: string;
  orderNo: string;
  status: OrderStatus;
  /** The wholesaler's own name for the item, falling back to the listing title. */
  itemName: string;
  /** Wholesaler item code; null for products typed in by hand. */
  itemCode: string | null;
  supplier: Supplier | null;
  quantity: number;
  unitCost: number;
  shippingCost: number;
  customerName: string;
  region: string;
}

export interface PurchaseLine {
  key: string;
  itemName: string;
  itemCode: string | null;
  unitCost: number;
  quantity: number;
  orderCount: number;
  cost: number;
}

export interface PurchaseSheet {
  supplier: Supplier | null;
  label: string;
  orders: PurchaseOrder[];
  lines: PurchaseLine[];
  quantity: number;
  goodsCost: number;
  shippingCost: number;
  /** What the seller pays this wholesaler. */
  total: number;
}

export function supplierName(supplier: Supplier | null): string {
  return supplier ? SUPPLIER_LABEL[supplier] : "도매처 미지정";
}

/** One sheet per wholesaler, largest payment first; orders without a known wholesaler come last. */
export function buildPurchaseSheets(orders: readonly PurchaseOrder[]): PurchaseSheet[] {
  const bySupplier = groupBy(orders, (order) => order.supplier);
  return [...bySupplier.entries()]
    .map(([supplier, group]) => toSheet(supplier, group))
    .sort((a, b) => Number(a.supplier === null) - Number(b.supplier === null) || b.total - a.total);
}

function toSheet(supplier: Supplier | null, orders: PurchaseOrder[]): PurchaseSheet {
  // The same item bought at two prices stays on two lines, so every line's arithmetic holds.
  const byItem = groupBy(orders, (order) => `${order.itemCode ?? order.itemName}|${order.unitCost}`);
  const lines = [...byItem.entries()].map(([key, group]): PurchaseLine => {
    const quantity = sum(group, (order) => order.quantity);
    const { itemName, itemCode, unitCost } = group[0];
    return { key, itemName, itemCode, unitCost, quantity, orderCount: group.length, cost: unitCost * quantity };
  });
  const goodsCost = sum(lines, (line) => line.cost);
  const shippingCost = sum(orders, (order) => order.shippingCost);
  return {
    supplier,
    label: supplierName(supplier),
    orders,
    lines: lines.sort((a, b) => b.quantity - a.quantity || a.itemName.localeCompare(b.itemName, "ko")),
    quantity: sum(lines, (line) => line.quantity),
    goodsCost,
    shippingCost,
    total: goodsCost + shippingCost,
  };
}

function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

const sum = <T>(items: readonly T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0);

const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;

/** The sheet as a message to paste into the wholesaler's order form or chat. */
export function purchaseSheetText(sheet: PurchaseSheet, dateLabel: string): string {
  return [
    `[발주서] ${sheet.label} · ${dateLabel}`,
    "",
    ...sheet.lines.map(
      (line, index) =>
        `${index + 1}. ${line.itemCode ? `${line.itemCode} ` : ""}${line.itemName} × ${line.quantity}개 (${won(line.unitCost)}) = ${won(line.cost)}`,
    ),
    "",
    `상품 ${won(sheet.goodsCost)} + 배송비 ${won(sheet.shippingCost)} = 합계 ${won(sheet.total)}`,
    "",
    "받는 분",
    ...sheet.orders.map(
      (order) => `- ${formatOrderNo(order.orderNo)} ${order.customerName} (${order.region}) ${order.itemName} ${order.quantity}개`,
    ),
  ].join("\n");
}

const CSV_HEADER = [
  "주문번호", "도매처", "상품코드", "상품명", "수량", "매입단가", "상품금액", "배송비", "받는분", "지역", "택배사", "송장번호",
];

/** One row per parcel. Starts with a BOM so Excel opens the Korean text correctly. */
export function purchaseCsv(orders: readonly PurchaseOrder[]): string {
  const rows = orders.map((order) => [
    formatOrderNo(order.orderNo),
    supplierName(order.supplier),
    order.itemCode ?? "",
    order.itemName,
    order.quantity,
    order.unitCost,
    order.unitCost * order.quantity,
    order.shippingCost,
    order.customerName,
    order.region,
    "",
    "",
  ]);
  return `\uFEFF${[CSV_HEADER, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** Quotes where needed, and defuses text a spreadsheet would run as a formula. */
function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * "2026122360245319" → "20261223-60245319". Spreadsheets keep only 15 digits of a number,
 * so a bare 16-digit order number would come back damaged; the hyphen keeps it text.
 */
export function formatOrderNo(orderNo: string): string {
  return orderNo.replace(/^(\d{8})(\d{8})$/, "$1-$2");
}
