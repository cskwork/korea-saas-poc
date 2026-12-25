import { and, asc, count, desc, eq, gte, ilike, inArray, lte, min, or, sql, type SQL } from "drizzle-orm";
import { UserError } from "@/core/actions";
import { SLOT_PROBLEM_MESSAGES, checkOnlineSlot, checkSlot, type Occupant, type ShopHours } from "../../domain/availability";
import type { BookingFilter } from "../../domain/booking-filter";
import { guestAccess } from "../../domain/guest";
import { isExpected } from "../../domain/status";
import { daysInMonth, formatMinute, hasBegun, isMonthKey, type Clock } from "../../domain/time";
import type {
  BookingUpdateInput,
  OnlineBookingInput,
  OwnerBookingInput,
} from "../../domain/validation";
import { bookings, customers, type BookingSource, type BookingStatus, type Shop } from "../../db/schema";
import { likePattern, matchesCustomer, upsertCustomer } from "./customers";
import { findService, lockShop, type Db } from "./shop";

/** A booking with its customer, as every book and list shows it. */
export interface BookingRow {
  id: string;
  date: string;
  startMinute: number;
  durationMinutes: number;
  status: BookingStatus;
  source: BookingSource;
  serviceId: string | null;
  serviceName: string;
  price: number;
  memo: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  createdAt: Date;
  updatedAt: Date;
}

const rowColumns = {
  id: bookings.id,
  date: bookings.date,
  startMinute: bookings.startMinute,
  durationMinutes: bookings.durationMinutes,
  status: bookings.status,
  source: bookings.source,
  serviceId: bookings.serviceId,
  serviceName: bookings.serviceName,
  price: bookings.price,
  memo: bookings.memo,
  createdAt: bookings.createdAt,
  updatedAt: bookings.updatedAt,
  customerId: bookings.customerId,
  customerName: customers.name,
  customerPhone: customers.phone,
};

function selectRows(db: Db) {
  return db.select(rowColumns).from(bookings).innerJoin(customers, eq(customers.id, bookings.customerId));
}

export function hoursOf(shop: Shop): ShopHours {
  return {
    openMinute: shop.openMinute,
    closeMinute: shop.closeMinute,
    seats: shop.seats,
    closedWeekdays: shop.closedWeekdays,
  };
}

export async function bookingsOn(db: Db, workspaceId: string, date: string): Promise<BookingRow[]> {
  return selectRows(db)
    .where(and(eq(bookings.workspaceId, workspaceId), eq(bookings.date, date)))
    .orderBy(asc(bookings.startMinute), asc(bookings.createdAt));
}

export async function bookingsBetween(db: Db, workspaceId: string, from: string, to: string): Promise<BookingRow[]> {
  return selectRows(db)
    .where(and(eq(bookings.workspaceId, workspaceId), gte(bookings.date, from), lte(bookings.date, to)))
    .orderBy(asc(bookings.date), asc(bookings.startMinute), asc(bookings.createdAt));
}

/** Compared as text: a database whose migration is still pending does not know the newest status yet. */
const statusIs = (status: BookingStatus) => sql`${bookings.status}::text = ${status}`;
const expected = inArray(bookings.status, ["pending", "confirmed"]);

const stillAhead = (clock: Clock) =>
  sql`(${bookings.date} > ${clock.date} or (${bookings.date} = ${clock.date} and ${bookings.startMinute} >= ${clock.minute}))`;

function inPeriod(when: BookingFilter["when"], clock: Clock): SQL | undefined {
  if (when === "upcoming") return stillAhead(clock);
  if (when === "past") return sql`not ${stillAhead(clock)}`;
  if (isMonthKey(when)) return and(gte(bookings.date, `${when}-01`), lte(bookings.date, `${when}-${daysInMonth(when)}`));
  return undefined;
}

/** The booking list: by period, status, and customer name, phone or service. Upcoming reads forward, the rest backward. */
export async function searchBookings(
  db: Db,
  workspaceId: string,
  filter: Omit<BookingFilter, "page">,
  clock: Clock,
  page: { limit: number; offset?: number },
): Promise<{ rows: BookingRow[]; total: number }> {
  const matches = and(
    eq(bookings.workspaceId, workspaceId),
    inPeriod(filter.when, clock),
    filter.status === "any" ? undefined : statusIs(filter.status),
    filter.query ? or(matchesCustomer(filter.query), ilike(bookings.serviceName, likePattern(filter.query))) : undefined,
  );
  const order = filter.when === "upcoming" ? asc : desc;
  const [rows, [counted]] = await Promise.all([
    selectRows(db)
      .where(matches)
      .orderBy(order(bookings.date), order(bookings.startMinute), order(bookings.id))
      .limit(page.limit)
      .offset(page.offset ?? 0),
    db
      .select({ n: count() })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .where(matches),
  ]);
  return { rows, total: counted?.n ?? 0 };
}

