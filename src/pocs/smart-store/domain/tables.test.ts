import { describe, expect, it } from "vitest";
import { orderAmounts, orderTimeline } from "./orders";
import { parseFeeRate } from "./categories";
import { dailySalesTable, orderTable, type OrderTableRow } from "./tables";

const at = (iso: string) => new Date(iso);
const row = (over: Partial<OrderTableRow>): OrderTableRow => ({
  orderNo: "2026122512345678",
  orderedAt: at("2026-12-24T16:05:00Z"), // 01:05 on the 25th in Seoul
  status: "shipping",
  productName: "텀블러",
  category: "living",
  quantity: 2,
  customerName: "김도윤",
  region: "서울",
  courier: "한진택배",
  trackingNumber: "600000000001",
  isTest: false,
  amounts: orderAmounts({ quantity: 2, unitPrice: 10_000, unitCost: 4_000, shippingCost: 3_000, feeRateBp: 600 }),
  ...over,
});

describe("CSV tables", () => {
  it("writes the Seoul date and the order's own amounts", () => {
    const [header, line] = orderTable([row({})]);
    expect(line).toHaveLength(header.length);
    expect(String(line[1]).replace(/\s/g, "")).toBe("2026.12.25.");
    expect(line.slice(9, 14)).toEqual([20_000, 8_000, 1_200, 3_000, 7_800]);
  });

  it("writes long numbers as text, because a spreadsheet keeps 15 digits and drops leading zeros", () => {
    const [header, line] = orderTable([row({ trackingNumber: "001234567890" })]);
    expect(line[header.indexOf("주문번호")]).toBe("20261225-12345678");
    expect(line[header.indexOf("송장번호")]).toBe("0012-3456-7890");
    for (const cell of line) expect(String(cell)).not.toMatch(/^(\d{16,}|0\d+)$/);
  });

  it("gives a cancelled order no money, so the column adds up to the sales page", () => {
    expect(orderTable([row({ status: "cancelled" })])[1].slice(9, 14)).toEqual([0, 0, 0, 0, 0]);
  });

  it("lists days with their totals", () => {
    expect(dailySalesTable([{ date: "2026-12-25", orders: 3, revenue: 30, profit: 9 }])[1]).toEqual(["2026-12-25", 3, 30, 9]);
  });
});

describe("orderTimeline", () => {
  const base = { orderedAt: at("2026-12-20"), confirmedAt: null, shippedAt: null, deliveredAt: null, cancelledAt: null };

  it("shows the whole way with the steps still ahead", () => {
    const steps = orderTimeline({ ...base, status: "confirmed", confirmedAt: at("2026-12-21") });
    expect(steps.map((s) => [s.status, s.at !== null, s.current])).toEqual([
      ["new", true, false],
      ["confirmed", true, true],
      ["shipping", false, false],
      ["delivered", false, false],
    ]);
  });

  it("ends a cancelled order at the cancellation", () => {
    const steps = orderTimeline({ ...base, status: "cancelled", cancelledAt: at("2026-12-21") });
    expect(steps.map((s) => s.status)).toEqual(["new", "cancelled"]);
  });
});

describe("parseFeeRate", () => {
  it("reads a percentage as basis points and refuses the rest", () => {
    expect(["4.95", " 5.5% ", "0", "", "abc", "-1", "31"].map(parseFeeRate)).toEqual([495, 550, 0, null, null, null, null]);
  });
});
