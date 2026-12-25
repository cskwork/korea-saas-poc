import { clientKey, type ClientOrder } from "./clients";
import { CONTENT_KINDS, type ContentKind } from "./content";
import { daysBetween, monthKey } from "./dates";
import { deliveryPerformance, type DeliveryPerformance } from "./stats";

export interface ReportDelivery {
  id: string;
  number: number;
  clientName: string;
  kind: ContentKind;
  title: string;
  deliveredOn: string;
  /** Days past the due date; 0 when on time. */
  lateBy: number;
  characters: number;
}

export interface MonthlyReport {
  month: string;
  client: string | null;
  deliveries: ReportDelivery[];
  received: number;
  characters: number;
  performance: DeliveryPerformance;
  byKind: { kind: ContentKind; count: number }[];
  /** Everyone who had work delivered this month, for the client choice. */
  clients: string[];
  /** Neighbouring months that can hold data; null at either end. */
  previous: string | null;
  next: string | null;
}

/** "2026-01" + n months. */
export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, index - 1 + by, 1));
  return date.toISOString().slice(0, 7);
}

export function isMonth(value: string | undefined): value is string {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "");
}

/** What was handed over in one month, for everyone or for one client. */
export function monthlyReport(
  orders: readonly ClientOrder[],
  { month, client, today }: { month: string; client: string | null; today: string },
): MonthlyReport {
  const deliveredIn = orders.filter(
    (order): order is ClientOrder & { deliveredOn: string } =>
      order.status === "delivered" && order.deliveredOn !== null && monthKey(order.deliveredOn) === month,
  );
  const mine = <T extends ClientOrder>(list: readonly T[]) =>
    client ? list.filter((order) => clientKey(order.clientName) === client) : [...list];
  const delivered = mine(deliveredIn);
  const first = orders.map((order) => monthKey(order.createdOn)).sort()[0] ?? monthKey(today);

  const deliveries = delivered
    .map((order) => ({
      id: order.id,
      number: order.number,
      clientName: clientKey(order.clientName),
      kind: order.kind,
      title: order.delivered?.title ?? order.topic,
      deliveredOn: order.deliveredOn,
      lateBy: Math.max(0, daysBetween(order.dueDate, order.deliveredOn)),
      characters: order.delivered?.characters ?? 0,
    }))
    .sort((a, b) => a.deliveredOn.localeCompare(b.deliveredOn) || a.number - b.number);

  return {
    month,
    client,
    deliveries,
    received: mine(orders).filter((order) => monthKey(order.createdOn) === month).length,
    characters: deliveries.reduce((sum, row) => sum + row.characters, 0),
    performance: deliveryPerformance(delivered),
    byKind: CONTENT_KINDS.map((kind) => ({ kind, count: deliveries.filter((d) => d.kind === kind).length })).filter(
      (row) => row.count > 0,
    ),
    clients: [...new Set(deliveredIn.map((order) => clientKey(order.clientName)))].sort((a, b) => a.localeCompare(b, "ko")),
    previous: month > first ? shiftMonth(month, -1) : null,
    next: month < monthKey(today) ? shiftMonth(month, 1) : null,
  };
}
