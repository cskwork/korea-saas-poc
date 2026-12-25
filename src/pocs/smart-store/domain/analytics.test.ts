import { describe, expect, it } from "vitest";
import { addDays, computeAnalytics,
  rankSellers, periodDays, readAnalytics, seoulDayStart, type AnalyticsOrder } from "./analytics";

const TODAY = "2026-09-24";

function order(day: string, overrides: Partial<AnalyticsOrder> = {}): AnalyticsOrder {
  return {
    // 10:00 Seoul on the given day
    orderedAt: new Date(`${day}T10:00:00+09:00`),
    status: "delivered",
    category: "living",
    productName: "스테인리스 텀블러",
    listingId: "tumbler",
    quantity: 1,
    unitPrice: 10_000,
    unitCost: 4_000,
    shippingCost: 2_000,
    feeRateBp: 600,
    ...overrides,
  };
}

describe("date helpers", () => {
  it("adds calendar days across month ends", () => {
    expect(addDays("2026-09-30", 1)).toBe("2026-10-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("lists the period's days oldest first", () => {
    expect(periodDays(TODAY, 3)).toEqual(["2026-09-22", "2026-09-23", "2026-09-24"]);
  });

  it("starts Seoul days at 15:00 UTC the day before", () => {
    expect(seoulDayStart(TODAY).toISOString()).toBe("2026-09-23T15:00:00.000Z");
  });
});

describe("computeAnalytics", () => {
  it("buckets orders by Seoul day and compares with the previous period", () => {
    const orders = [
      order(TODAY, { quantity: 2 }),
      order(addDays(TODAY, -6)),
      order(addDays(TODAY, -7)), // previous period
      order(addDays(TODAY, -3), { status: "cancelled" }),
      order(addDays(TODAY, -20)), // outside both periods
    ];
    const a = computeAnalytics(orders, TODAY, 7);

    expect(a.days).toHaveLength(7);
    expect(a.days.at(-1)).toEqual({ date: TODAY, revenue: 20_000, profit: 20_000 - 8_000 - 1_200 - 2_000, orders: 1 });
    expect(a.current.orders).toBe(2);
    expect(a.current.units).toBe(3);
    expect(a.current.cancelled).toBe(1);
    expect(a.current.revenue).toBe(30_000);
    expect(a.previous.orders).toBe(1);
    expect(a.previous.revenue).toBe(10_000);
    expect(a.change.revenue).toBeCloseTo(2, 5);
  });

  it("uses the Seoul day even when UTC is still the day before", () => {
    // 00:30 Seoul on TODAY is 15:30 UTC on the previous day.
    const a = computeAnalytics([order(TODAY, { orderedAt: new Date("2026-09-23T15:30:00Z") })], TODAY, 7);
    expect(a.days.at(-1)?.orders).toBe(1);
  });

  it("ranks sellers by the money they keep first, and shares revenue by category", () => {
    const orders = [
      order(TODAY, { listingId: "a", productName: "A", unitPrice: 30_000, category: "fashion" }),
      order(TODAY, { listingId: "b", productName: "B", unitPrice: 10_000, quantity: 3, category: "living" }),
      order(TODAY, { listingId: null, productName: "B", unitPrice: 10_000, category: "living" }),
    ];
    const a = computeAnalytics(orders, TODAY, 7);
    expect(rankSellers(a.sellers, "revenue").map((s) => [s.listingId, s.units, s.revenue])).toEqual([
      ["b", 3, 30_000], // ties on revenue break on units
      ["a", 1, 30_000],
      [null, 1, 10_000], // a deleted listing's sales group by name
    ]);
    // The most sold is not the most kept.
    const thinner = computeAnalytics(
      [
        order(TODAY, { listingId: "sold", unitPrice: 30_000, unitCost: 26_000, quantity: 3 }),
        order(TODAY, { listingId: "kept", unitPrice: 30_000, unitCost: 5_000 }),
      ],
      TODAY,
      7,
    );
    expect(thinner.sellers[0].listingId).toBe("kept");
    expect(rankSellers(thinner.sellers, "units")[0].listingId).toBe("sold");
    expect(a.categories.map((c) => c.category)).toEqual(["living", "fashion"]);
    expect(a.categories.reduce((sum, c) => sum + c.share, 0)).toBeCloseTo(1, 5);
  });

  it("reports no change when the previous period is empty", () => {
    const a = computeAnalytics([order(TODAY)], TODAY, 14);
    expect(a.change.revenue).toBeNull();
    expect(a.current.marginRate).toBeCloseTo(a.current.profit / a.current.revenue, 5);
  });

  it("handles no orders at all", () => {
    const a = computeAnalytics([], TODAY, 30);
    expect(a.days).toHaveLength(30);
    expect(a.current).toMatchObject({ revenue: 0, orders: 0, marginRate: 0 });
    expect(a.sellers).toEqual([]);
  });
});

describe("readAnalytics", () => {
  const order = (over: Partial<AnalyticsOrder>): AnalyticsOrder => ({
    orderedAt: new Date("2026-12-24T03:00:00Z"),
    status: "delivered",
    category: "living",
    productName: "텀블러",
    listingId: "a",
    quantity: 1,
    unitPrice: 20_000,
    unitCost: 5_000,
    shippingCost: 3_000,
    feeRateBp: 600,
    ...over,
  });
  const read = (orders: AnalyticsOrder[]) => readAnalytics(computeAnalytics(orders, "2026-12-25", 7));

  it("names the best day, the leading category, the thinnest seller and the cancellations", () => {
    const lines = read([
      order({}),
      order({ listingId: "b", productName: "이어폰", category: "digital", unitCost: 18_000 }),
      order({ status: "cancelled" }),
    ]);
    expect(lines[0]).toContain("12월 24일");
    expect(lines[2]).toContain("이어폰");
    expect(lines[2]).toContain("손해");
    expect(lines[3]).toContain("3건 가운데 1건");
  });

  it("names the lowest margin even when that product earned the most, with the average beside it", () => {
    const lines = read([
      order({ listingId: "jacket", productName: "자켓", unitPrice: 60_000, unitCost: 32_000 }),
      order({ listingId: "umbrella", productName: "우산", unitCost: 6_000 }),
      order({ listingId: "cup", productName: "텀블러" }),
    ]);
    expect(lines.filter((line) => line.includes("마진율"))).toEqual([expect.stringMatching(/‘자켓’ 상품의 마진율이 가장 낮아요.*전체 평균 \d+%/)]);
  });

  it("gives no margin advice when every product keeps about the same", () => {
    const lines = read([order({}), order({ listingId: "b", productName: "이어폰", unitCost: 5_200 })]);
    expect(lines.join()).not.toContain("마진율");
  });

  it("says nothing without sales", () => {
    expect(read([order({ status: "cancelled" })])).toEqual([]);
  });
});
