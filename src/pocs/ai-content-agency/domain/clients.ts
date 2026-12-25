import type { Length, Tone } from "./content";
import { deliveryPerformance, type DeliveryPerformance, type OrderFacts } from "./stats";

/** An order as the client book and the monthly report read it. */
export interface ClientOrder extends OrderFacts {
  id: string;
  number: number;
  clientName: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  topic: string;
  keywords: string[];
  tone: Tone;
  length: Length;
  /** What was handed over; null before delivery. */
  delivered: { title: string; characters: number } | null;
}

export interface ClientRecord {
  name: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  /** Newest first. */
  orders: ClientOrder[];
  open: number;
  /** The nearest due date among open orders. */
  nextDue: string | null;
  performance: DeliveryPerformance;
  characters: number;
  /** Keywords across all orders, most used first. */
  keywords: string[];
}

/** One spelling per client: "밀과결  베이커리 " and "밀과결 베이커리" are the same shop. */
export function clientKey(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ");
}

function topKeywords(orders: readonly ClientOrder[], limit = 6): string[] {
  const uses = new Map<string, number>();
  for (const keyword of orders.flatMap((order) => order.keywords)) uses.set(keyword, (uses.get(keyword) ?? 0) + 1);
  return [...uses]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([keyword]) => keyword);
}

/** Orders grouped by who asked: clients with open work first, then the most recent. */
export function clientBook(orders: readonly ClientOrder[]): ClientRecord[] {
  const groups = new Map<string, ClientOrder[]>();
  for (const order of orders) {
    const key = clientKey(order.clientName);
    groups.set(key, [...(groups.get(key) ?? []), order]);
  }
  return [...groups]
    .map(([name, group]) => {
      const newest = group.toSorted((a, b) => b.number - a.number);
      const open = newest.filter((order) => order.status !== "delivered");
      return {
        name,
        industry: newest[0].industry,
        // Contacts are optional on a request: keep the latest one that was filled in.
        contactName: newest.find((order) => order.contactName)?.contactName ?? "",
        contactEmail: newest.find((order) => order.contactEmail)?.contactEmail ?? "",
        orders: newest,
        open: open.length,
        nextDue: open.map((order) => order.dueDate).sort()[0] ?? null,
        performance: deliveryPerformance(newest),
        characters: newest.reduce((sum, order) => sum + (order.delivered?.characters ?? 0), 0),
        keywords: topKeywords(newest),
      };
    })
    .sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || b.orders[0].number - a.orders[0].number);
}