/** The first day in the book, and each customer's first visit (the month report's baseline). */
export async function bookOpening(db: Db, workspaceId: string, clock: Clock) {
  const [[opening], firsts] = await Promise.all([
    db.select({ since: min(bookings.date) }).from(bookings).where(eq(bookings.workspaceId, workspaceId)),
    db
      .select({ customerId: bookings.customerId, date: min(bookings.date) })
      .from(bookings)
      .where(and(eq(bookings.workspaceId, workspaceId), eq(bookings.status, "confirmed"), lte(bookings.date, clock.date)))
      .groupBy(bookings.customerId),
  ]);
  return {
    since: opening?.since ?? null,
    firstVisits: new Map(firsts.flatMap((row) => (row.date ? [[row.customerId, row.date] as const] : []))),
  };
}

/** Pending bookings from now on: the decisions still waiting for a stamp. */
export async function pendingFrom(db: Db, workspaceId: string, clock: Clock, limit = 8): Promise<BookingRow[]> {
  return selectRows(db)
    .where(
      and(
        eq(bookings.workspaceId, workspaceId),
        eq(bookings.status, "pending"),
        stillAhead(clock),
      ),
    )
    .orderBy(asc(bookings.date), asc(bookings.startMinute))
    .limit(limit);
}

export async function countPendingFrom(db: Db, workspaceId: string, clock: Clock): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.workspaceId, workspaceId),
        eq(bookings.status, "pending"),
        stillAhead(clock),
      ),
    );
  return row?.n ?? 0;
}

export interface DayCount {
  date: string;
  active: number;
  pending: number;
}

/** Expected and pending counts per day in a date range (the month grid). */
export async function dayCounts(db: Db, workspaceId: string, from: string, to: string): Promise<DayCount[]> {
  return db
    .select({
      date: bookings.date,
      active: sql<number>`count(*) filter (where ${bookings.status} in ('pending', 'confirmed'))`.mapWith(Number),
      pending: sql<number>`count(*) filter (where ${bookings.status} = 'pending')`.mapWith(Number),
    })
    .from(bookings)
    .where(and(eq(bookings.workspaceId, workspaceId), gte(bookings.date, from), lte(bookings.date, to)))
    .groupBy(bookings.date);
}

/** Expected bookings dated in a range (plan usage). */
export async function countActiveBetween(db: Db, workspaceId: string, from: string, to: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.workspaceId, workspaceId),
        expected,
        gte(bookings.date, from),
        lte(bookings.date, to),
      ),
    );
  return row?.n ?? 0;
}

export async function findBooking(db: Db, workspaceId: string, id: string): Promise<BookingRow | undefined> {
  const [row] = await selectRows(db)
    .where(and(eq(bookings.id, id), eq(bookings.workspaceId, workspaceId)))
    .limit(1);
  return row;
}

/** A day's bookings as slot occupants (availability for the slip and the booking page). */
export async function occupantsOn(db: Db, workspaceId: string, date: string): Promise<Occupant[]> {
  return db
    .select({
      id: bookings.id,
      startMinute: bookings.startMinute,
      durationMinutes: bookings.durationMinutes,
      status: bookings.status,
    })
    .from(bookings)
    .where(and(eq(bookings.workspaceId, workspaceId), eq(bookings.date, date)));
}

async function serviceSnapshot(db: Db, workspaceId: string, serviceId: string) {
  const service = await findService(db, workspaceId, serviceId);
  if (!service) throw new UserError("서비스를 찾을 수 없어요. 서비스를 다시 골라 주세요.");
  return service;
}

/** The owner may write down a booking that already happened (a walk-in), so their checks skip "past". */
const OWNER_CLOCK = (date: string): Clock => ({ date, minute: -1 });

/** Owner-side slot rule: problems are reported, and the owner may knowingly book over them. */
function ownerSlotError(
  check: ReturnType<typeof checkSlot>,
  allowOverlap: boolean,
): string | null {
  if (check.ok || allowOverlap) return null;
  const names = check.conflicts.length > 0 ? ` 겹치는 예약 ${check.conflicts.length}건이 있어요.` : "";
  return `${SLOT_PROBLEM_MESSAGES[check.problem]}${names} 그래도 저장하려면 '겹쳐도 저장'을 선택해 주세요.`;
}

