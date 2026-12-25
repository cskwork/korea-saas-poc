import { describe, expect, it } from "vitest";
import { monthReport, previousMonth, readReport, type ReportRow } from "./report";

const row = (over: Partial<ReportRow>): ReportRow => ({
  date: "2026-12-10",
  startMinute: 600,
  status: "confirmed",
  source: "owner",
  serviceName: "커트",
  price: 15_000,
  customerId: "a",
  ...over,
});
const hours = { openMinute: 600, closeMinute: 1200 };
const clock = { date: "2026-12-15", minute: 720 };
const report = (rows: ReportRow[], firstVisits = new Map<string, string>()) =>
  monthReport({ month: "2026-12", rows, clock, firstVisits, hours });

describe("monthReport", () => {
  it("counts only confirmed bookings whose time has come, and keeps the ones ahead apart", () => {
    const result = report([
      row({}),
      row({ date: "2026-12-15", startMinute: 720 }), // starting right now
      row({ date: "2026-12-15", startMinute: 750, price: 50_000 }), // later today
      row({ status: "pending" }),
      row({ status: "cancelled" }),
      row({ status: "cancelled", date: "2026-12-20" }), // cancelled, not due yet
      row({ date: "2026-11-30", price: 99_000 }), // another month
    ]);
    expect(result).toMatchObject({
      visits: 2,
      revenue: 30_000,
      perVisit: 15_000,
      cancelled: 1,
      ahead: { count: 1, revenue: 50_000 },
    });
    expect(result.cancelRate).toBeCloseTo(1 / 4);
  });

  it("orders services by revenue and gives their share", () => {
    const { services } = report([row({}), row({}), row({ serviceName: "펌", price: 50_000 })]);
    expect(services.map((s) => [s.name, s.visits, s.revenue])).toEqual([
      ["펌", 1, 50_000],
      ["커트", 2, 30_000],
    ]);
    expect(services[0].share).toBeCloseTo(50 / 80);
  });

  it("tells first-time customers from returning ones", () => {
    const firsts = new Map([
      ["a", "2026-10-01"],
      ["b", "2026-12-10"],
    ]);
    expect(report([row({}), row({}), row({ customerId: "b" })], firsts).customers).toEqual({ all: 2, fresh: 1, returning: 1 });
  });

  it("lays visits out Monday first by hour, with a row for a visit outside opening hours", () => {
    const { heat, days } = report([row({ date: "2026-12-14", startMinute: 630 }), row({ date: "2026-12-13", startMinute: 540 })]);
    expect(heat.rows.map((r) => r.label).join("")).toBe("월화수목금토일");
    expect(heat.hours[0]).toBe(9);
    expect(heat.hours.at(-1)).toBe(19);
    expect(heat.rows[0].counts[1]).toBe(1);
    expect(heat.rows[6].counts[0]).toBe(1);
    expect(days).toHaveLength(31);
  });

  it("stays at zero, not NaN, for an empty month", () => {
    const empty = report([]);
    expect([empty.perVisit, empty.cancelRate, empty.onlineRate]).toEqual([0, 0, 0]);
    expect(readReport(empty)).toEqual([]);
  });
});

describe("readReport", () => {
  it("names every weekday that ties for the busiest", () => {
    const week = (date: string) => Array.from({ length: 5 }, () => row({ date }));
    // 2026-12-08 is a Tuesday, 2026-12-10 a Thursday.
    const [first] = readReport(report([...week("2026-12-08"), ...week("2026-12-10")]));
    expect(first).toContain("화·목요일이 각각 5건으로");
  });
});

describe("previousMonth", () => {
  const rows = [
    row({ date: "2026-11-15", startMinute: 700 }),
    row({ date: "2026-11-15", startMinute: 800 }), // later than now on the same day
    row({ date: "2026-11-28" }),
    row({ date: "2026-11-02", status: "cancelled" }),
  ];

  it("cuts the month before at the same day and time while the month runs", () => {
    expect(previousMonth({ month: "2026-12", rows, clock, bookSince: "2026-10-30" })).toEqual({
      until: "2026-11-15",
      visits: 1,
      revenue: 15_000,
    });
  });

  it("compares whole months once the month is over", () => {
    const later = { date: "2027-01-03", minute: 0 };
    expect(previousMonth({ month: "2026-12", rows, clock: later, bookSince: "2026-10-30" })).toMatchObject({
      until: "2026-11-30",
      visits: 3,
    });
  });

  it("does not compare with a month the book only partly covers", () => {
    expect(previousMonth({ month: "2026-12", rows, clock, bookSince: "2026-11-20" })).toBeNull();
    expect(previousMonth({ month: "2026-12", rows, clock, bookSince: null })).toBeNull();
  });

  it("clamps the cut to a shorter month", () => {
    const march = { date: "2027-03-31", minute: 600 };
    expect(previousMonth({ month: "2027-03", rows: [], clock: march, bookSince: "2026-01-01" })?.until).toBe("2027-02-28");
  });

  it("counts the whole last day of a shorter month", () => {
    const late = [row({ date: "2026-11-30", startMinute: 1100 })];
    const lastDay = { date: "2026-12-31", minute: 600 };
    const compare = (now: typeof lastDay) => previousMonth({ month: "2026-12", rows: late, clock: now, bookSince: "2026-10-01" });
    expect(compare(lastDay)).toMatchObject({ until: "2026-11-30", visits: 1 });
    expect(compare({ ...lastDay, date: "2026-12-30" })).toMatchObject({ until: "2026-11-30", visits: 0 });
  });
});
