import { formatNumber, formatPercent, seoulDateKey } from "@/core/format";
import { categoryLabel, type Category } from "./categories";
import { orderAmounts, type OrderLine, type OrderStatus } from "./orders";

/**
 * Sales analytics computed from order rows (never from constants).
 * Cancelled orders count toward the cancellation rate only, not revenue.
 */
export const PERIODS = [7, 14, 30] as const;
export type Period = (typeof PERIODS)[number];

export function isPeriod(value: number): value is Period {
  return (PERIODS as readonly number[]).includes(value);
}

export interface AnalyticsOrder extends OrderLine {
  orderedAt: Date;
  status: OrderStatus;
  category: Category;
  productName: string;
  /** Null once the listing was deleted; sales then group by product name. */
  listingId: string | null;
}

export interface DayPoint {
  date: string;
  revenue: number;
  profit: number;
  orders: number;
}

export interface Totals {
  revenue: number;
  profit: number;
  orders: number;
  units: number;
  cancelled: number;
  /** profit / revenue */
  marginRate: number;
}

export interface CategoryShare {
  category: Category;
  revenue: number;
  share: number;
}

export interface Seller {
  productKey: string;
  listingId: string | null;
  productName: string;
  category: Category;
  units: number;
  revenue: number;
  profit: number;
}

export interface Analytics {
  period: Period;
  days: DayPoint[];
  current: Totals;
  previous: Totals;
  /** Relative change vs the previous period; null when the previous value is 0. */
  change: { revenue: number | null; profit: number | null; orders: number | null; marginRate: number };
  categories: CategoryShare[];
  /** Every product sold in the period, the most money kept first. */
  sellers: Seller[];
}

/** Ways to line products up; the seller's own question ("what earned me money?") comes first. */
export const RANKINGS = [
  { key: "profit", label: "남는 돈" },
  { key: "revenue", label: "매출" },
  { key: "units", label: "판매 개수" },
] as const;
export type Ranking = (typeof RANKINGS)[number]["key"];

export function rankSellers(sellers: readonly Seller[], by: Ranking, limit = 5): Seller[] {
  return sellers.toSorted((a, b) => b[by] - a[by] || b.revenue - a.revenue || b.units - a.units).slice(0, limit);
}

/** "2026-09-24" + n days, calendar arithmetic independent of the server time zone. */
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Seoul day keys, oldest first, ending today. */
export function periodDays(todayKey: string, period: number): string[] {
  return Array.from({ length: period }, (_, i) => addDays(todayKey, i - period + 1));
}

/** Start of a Seoul calendar day as an instant (Seoul has no DST: UTC+9). */
export function seoulDayStart(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00+09:00`);
}

function emptyTotals(): Totals {
  return { revenue: 0, profit: 0, orders: 0, units: 0, cancelled: 0, marginRate: 0 };
}

function relativeChange(current: number, previous: number): number | null {
  return previous === 0 ? null : (current - previous) / Math.abs(previous);
}

export function computeAnalytics(orders: readonly AnalyticsOrder[], todayKey: string, period: Period): Analytics {
  const days = periodDays(todayKey, period);
  const firstDay = days[0];
  const previousFirstDay = addDays(firstDay, -period);
  const points = new Map(days.map((date) => [date, { date, revenue: 0, profit: 0, orders: 0 }]));
  const current = emptyTotals();
  const previous = emptyTotals();
  const byCategory = new Map<Category, number>();
  const byProduct = new Map<string, Seller>();

  for (const order of orders) {
    const day = seoulDateKey(order.orderedAt);
    if (day > todayKey || day < previousFirstDay) continue;
    const inCurrent = day >= firstDay;
    const totals = inCurrent ? current : previous;
    if (order.status === "cancelled") {
      totals.cancelled += 1;
      continue;
    }
    const amounts = orderAmounts(order);
    totals.revenue += amounts.revenue;
    totals.profit += amounts.profit;
    totals.orders += 1;
    totals.units += order.quantity;
    if (!inCurrent) continue;

    const point = points.get(day);
    if (point) {
      point.revenue += amounts.revenue;
      point.profit += amounts.profit;
      point.orders += 1;
    }
    byCategory.set(order.category, (byCategory.get(order.category) ?? 0) + amounts.revenue);
    const productKey = order.listingId ?? `name:${order.productName}`;
    const seller = byProduct.get(productKey) ?? {
      productKey,
      listingId: order.listingId,
      productName: order.productName,
      category: order.category,
      units: 0,
      revenue: 0,
      profit: 0,
    };
    seller.units += order.quantity;
    seller.revenue += amounts.revenue;
    seller.profit += amounts.profit;
    byProduct.set(productKey, seller);
  }

  for (const totals of [current, previous]) {
    totals.marginRate = totals.revenue > 0 ? totals.profit / totals.revenue : 0;
  }

  const categories = [...byCategory.entries()]
    .map(([category, revenue]) => ({ category, revenue, share: current.revenue > 0 ? revenue / current.revenue : 0 }))
    .sort((a, b) => b.revenue - a.revenue);

  const sellers = rankSellers([...byProduct.values()], "profit", Infinity);

  return {
    period,
    days: [...points.values()],
    current,
    previous,
    change: {
      revenue: relativeChange(current.revenue, previous.revenue),
      profit: relativeChange(current.profit, previous.profit),
      orders: relativeChange(current.orders, previous.orders),
      marginRate: current.marginRate - previous.marginRate,
    },
    categories,
    sellers,
  };
}

/** Closer to the average than this, "the thinnest product" would send the seller after the wrong price. */
const THIN_GAP = 0.03;

/** Sentences that point at the next decision, only where the orders support one. */
export function readAnalytics({ days, current, categories, sellers }: Analytics): string[] {
  if (current.orders === 0) return [];
  const lines: string[] = [];
  const best = days.toSorted((a, b) => b.revenue - a.revenue)[0];
  const [, month, day] = best.date.split("-").map(Number);
  lines.push(`매출이 가장 컸던 날은 ${month}월 ${day}일이에요(${best.orders}건, ${formatNumber(best.revenue)}원).`);

  const [lead] = categories;
  if (categories.length > 1) {
    lines.push(`매출의 ${formatPercent(lead.share, 0)}가 ${categoryLabel(lead.category)}에서 나왔어요.`);
  }

  if (sellers.length > 1) {
    const rate = (seller: Seller) => seller.profit / seller.revenue;
    /** As the page prints it; among equals, the one that sells more matters more. */
    const shown = (seller: Seller) => Math.round(rate(seller) * 100);
    const thin = sellers.filter((seller) => seller.revenue > 0).toSorted((a, b) => shown(a) - shown(b) || b.revenue - a.revenue)[0];
    if (thin?.profit < 0) {
      lines.push(`‘${thin.productName}’ 상품은 팔수록 손해예요. 판매가부터 확인해 주세요.`);
    } else if (thin && current.marginRate - rate(thin) >= THIN_GAP) {
      lines.push(
        `‘${thin.productName}’ 상품의 마진율이 가장 낮아요(${formatPercent(rate(thin), 0)}, 전체 평균 ${formatPercent(current.marginRate, 0)}).${
          thin === sellers[0] ? " 가장 많이 남겨 준 상품이라 조금만 올려도 차이가 커요." : ""
        } 판매가를 올릴 여지가 있는지 확인해 보세요.`,
      );
    }
  }

  const received = current.orders + current.cancelled;
  if (current.cancelled > 0) {
    lines.push(`들어온 주문 ${received}건 가운데 ${current.cancelled}건이 취소됐어요(${formatPercent(current.cancelled / received)}).`);
  }
  return lines;
}