/** Books a slot from the owner console (the customer is found or registered by phone). */
export async function createOwnerBooking(
  db: Db,
  workspaceId: string,
  input: OwnerBookingInput,
): Promise<{ id: string; customerName: string }> {
  return db.transaction(async (tx) => {
    const shop = await lockShop(tx, workspaceId);
    const service = await serviceSnapshot(tx, workspaceId, input.serviceId);
    const check = checkSlot({
      date: input.date,
      startMinute: input.time,
      durationMinutes: service.durationMinutes,
      hours: hoursOf(shop),
      bookings: await occupantsOn(tx, workspaceId, input.date),
      clock: OWNER_CLOCK(input.date),
    });
    const problem = ownerSlotError(check, input.allowOverlap);
    if (problem) throw new UserError(problem);

    const customerId = await upsertCustomer(
      tx,
      workspaceId,
      { name: input.customerName, phone: input.customerPhone },
      { rename: true },
    );
    const [row] = await tx
      .insert(bookings)
      .values({
        workspaceId,
        customerId,
        serviceId: service.id,
        serviceName: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
        date: input.date,
        startMinute: input.time,
        status: input.status,
        source: "owner",
        memo: input.memo,
      })
      .returning({ id: bookings.id });
    return { id: row.id, customerName: input.customerName };
  });
}

/**
 * Books a slot from the public booking page. Strict: refuses past, closed, out-of-hours and
 * full slots. The shop row is locked first, so two customers racing for the last seat in a
 * slot are served one after the other and the second is refused.
 */
export async function createOnlineBooking(
  db: Db,
  workspaceId: string,
  input: OnlineBookingInput,
  clock: Clock,
): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    const shop = await lockShop(tx, workspaceId);
    const service = await serviceSnapshot(tx, workspaceId, input.serviceId);
    if (!service.active) throw new UserError("지금은 예약을 받지 않는 서비스예요. 다른 서비스를 골라 주세요.");
    await requireOnlineSlot(tx, shop, { ...input, durationMinutes: service.durationMinutes }, clock);
    const customerId = await upsertCustomer(tx, workspaceId, { name: input.name, phone: input.phone }, { rename: false });
    const [row] = await tx
      .insert(bookings)
      .values({
        workspaceId,
        customerId,
        serviceId: service.id,
        serviceName: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
        date: input.date,
        startMinute: input.time,
        status: "pending",
        source: "online",
        memo: input.memo,
      })
      .returning({ id: bookings.id });
    return { id: row.id };
  });
}

/** Throws unless a customer may take this slot. The caller holds the shop lock. */
async function requireOnlineSlot(
  tx: Db,
  shop: Shop,
  slot: { date: string; time: number; durationMinutes: number; excludeId?: string },
  clock: Clock,
): Promise<void> {
  const check = checkOnlineSlot({
    date: slot.date,
    startMinute: slot.time,
    durationMinutes: slot.durationMinutes,
    hours: hoursOf(shop),
    bookings: await occupantsOn(tx, shop.workspaceId, slot.date),
    clock,
    excludeId: slot.excludeId,
  });
  if (check.ok) return;
  throw new SlotUnavailableError(
    check.problem === "full"
      ? `방금 ${formatMinute(slot.time)} 예약이 마감되었어요. 다른 시간을 골라 주세요.`
      : SLOT_PROBLEM_MESSAGES[check.problem],
  );
}

/** The customer's booking under the shop lock, or an error saying why it can no longer be changed. */
async function changeableGuestBooking(tx: Db, workspaceId: string, id: string, clock: Clock) {
  const shop = await lockShop(tx, workspaceId);
  const booking = await findBooking(tx, workspaceId, id);
  if (!booking) throw new UserError("예약을 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.");
  const access = guestAccess(booking, shop.cancelPolicy, clock);
  if (!access.ok) throw new UserError(access.message);
  return { shop, booking };
}

/** The customer moves their own booking. It returns to 대기, because the owner has not seen the new time. */
export async function moveGuestBooking(
  db: Db,
  workspaceId: string,
  input: { id: string; date: string; time: number },
  clock: Clock,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { shop, booking } = await changeableGuestBooking(tx, workspaceId, input.id, clock);
    if (booking.date === input.date && booking.startMinute === input.time) {
      throw new SlotUnavailableError("지금 예약과 같은 시간이에요. 다른 시간을 골라 주세요.");
    }
    await requireOnlineSlot(tx, shop, { ...input, durationMinutes: booking.durationMinutes, excludeId: booking.id }, clock);
    await tx
      .update(bookings)
      .set({ date: input.date, startMinute: input.time, status: "pending", updatedAt: new Date() })
      .where(and(eq(bookings.id, booking.id), eq(bookings.workspaceId, workspaceId)));
  });
}

