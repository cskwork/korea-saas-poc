import type { BookingStatus } from "../db/schema";
import { formatMonthLabel, isMonthKey, monthKeyOf, shiftMonth } from "./time";

/** The booking list's address: ?when=&status=&q=&page=. Defaults stay out of it. */

export const BOOKING_PAGE_SIZE = 30;

const PERIODS = ["upcoming", "past", "all"] as const;
type Period = (typeof PERIODS)[number];

export interface BookingFilter {
  /** A period, or one month as "YYYY-MM". */
  when: Period | (string & {});
  status: BookingStatus | "any";
  query: string;
  page: number;
}

const STATUSES: readonly BookingStatus[] = ["pending", "confirmed", "cancelled", "no_show"];

type Raw = Partial<Record<"when" | "status" | "q" | "page", string>>;

export function parseBookingFilter(raw: Raw): BookingFilter {
  const { when = "", status, q = "", page } = raw;
  const known = (PERIODS as readonly string[]).includes(when) || isMonthKey(when);
  return {
    when: known ? when : "upcoming",
    status: STATUSES.find((known) => known === status) ?? "any",
    // Postgres text cannot hold a NUL, which a hand-edited address can.
    query: q.replaceAll("\0", "").trim().slice(0, 40),
    page: /^[1-9]\d{0,4}$/.test(page ?? "") ? Number(page) : 1,
  };
}

export function bookingFilterQuery(filter: Partial<BookingFilter>): string {
  const params = new URLSearchParams();
  if (filter.when && filter.when !== "upcoming") params.set("when", filter.when);
  if (filter.status && filter.status !== "any") params.set("status", filter.status);
  if (filter.query) params.set("q", filter.query);
  if (filter.page && filter.page > 1) params.set("page", String(filter.page));
  const search = params.toString();
  return search ? `?${search}` : "";
}

/** Choices of the period select: the three periods, then this month and the two before (or the one asked for). */
export function periodOptions(today: string, selected: string): { value: string; label: string }[] {
  const month = monthKeyOf(today);
  const months = [month, shiftMonth(month, -1), shiftMonth(month, -2)];
  if (isMonthKey(selected) && !months.includes(selected)) months.push(selected);
  return [
    { value: "upcoming", label: "다가오는 예약" },
    { value: "past", label: "지난 예약" },
    { value: "all", label: "전체 기간" },
    ...months.map((value) => ({ value, label: formatMonthLabel(value) })),
  ];
}
