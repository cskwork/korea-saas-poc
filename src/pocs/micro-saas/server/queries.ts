import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getModuleContext } from "@/core/modules/context";
import { BOOKING_WINDOW_DAYS, dateStrip, dayAvailability, isClosedDay, overlapping } from "../domain/availability";
import type { Shop } from "../db/schema";
import { BOOKING_PAGE_SIZE, type BookingFilter } from "../domain/booking-filter";
import type { CustomerListParams } from "../domain/customer-list";
import { buildDayBook } from "../domain/daybook";
import { guestAccess } from "../domain/guest";
import {
  NOTICE_TYPES,
  composeNotice,
  MISSED_DAYS,
  defaultCandidate,
  isNoticeType,
  missedVisits,
  noticeQueue,
  noticeText,
  upcomingCandidates,
  type NoticeType,
} from "../domain/notifications";
import { monthReport, previousMonth, readReport } from "../domain/report";
import { revisitOf } from "../domain/revisit";
import { isExpected } from "../domain/status";
import { nextToCome, summarizeHistory, tally, weekSeries } from "../domain/stats";
import {
  addDays,
  daysInMonth,
  hasBegun,
  isDateKey,
  isMonthKey,
  monthGrid,
  monthKeyOf,
  seoulClock,
  shiftMonth,
  startOfWeek,
} from "../domain/time";
import { idSchema } from "../domain/validation";
import { microSaasModule } from "../module";
import {
  bookOpening,
  bookingsBetween,
  bookingsOn,
  countActiveBetween,
  countPendingFrom,
  dayCounts,
  findBooking,
  hoursOf,
  occupantsOn,
  pendingFrom,
  searchBookings,
  type BookingRow,
} from "./store/bookings";
import { ownBookingIds } from "./own-bookings";
import { countCustomers, customerHistory, findCustomer, listCustomers } from "./store/customers";
import { findService, findShop, listServices } from "./store/shop";

/**
 * Reads for the /micro-saas pages. Every function resolves the visitor's workspace and the
 * shop's clock (Asia/Seoul) once per request, then delegates to the store functions.
 */

const context = cache(() => getModuleContext(microSaasModule));
const clock = cache(() => seoulClock());

/** Shell data: the owner block, the new-booking slip's services and hours. */
export const getShell = cache(async () => {
  const { db, workspaceId } = await context();
  const [shop, services] = await Promise.all([findShop(db, workspaceId), listServices(db, workspaceId)]);
  return { shop, services, today: clock().date };
});

export async function getDashboard() {
  const { db, workspaceId } = await context();
  const now = clock();
  const weekStart = startOfWeek(now.date);
  const [shop, today, pending, pendingTotal, week] = await Promise.all([
    findShop(db, workspaceId),
    bookingsOn(db, workspaceId, now.date),
    pendingFrom(db, workspaceId, now, 6),
    countPendingFrom(db, workspaceId, now),
    bookingsBetween(db, workspaceId, weekStart, addDays(weekStart, 6)),
  ]);
  const hours = hoursOf(shop);
  return {
    clock: now,
    shop,
    closedToday: isClosedDay(hours, now.date),
    tally: tally(today),
    next: nextToCome(today, now),
    lines: buildDayBook({ date: now.date, bookings: today, hours, clock: now, ghosts: true }),
    pending,
    pendingTotal,
    week: weekSeries(week, weekStart, now.date),
  };
}

export async function getCalendar(params: { month?: string; date?: string }) {
  const { db, workspaceId } = await context();
  const now = clock();
  const selected = params.date && isDateKey(params.date) ? params.date : undefined;
  const month =
    params.month && isMonthKey(params.month) ? params.month : monthKeyOf(selected ?? now.date);
  const cells = monthGrid(month);
  const day = selected ?? (monthKeyOf(now.date) === month ? now.date : `${month}-01`);
  const [shop, counts, dayRows] = await Promise.all([
    findShop(db, workspaceId),
    dayCounts(db, workspaceId, cells[0].date, cells[cells.length - 1].date),
    bookingsOn(db, workspaceId, day),
  ]);
  const hours = hoursOf(shop);
  const byDate = new Map(counts.map((c) => [c.date, c]));
  return {
    clock: now,
    month,
    day,
    daysInMonth: daysInMonth(month),
    cells: cells.map((cell) => ({
      ...cell,
      active: byDate.get(cell.date)?.active ?? 0,
      pending: byDate.get(cell.date)?.pending ?? 0,
      closed: isClosedDay(hours, cell.date),
    })),
    dayClosed: isClosedDay(hours, day),
    dayTally: tally(dayRows),
    lines: buildDayBook({ date: day, bookings: dayRows, hours, clock: now, ghosts: true }),
  };
}

