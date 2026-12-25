import type { BookingSource, BookingStatus } from "../db/schema";
import { WEEKDAY_LABELS, addDays, daysInMonth, hasBegun, shiftMonth, weekdayOf, type Clock } from "./time";

/**
 * 월 결산: what the book says about one month. A visit is a confirmed booking whose time has
 * come; revenue is the price of those visits. Bookings still ahead are counted apart, so the
 * running month never looks better than it is.
 */

export interface ReportRow {
  date: string;
  startMinute: number;
  status: BookingStatus;
  source: BookingSource;
  serviceName: string;
  price: number;
  customerId: string;
}

export interface ServiceShare {
  name: string;
  visits: number;
  revenue: number;
  /** Part of the month's revenue, 0…1. */
  share: number;
}

export interface MonthReport {
  visits: number;
  revenue: number;
  /** Average price per visit; 0 without visits. */
  perVisit: number;
  /** Bookings already due that were cancelled, and their part of all due bookings. */
  cancelled: number;
  cancelRate: number;
  /** Bookings already due whose customer did not come. */
  noShows: number;
  onlineRate: number;
  /** Confirmed bookings of this month still to come. */
  ahead: { count: number; revenue: number };
  customers: { all: number; fresh: number; returning: number };
  services: ServiceShare[];
  days: { date: string; visits: number; revenue: number }[];
  /** Visits by weekday (월…일) and opening hour. */
  heat: { hours: number[]; rows: { weekday: number; label: string; counts: number[]; total: number }[]; max: number };
}

/** Monday first, as Korean shop calendars read a week. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function monthReport(input: {
  month: string;
  rows: readonly ReportRow[];
  clock: Clock;
  /** Each customer's first visit ever, to tell new customers from returning ones. */
  firstVisits: ReadonlyMap<string, string>;
  hours: { openMinute: number; closeMinute: number };
}): MonthReport {
  const { month, clock, firstVisits, hours } = input;
  const rows = input.rows.filter((row) => row.date.startsWith(month));
  const due = rows.filter((row) => hasBegun(row.date, row.startMinute, clock));
  const visits = due.filter((row) => row.status === "confirmed");
  const ahead = rows.filter((row) => row.status === "confirmed" && !hasBegun(row.date, row.startMinute, clock));
  const cancelled = due.filter((row) => row.status === "cancelled").length;
  const revenue = sumPrice(visits);
  const customerIds = new Set(visits.map((row) => row.customerId));
  const fresh = [...customerIds].filter((id) => firstVisits.get(id)?.startsWith(month)).length;

  return {
    visits: visits.length,
    revenue,
    perVisit: visits.length > 0 ? Math.round(revenue / visits.length) : 0,
    cancelled,
    cancelRate: due.length > 0 ? cancelled / due.length : 0,
    noShows: due.filter((row) => row.status === "no_show").length,
    onlineRate: visits.length > 0 ? visits.filter((row) => row.source === "online").length / visits.length : 0,
    ahead: { count: ahead.length, revenue: sumPrice(ahead) },
    customers: { all: customerIds.size, fresh, returning: customerIds.size - fresh },
    services: serviceShares(visits, revenue),
    days: monthDays(month).map((date) => {
      const onDay = visits.filter((row) => row.date === date);
      return { date, visits: onDay.length, revenue: sumPrice(onDay) };
    }),
    heat: heatOf(visits, hours),
  };
}

const sumPrice = (rows: readonly { price: number }[]) => rows.reduce((sum, row) => sum + row.price, 0);

function monthDays(month: string): string[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => addDays(`${month}-01`, i));
}

function serviceShares(visits: readonly ReportRow[], revenue: number): ServiceShare[] {
  return [...new Set(visits.map((row) => row.serviceName))]
    .map((name) => {
      const rows = visits.filter((row) => row.serviceName === name);
      return { name, visits: rows.length, revenue: sumPrice(rows), share: revenue > 0 ? sumPrice(rows) / revenue : 0 };
    })
    .sort((a, b) => b.revenue - a.revenue || b.visits - a.visits || a.name.localeCompare(b.name, "ko"));
}

