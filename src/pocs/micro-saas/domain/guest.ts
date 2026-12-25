import type { BookingStatus } from "../db/schema";
import { changeDeadline, cutoffMinutes } from "./cancel-policy";
import { daysBetween, type Clock } from "./time";

/** What a customer may still do to their own booking from the public booking page. */

export interface GuestBooking {
  date: string;
  startMinute: number;
  status: BookingStatus;
}

export type GuestAccess = { ok: true } | { ok: false; message: string };

const MINUTES_PER_DAY = 1_440;

/**
 * How long before a visit starting at `startMinute` online changes close. A 취소 규정 without a
 * deadline leaves them open until the visit starts.
 */
export function changeCutoffMinutes(cancelPolicy: string, startMinute: number): number {
  const deadline = changeDeadline(cancelPolicy);
  return deadline ? cutoffMinutes(deadline, startMinute) : 0;
}

export function guestAccess(booking: GuestBooking, cancelPolicy: string, clock: Clock): GuestAccess {
  if (booking.status === "cancelled") return { ok: false, message: "취소된 예약이에요. 다시 방문하시려면 새로 예약해 주세요." };
  if (booking.status === "no_show") return { ok: false, message: "예약 시간이 지난 예약이에요. 다시 방문하시려면 새로 예약해 주세요." };
  const minutesLeft = daysBetween(clock.date, booking.date) * MINUTES_PER_DAY + booking.startMinute - clock.minute;
  if (minutesLeft <= 0) return { ok: false, message: "예약 시간이 지나서 바꾸거나 취소할 수 없어요." };
  if (minutesLeft < changeCutoffMinutes(cancelPolicy, booking.startMinute)) {
    return { ok: false, message: "온라인으로 변경·취소할 수 있는 시간이 지났어요. 매장으로 전화해 주세요." };
  }
  return { ok: true };
}