/** One page of the booking list. A page past the end falls back to the last one. */
export async function getBookingList(filter: BookingFilter) {
  const { db, workspaceId } = await context();
  const now = clock();
  const read = (page: number) =>
    searchBookings(db, workspaceId, filter, now, { limit: BOOKING_PAGE_SIZE, offset: (page - 1) * BOOKING_PAGE_SIZE });
  const first = await read(filter.page);
  const pages = Math.max(1, Math.ceil(first.total / BOOKING_PAGE_SIZE));
  const page = Math.min(filter.page, pages);
  const { rows, total } = page === filter.page ? first : await read(page);
  return { rows, total, page, pages, clock: now };
}

/** Everything the list matches, for the spreadsheet. */
export async function getBookingExport(filter: BookingFilter) {
  const { db, workspaceId } = await context();
  const { rows } = await searchBookings(db, workspaceId, filter, clock(), { limit: 10_000 });
  return { rows, today: clock().date };
}

export async function getMonthReport(params: { month?: string }) {
  const { db, workspaceId } = await context();
  const now = clock();
  const thisMonth = monthKeyOf(now.date);
  // A month ahead has nothing to settle yet.
  const month = params.month && isMonthKey(params.month) && params.month <= thisMonth ? params.month : thisMonth;
  const [shop, rows, opening] = await Promise.all([
    findShop(db, workspaceId),
    bookingsBetween(db, workspaceId, `${shiftMonth(month, -1)}-01`, `${month}-${String(daysInMonth(month)).padStart(2, "0")}`),
    bookOpening(db, workspaceId, now),
  ]);
  const report = monthReport({ month, rows, clock: now, firstVisits: opening.firstVisits, hours: shop });
  return {
    shop,
    clock: now,
    month,
    running: month === thisMonth,
    report,
    before: previousMonth({ month, rows, clock: now, bookSince: opening.since }),
    bookSince: opening.since,
    reading: readReport(report),
  };
}

export async function getCustomers(params: CustomerListParams) {
  const { db, workspaceId } = await context();
  const now = clock();
  const [found, total] = await Promise.all([
    listCustomers(db, workspaceId, { query: params.query, sort: params.sort, clock: now }),
    countCustomers(db, workspaceId),
  ]);
  const all = found.map((row) => ({ ...row, revisit: revisitOf(row, now.date) }));
  const due = all.filter((row) => row.revisit?.due);
  return { rows: params.due ? due : all, dueCount: due.length, total, clock: now };
}

/** 404s for malformed, missing and other workspaces' ids alike. */
export async function getCustomerDetail(id: string) {
  if (!idSchema.safeParse(id).success) notFound();
  const { db, workspaceId } = await context();
  const customer = await findCustomer(db, workspaceId, id);
  if (!customer) notFound();
  const history = await customerHistory(db, workspaceId, id);
  const summary = summarizeHistory(history, clock());
  const revisit = revisitOf({ ...summary, nextVisit: summary.next?.date ?? null }, clock().date);
  return { customer, history, summary, revisit, clock: clock() };
}

export async function getBookingDetail(id: string) {
  if (!idSchema.safeParse(id).success) notFound();
  const { db, workspaceId } = await context();
  const booking = await findBooking(db, workspaceId, id);
  if (!booking) notFound();
  const [shop, services, customer, history] = await Promise.all([
    findShop(db, workspaceId),
    listServices(db, workspaceId),
    findCustomer(db, workspaceId, booking.customerId),
    customerHistory(db, workspaceId, booking.customerId),
  ]);
  return {
    booking,
    shop,
    services,
    clock: clock(),
    customer: {
      memo: customer?.memo ?? "",
      summary: summarizeHistory(history, clock()),
      others: history.filter((row) => row.id !== booking.id).slice(0, 5),
    },
  };
}