/** The customer cancels their own booking; it stays in the owner's book as 취소. */
export async function cancelGuestBooking(db: Db, workspaceId: string, id: string, clock: Clock): Promise<void> {
  await db.transaction(async (tx) => {
    const { booking } = await changeableGuestBooking(tx, workspaceId, id, clock);
    await tx
      .update(bookings)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(and(eq(bookings.id, booking.id), eq(bookings.workspaceId, workspaceId)));
  });
}

/** The slot is gone (taken, past or closed): the booking page sends the customer back to pick another. */
export class SlotUnavailableError extends UserError {
  constructor(message: string) {
    super(message);
    this.name = "SlotUnavailableError";
  }
}

/**
 * Moves a booking or changes its service or memo; status changes go through stamps.
 * Keeping the service keeps the booked price; picking another service takes its current snapshot.
 * A missed visit moved to a time still ahead is a new appointment: it is 확정 again and needs a free seat.
 */
export async function updateBooking(
  db: Db,
  workspaceId: string,
  input: BookingUpdateInput,
  clock: Clock,
): Promise<{ previous: BookingStatus; status: BookingStatus }> {
  return db.transaction(async (tx) => {
    const shop = await lockShop(tx, workspaceId);
    const existing = await findBooking(tx, workspaceId, input.id);
    if (!existing) throw new UserError("예약을 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.");
    const changedService =
      input.serviceId && input.serviceId !== existing.serviceId
        ? await serviceSnapshot(tx, workspaceId, input.serviceId)
        : null;
    const snapshot = changedService
      ? {
          serviceId: changedService.id,
          serviceName: changedService.name,
          price: changedService.price,
          durationMinutes: changedService.durationMinutes,
        }
      : {};
    const durationMinutes = changedService?.durationMinutes ?? existing.durationMinutes;
    const moved = input.date !== existing.date || input.time !== existing.startMinute || changedService !== null;
    const status = existing.status === "no_show" && !hasBegun(input.date, input.time, clock) ? "confirmed" : existing.status;
    if ((moved || status !== existing.status) && isExpected(status)) {
      const check = checkSlot({
        date: input.date,
        startMinute: input.time,
        durationMinutes,
        hours: hoursOf(shop),
        bookings: await occupantsOn(tx, workspaceId, input.date),
        clock: OWNER_CLOCK(input.date),
        excludeId: input.id,
      });
      const problem = ownerSlotError(check, input.allowOverlap);
      if (problem) throw new UserError(problem);
    }
    await tx
      .update(bookings)
      .set({ ...snapshot, date: input.date, startMinute: input.time, status, memo: input.memo, updatedAt: new Date() })
      .where(and(eq(bookings.id, input.id), eq(bookings.workspaceId, workspaceId)));
    return { previous: existing.status, status };
  });
}

/** Presses a status stamp. Returns the booking before the change, for the undo toast. */
export async function setBookingStatus(
  db: Db,
  workspaceId: string,
  id: string,
  status: BookingStatus,
  clock: Clock,
): Promise<{ previous: BookingStatus; customerName: string; startMinute: number; date: string }> {
  const existing = await findBooking(db, workspaceId, id);
  if (!existing) throw new UserError("예약을 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.");
  if (status === "no_show" && !hasBegun(existing.date, existing.startMinute, clock)) {
    throw new UserError("아직 예약 시간 전이에요. 시간이 지난 뒤에 ‘안 오심’을 눌러 주세요.");
  }
  if (existing.status !== status) {
    await db
      .update(bookings)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(bookings.id, id), eq(bookings.workspaceId, workspaceId)));
  }
  return {
    previous: existing.status,
    customerName: existing.customerName,
    startMinute: existing.startMinute,
    date: existing.date,
  };
}

/** Removes a booking entered by mistake (cancelling keeps it in the book instead). */
export async function deleteBooking(db: Db, workspaceId: string, id: string): Promise<void> {
  const deleted = await db
    .delete(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.workspaceId, workspaceId)))
    .returning({ id: bookings.id });
  if (deleted.length === 0) throw new UserError("예약을 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.");
}