function heatOf(visits: readonly ReportRow[], shop: { openMinute: number; closeMinute: number }): MonthReport["heat"] {
  // A booking written down outside today's opening hours still gets a row.
  const used = visits.map((row) => Math.floor(row.startMinute / 60));
  const first = Math.min(Math.floor(shop.openMinute / 60), ...used);
  const last = Math.max(Math.ceil(shop.closeMinute / 60) - 1, ...used);
  const hours = Array.from({ length: Math.max(1, last - first + 1) }, (_, i) => first + i);
  const rows = WEEK.map((weekday) => {
    const onDay = visits.filter((row) => weekdayOf(row.date) === weekday);
    const counts = hours.map((hour) => onDay.filter((row) => Math.floor(row.startMinute / 60) === hour).length);
    return { weekday, label: WEEKDAY_LABELS[weekday], counts, total: onDay.length };
  });
  return { hours, rows, max: Math.max(1, ...rows.flatMap((row) => row.counts)) };
}

export interface Comparison {
  /** Which days of the month before this compares with. */
  until: string;
  visits: number;
  revenue: number;
}

/**
 * The month before, cut at the same day while the month is still running, so 25 days are never
 * compared with 30. Null when the book does not reach back to the start of that month.
 */
export function previousMonth(input: {
  month: string;
  rows: readonly ReportRow[];
  clock: Clock;
  bookSince: string | null;
}): Comparison | null {
  const { month, rows, clock, bookSince } = input;
  const before = shiftMonth(month, -1);
  // A shop closed on the 1st may open its book a few days in: a week of slack.
  if (!bookSince || bookSince > addDays(`${before}-01`, 6)) return null;
  const running = clock.date.startsWith(month);
  const today = Number(clock.date.slice(8));
  const lastDay = Math.min(running ? today : 31, daysInMonth(before));
  const until = `${before}-${String(lastDay).padStart(2, "0")}`;
  const visits = rows.filter((row) => {
    if (row.status !== "confirmed" || !row.date.startsWith(before) || row.date > until) return false;
    // The cut day ends at this time of day, unless the month before had no such day and is over.
    return !running || row.date < until || lastDay < today || row.startMinute <= clock.minute;
  });
  return { until, visits: visits.length, revenue: sumPrice(visits) };
}

/** Plain sentences an owner can act on, from the numbers alone. Empty for a thin month. */
export function readReport(report: MonthReport): string[] {
  if (report.visits < 10) return [];
  const lines: string[] = [];
  const { hours, rows } = report.heat;
  const busiest = Math.max(...rows.map((row) => row.total));
  const busyDays = rows.filter((row) => row.total === busiest).map((row) => row.label);
  const byHour = hours.map((hour, i) => ({ hour, count: rows.reduce((sum, row) => sum + row.counts[i], 0) }));
  const peak = byHour.toSorted((a, b) => b.count - a.count)[0];
  const quiet = byHour.toSorted((a, b) => a.count - b.count)[0];
  lines.push(
    `${busyDays.join("·")}요일이 ${busyDays.length > 1 ? "각각 " : ""}${busiest}건으로 가장 붐볐고, 시간으로는 ${peak.hour}시대 예약이 가장 많았어요(${peak.count}건).`,
  );
  if (quiet.count * 2 <= peak.count) {
    lines.push(`${quiet.hour}시대는 ${quiet.count}건으로 가장 한가했어요. 할인이나 짧은 서비스를 안내하기 좋은 시간이에요.`);
  }
  const [top] = report.services;
  if (top) lines.push(`매출의 ${Math.round(top.share * 100)}%는 ${top.name}에서 나왔어요.`);
  if (report.cancelled > 0) {
    lines.push(`예약 ${report.visits + report.cancelled + report.noShows}건 가운데 ${report.cancelled}건이 취소됐어요. 전날 리마인더로 방문 여부를 미리 확인해 보세요.`);
  }
  if (report.noShows > 0) {
    lines.push(`오지 않은 손님이 ${report.noShows}명 있었어요. 안내 문구에서 다시 예약을 권하는 글을 복사해 보내 보세요.`);
  }
  return lines;
}
