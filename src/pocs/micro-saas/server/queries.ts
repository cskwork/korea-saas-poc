import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getModuleContext } from "@/core/modules/context";
import { BOOKING_WINDOW_DAYS, dateStrip, dayAvailability, isClosedDay } from "../domain/availability";
import type { Shop } from "../db/schema";
import { buildDayBook } from "../domain/daybook";
import { guestAccess } from "../domain/guest";
import {
  NOTICE_TYPES,
  composeNotice,
  defaultCandidate,
  isNoticeType,
  upcomingCandidates,
  type NoticeType,
} from "../domain/notifications";
import { nextToCome, summarizeHistory, tally, weekSeries } from "../domain/stats";
import {
  addDays,
  daysInMonth,
  isDateKey,
  isMonthKey,
  monthGrid,
  monthKeyOf,
  seoulClock,
  startOfWeek,
} from "../domain/time";
import { idSchema } from "../domain/validation";
import { microSaasModule } from "../module";
import {
  bookingsBetween,
  bookingsOn,
  countActiveBetween,
  countPendingFrom,
  dayCounts,
  findBooking,
  hoursOf,
  occupantsOn,
  pendingFrom,
  type BookingRow,
} from "./store/bookings";
import { countCustomers, customerHistory, findCustomer, listCustomers, type CustomerSort } from "./store/customers";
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

export async function getCustomers(params: { query?: string; sort?: CustomerSort }) {
  const { db, workspaceId } = await context();
  const [rows, total] = await Promise.all([
    listCustomers(db, workspaceId, { query: params.query, sort: params.sort, clock: clock() }),
    countCustomers(db, workspaceId),
  ]);
  return { rows, total, clock: clock() };
}

/** 404s for malformed, missing and other workspaces' ids alike. */
export async function getCustomerDetail(id: string) {
  if (!idSchema.safeParse(id).success) notFound();
  const { db, workspaceId } = await context();
  const customer = await findCustomer(db, workspaceId, id);
  if (!customer) notFound();
  const history = await customerHistory(db, workspaceId, id);
  return { customer, history, summary: summarizeHistory(history, clock()), clock: clock() };
}

export async function getBookingDetail(id: string) {
  if (!idSchema.safeParse(id).success) notFound();
  const { db, workspaceId } = await context();
  const booking = await findBooking(db, workspaceId, id);
  if (!booking) notFound();
  const [shop, services] = await Promise.all([findShop(db, workspaceId), listServices(db, workspaceId)]);
  return { booking, shop, services };
}

export async function getNotificationPreview(params: { type?: string; booking?: string }) {
  const { db, workspaceId } = await context();
  const now = clock();
  const type: NoticeType = isNoticeType(params.type) ? params.type : NOTICE_TYPES[0];
  const [shop, soon] = await Promise.all([
    findShop(db, workspaceId),
    bookingsBetween(db, workspaceId, now.date, addDays(now.date, 30)),
  ]);
  const candidates = upcomingCandidates(soon, now).slice(0, 40);
  const requested =
    params.booking && idSchema.safeParse(params.booking).success
      ? (candidates.find((c) => c.id === params.booking) ?? (await findBooking(db, workspaceId, params.booking)))
      : undefined;
  if (requested && !candidates.some((c) => c.id === requested.id)) candidates.unshift(requested);
  const booking: BookingRow | undefined = requested ?? defaultCandidate(type, candidates);
  const message = booking
    ? composeNotice(
        type,
        {
          customerName: booking.customerName,
          date: booking.date,
          startMinute: booking.startMinute,
          serviceName: booking.serviceName,
          shopName: shop.name,
          address: shop.address,
          cancelPolicy: shop.cancelPolicy,
        },
        now.date,
      )
    : null;
  return { type, shop, candidates, booking, message, clock: now };
}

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
  const [shop, services] = await Promise.all([
    findShop(db, workspaceId),
    listServices(db, workspaceId, { activeOnly: true }),
  ]);
  const service = services.find((s) => s.id === params.service);
  return { shop, services, service, slots: service ? await openSlots(shop, service, params) : undefined };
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
  const occupants = (await occupantsOn(db, workspaceId, params.date)).filter((o) => o.id !== params.excludeId);
  const view = dayAvailability({
    date: params.date,
    hours: hoursOf(shop),
    bookings: occupants,
    durationMinutes: service.durationMinutes,
    // The owner can write down earlier bookings too, so nothing is "past" on the slip.
    clock: { date: params.date, minute: -1 },
  });
  return { ...view, seats: shop.seats };
}

export type SlotResponse = NonNullable<Awaited<ReturnType<typeof getSlots>>>;
