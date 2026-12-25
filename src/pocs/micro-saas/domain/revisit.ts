import { daysBetween } from "./time";

/** How often a regular comes, and whether they are overdue. */

export interface VisitSpan {
  visits: number;
  firstVisit: string | null;
  lastVisit: string | null;
  nextVisit: string | null;
}

export interface Revisit {
  /** Usual days between visits. */
  everyDays: number;
  sinceDays: number;
  /** Past one and a half usual intervals with nothing booked. */
  due: boolean;
}

/** Two visits say little about a rhythm; three give two intervals to average. */
const MIN_VISITS = 3;
const LATE_FACTOR = 1.5;

export function revisitOf(span: VisitSpan, today: string): Revisit | null {
  if (span.visits < MIN_VISITS || !span.firstVisit || !span.lastVisit) return null;
  const everyDays = Math.round(daysBetween(span.firstVisit, span.lastVisit) / (span.visits - 1));
  if (everyDays < 1) return null;
  const sinceDays = daysBetween(span.lastVisit, today);
  return { everyDays, sinceDays, due: !span.nextVisit && sinceDays > everyDays * LATE_FACTOR };
}

/** 21 → "3주", 10 → "10일" */
export function formatInterval(days: number): string {
  return days >= 14 && days % 7 <= 1 ? `${Math.floor(days / 7)}주` : `${days}일`;
}