export async function getNotificationPreview(params: { type?: string; booking?: string }) {
  const { db, workspaceId } = await context();
  const now = clock();
  const type: NoticeType = isNoticeType(params.type) ? params.type : NOTICE_TYPES[0];
  const [shop, soon] = await Promise.all([
    findShop(db, workspaceId),
    bookingsBetween(db, workspaceId, addDays(now.date, -MISSED_DAYS), addDays(now.date, 30)),
  ]);
  const missed = missedVisits(soon, now);
  // A notice about a missed visit is only ever about one: without any, there is nothing to preview.
  const candidates = type === "missed" ? [...missed] : upcomingCandidates(soon, now).slice(0, 40);
  const requested =
    params.booking && idSchema.safeParse(params.booking).success
      ? (candidates.find((c) => c.id === params.booking) ?? (await findBooking(db, workspaceId, params.booking)))
      : undefined;
  if (requested && !candidates.some((c) => c.id === requested.id)) candidates.unshift(requested);
  const booking: BookingRow | undefined = requested ?? defaultCandidate(type, candidates);
  const compose = (row: BookingRow, about: NoticeType) =>
    composeNotice(
      about,
      {
        customerName: row.customerName,
        date: row.date,
        startMinute: row.startMinute,
        serviceName: row.serviceName,
        shopName: shop.name,
        address: shop.address,
        cancelPolicy: shop.cancelPolicy,
      },
      now.date,
    );
  const message = booking ? compose(booking, type) : null;
  const toSend = (row: BookingRow, about: NoticeType) => ({
    id: row.id,
    type: about,
    customerName: row.customerName,
    phone: row.customerPhone,
    date: row.date,
    startMinute: row.startMinute,
    serviceName: row.serviceName,
    text: noticeText(compose(row, about), shop.name),
  });
  const queue = noticeQueue(soon, now);
  return {
    type,
    shop,
    candidates,
    booking,
    message,
    text: message ? noticeText(message, shop.name) : null,
    queue: {
      missed: missed.map((row) => toSend(row, "missed")),
      reminderDate: queue.reminders?.date ?? null,
      reminders: (queue.reminders?.rows ?? []).map((row) => toSend(row, "reminder")),
      cancelled: queue.cancelled.map((row) => toSend(row, "cancel")),
    },
    clock: now,
  };
}

export type NoticeToSend = Awaited<ReturnType<typeof getNotificationPreview>>["queue"]["reminders"][number];

export async function getPricing() {
  const { db, workspaceId } = await context();
  const now = clock();
  const month = monthKeyOf(now.date);
  const [shop, monthlyBookings, customers] = await Promise.all([
    findShop(db, workspaceId),
    countActiveBetween(db, workspaceId, `${month}-01`, `${month}-${String(daysInMonth(month)).padStart(2, "0")}`),
    countCustomers(db, workspaceId),
  ]);
  return { shop, usage: { monthlyBookings, customers } };
}

export async function getSettings() {
  const { db, workspaceId } = await context();
  const [shop, services] = await Promise.all([findShop(db, workspaceId), listServices(db, workspaceId)]);
  return { shop, services };
}

const DATE_STRIP_DAYS = 14;

/**
 * Free slots for a visit of a given length: the two-week strip, and the slots of the requested
 * day (or of the first day with room). `excludeId` is the booking being moved, which must not
 * block itself.
 */
