import { describe, expect, it } from "vitest";
import { bookingFilterQuery, parseBookingFilter, periodOptions } from "./booking-filter";
import { bookingTable } from "./booking-table";
import { customerListQuery, parseCustomerList } from "./customer-list";
import { formatInterval, revisitOf } from "./revisit";

describe("booking filter", () => {
  it("falls back to upcoming bookings of any status for unknown values", () => {
    expect(parseBookingFilter({ when: "2026-13", status: "done", page: "-2" })).toEqual({
      when: "upcoming",
      status: "any",
      query: "",
      page: 1,
    });
  });

  it("drops characters the database refuses", () => {
    expect(parseBookingFilter({ when: "0000-01", q: "\0김\0" })).toMatchObject({ when: "upcoming", query: "김" });
    expect(parseCustomerList({ q: "\0" }).query).toBe("");
  });

  it("round-trips through the address and leaves defaults out", () => {
    const filter = parseBookingFilter({ when: "2026-11", status: "pending", q: " 김미영 ", page: "3" });
    expect(bookingFilterQuery(filter)).toBe(`?when=2026-11&status=pending&q=${encodeURIComponent("김미영")}&page=3`);
    expect(bookingFilterQuery(parseBookingFilter({}))).toBe("");
  });

  it("keeps an older month from the address among the choices", () => {
    expect(periodOptions("2026-12-25", "2026-05").map((o) => o.value)).toEqual([
      "upcoming", "past", "all", "2026-12", "2026-11", "2026-10", "2026-05",
    ]);
  });
});

describe("customer list address", () => {
  it("round-trips the overdue view together with search and sort", () => {
    const list = parseCustomerList({ q: "이", sort: "recent", due: "1" });
    expect(parseCustomerList(Object.fromEntries(new URLSearchParams(customerListQuery(list))))).toEqual(list);
  });
});

describe("revisitOf", () => {
  const span = { visits: 4, firstVisit: "2026-10-01", lastVisit: "2026-11-12", nextVisit: null };

  it("averages the days between visits and marks a regular late after one and a half intervals", () => {
    expect(revisitOf(span, "2026-12-03")).toEqual({ everyDays: 14, sinceDays: 21, due: false });
    expect(revisitOf(span, "2026-12-04")?.due).toBe(true);
  });

  it("is not late with a booking ahead, and says nothing about fewer than three visits", () => {
    expect(revisitOf({ ...span, nextVisit: "2026-12-30" }, "2026-12-20")?.due).toBe(false);
    expect(revisitOf({ ...span, visits: 2 }, "2026-12-20")).toBeNull();
    expect(revisitOf({ ...span, lastVisit: "2026-10-01" }, "2026-12-20")).toBeNull();
  });

  it("speaks in weeks when the days come to whole weeks", () => {
    expect([formatInterval(10), formatInterval(21), formatInterval(22), formatInterval(25)]).toEqual(["10일", "3주", "3주", "25일"]);
  });
});

describe("bookingTable", () => {
  it("writes one readable row per booking under a header of the same width", () => {
    const [header, first] = bookingTable([
      {
        date: "2026-12-25", startMinute: 990, durationMinutes: 60, customerName: "임하늘", customerPhone: "010-3557-8271",
        serviceName: "클리닉", price: 30_000, status: "pending", source: "online", memo: "",
      },
    ]);
    expect(first).toEqual(["2026-12-25", "금", "16:30", "17:30", "임하늘", "010-3557-8271", "클리닉", 30_000, "대기", "온라인 예약", ""]);
    expect(first).toHaveLength(header.length);
  });
});