async function openSlots(
  shop: Shop,
  visit: { durationMinutes: number; excludeId?: string },
  params: { date?: string; time?: string },
) {
  const { db, workspaceId } = await context();
  const now = clock();
  const lastDay = addDays(now.date, BOOKING_WINDOW_DAYS);
  const rules = { hours: hoursOf(shop), durationMinutes: visit.durationMinutes, clock: now };
  const others = <T extends { id: string }>(rows: T[]) => rows.filter((row) => row.id !== visit.excludeId);

  const soon = await bookingsBetween(db, workspaceId, now.date, addDays(now.date, DATE_STRIP_DAYS - 1));
  const strip = dateStrip({ ...rules, days: DATE_STRIP_DAYS, bookings: others(soon) });
  const requested = params.date && isDateKey(params.date) && params.date >= now.date && params.date <= lastDay;
  const date = requested ? params.date : strip.find((d) => d.open > 0)?.date;
  const availability = date
    ? dayAvailability({ ...rules, date, bookings: others(await occupantsOn(db, workspaceId, date)) })
    : undefined;
  const slot = availability?.closedDay
    ? undefined
    : availability?.slots.find((s) => s.state === "open" && String(s.minute) === params.time);
  return { strip, date, availability, slot, lastDay, today: now.date };
}

export type OpenSlots = Awaited<ReturnType<typeof openSlots>>;

export async function getBookingPage(params: { service?: string; date?: string; time?: string }) {
  const { db, workspaceId } = await context();
  const ownIds = await ownBookingIds();
  const [shop, services, ...mine] = await Promise.all([
    findShop(db, workspaceId),
    listServices(db, workspaceId, { activeOnly: true }),
    ...ownIds.map((id) => findBooking(db, workspaceId, id)),
  ]);
  const service = services.find((s) => s.id === params.service);
  /** This customer's visits still to come, the nearest first. */
  const own = mine
    .filter((b): b is BookingRow => b !== undefined && isExpected(b.status) && !hasBegun(b.date, b.startMinute, clock()))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute);
  return { shop, services, own, service, slots: service ? await openSlots(shop, service, params) : undefined };
}

const JUST_MOVED_MS = 60_000;

/** The customer's own booking page: what is booked, and the free slots while they are moving it. */
export async function getGuestBooking(id: string, params: { change?: string; date?: string; time?: string; moved?: string } = {}) {
  if (!idSchema.safeParse(id).success) notFound();
  const { db, workspaceId } = await context();
  const [shop, booking] = await Promise.all([findShop(db, workspaceId), findBooking(db, workspaceId, id)]);
  if (!booking) notFound();
  const access = guestAccess(booking, shop.cancelPolicy, clock());
  const changing = access.ok && params.change !== undefined;
  const visit = { durationMinutes: booking.durationMinutes, excludeId: booking.id };
  // The address keeps ?moved=1, so the message also needs a recent change.
  const justMoved = params.moved !== undefined && Date.now() - booking.updatedAt.getTime() < JUST_MOVED_MS;
  return { shop, booking, access, justMoved, slots: changing ? await openSlots(shop, visit, params) : undefined };
}

/** The customer's receipt after booking online (same visitor, same workspace). */
export async function getReceipt(id: string) {
  if (!idSchema.safeParse(id).success) notFound();
  const { db, workspaceId } = await context();
  const booking = await findBooking(db, workspaceId, id);
  if (!booking || booking.source !== "online") notFound();
  return booking;
}

/** Slot view for the owner's new-booking slip (JSON route). */
export async function getSlots(params: { date: string; serviceId: string; excludeId?: string }) {
  const { db, workspaceId } = await context();
  const [shop, service] = await Promise.all([
    findShop(db, workspaceId),
    findService(db, workspaceId, params.serviceId),
  ]);
  if (!service) return null;
  const occupants = (await bookingsOn(db, workspaceId, params.date)).filter((o) => o.id !== params.excludeId);
  const view = dayAvailability({
    date: params.date,
    hours: hoursOf(shop),
    bookings: occupants,
    durationMinutes: service.durationMinutes,
    // The owner can write down earlier bookings too, so nothing is "past" on the slip.
    clock: { date: params.date, minute: -1 },
  });
  const who = (minute: number) => overlapping(occupants, minute, service.durationMinutes).map((o) => o.customerName);
  return { ...view, slots: view.slots.map((slot) => ({ ...slot, who: slot.taken > 0 ? who(slot.minute) : [] })), seats: shop.seats };
}

export type SlotResponse = NonNullable<Awaited<ReturnType<typeof getSlots>>>;
