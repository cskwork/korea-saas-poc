import { formatMinute } from "./time";

/**
 * Reads the online change deadline out of the shop's own 취소 규정 sentence, so the booking page
 * keeps the rule it prints. The settings form shows the result, because no reader of free text
 * catches every wording.
 */

export type ChangeDeadline =
  /** "24시간 전까지": this long before the visit starts. */
  | { kind: "before"; minutes: number }
  /** "전날까지", "2일 전 18시까지": a clock time on a day before the visit. */
  | { kind: "clock"; daysBefore: number; minute: number };

const HOUR = 60;
const DAY = 24 * HOUR;
const END_OF_DAY = DAY - 1;

const UNIT_MINUTES: Record<string, number> = { 분: 1, 시간: HOUR, 일: DAY, 주: 7 * DAY, 주일: 7 * DAY };
const NUMBER_WORDS: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4 };
const DAY_WORDS: Record<string, number> = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 일주일: 7 };

// "12월 25일" is a date, not 25 days; the 30분 in "6시 30분 전" is part of a clock time.
const PART = String.raw`(?:(?<![\d.]|월\s*|\d\s*시\s*)\d{1,3}(?:\.\d)?\s*(?:주일?|일|시간|분)|(?<![가-힣])[한두세네]\s*(?:시간|주)|${Object.keys(DAY_WORDS).join("|")})`;

/** "1시간 30분 전", "1일(24시간) 이전", "3시간 이내"; not "2일 전화". */
const DURATION = new RegExp(
  String.raw`(${PART}(?:\s*${PART})*)(\s*반)?(?:\s*\([^)]*\))?\s*(?:이상\s*)?(?:(이?전)(?!날|일|화|체|액|부(?!터))|(이내|미만|안에))`,
  "g",
);
const DAY_NAME = /전날|전일|당일/g;

/** Turns the hour people say after each word into a 24-hour one; 24 is the end of that day. */
const HOUR_OF: Record<string, (hour: number) => number> = {
  새벽: (hour) => hour % 12,
  아침: (hour) => hour % 12,
  오전: (hour) => hour % 12,
  낮: (hour) => (hour < 7 ? hour + 12 : hour),
  점심: (hour) => (hour < 7 ? hour + 12 : hour),
  오후: (hour) => (hour < 12 ? hour + 12 : hour),
  저녁: (hour) => (hour <= 12 ? hour + 12 : hour),
  // 밤 1시 is after midnight, so the day before has ended.
  밤: (hour) => (hour < 6 ? 24 : hour <= 12 ? hour + 12 : hour),
};
const HALF_DAY = Object.keys(HOUR_OF).join("|");
const HOUR_WORDS = ["한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두"];
const CLOCK_TIME = new RegExp(
  String.raw`(정오|자정)|(?:(${HALF_DAY})\s*)?((?<!\d)\d{1,2}|(?<![가-힣])(?:열[한두]?|[한두세네]|다섯|여섯|일곱|여덟|아홉))(?::(\d{2})|\s*시(?![간점작])(?:\s*(\d{1,2})\s*분|\s*(반))?)`,
  "g",
);
/** What a deadline written after a day runs up to: "전날 [낮 12시까지]". */
const DEADLINE_PHRASE = /^.*?(?:까지|이후|부터|이전|(?=전날|전일|당일)|$)/;
/** Signs of a time of day that CLOCK_TIME did not read: "저녁까지", "영업시간까지", "6~8시", "9:00 PM". */
const UNREAD_TIME = new RegExp(
  String.raw`${HALF_DAY}|영업|업무|퇴근|마감(?=\s*(?:시간|까지|이?전))|(?<![\d한두세네]\s*)시간(?=\s*(?:까지|이?전|이후|부터))|\d\s*(?:~|까지)|[ap]\.?m`,
  "i",
);

const ABOUT_CHANGES = /변경|취소/;
const REFUSED = /불가|안\s*[돼되됩]|못|수\s*없|어렵|어려|않|금지/;
/** "10분 전에 도착해 주세요" is about arriving. */
const ABOUT_ARRIVING = /^(?:까지|에|에는)?\s*(?:미리\s*)?(?:도착|오시|오세|와\s*주|입장|방문해)/;

/** "당일 취소 시 다음 예약이 어려워요" warns about a late cancellation; it does not forbid one. */
const CONSEQUENCE = /(?:변경|취소|노쇼)\s*시(?![가-힣])/;
/** "마감 1시간 전" counts from closing time, not from the visit. */
const COUNTS_FROM_CLOSING = /(?:종료|마감|퇴근|폐점)\s*(?:시간)?\s*$/;

/** The strictest deadline in the clauses about changing or cancelling, else in the whole text. */
export function changeDeadline(cancelPolicy: string): ChangeDeadline | null {
  const clauses = cancelPolicy.split(/[!?,;\n]|\.(?!\d)/);
  const found = clauses.filter((clause) => ABOUT_CHANGES.test(clause)).flatMap(deadlinesIn);
  const deadlines = found.length > 0 ? found : clauses.flatMap(deadlinesIn);
  const noon = DAY / 2;
  return deadlines.reduce<ChangeDeadline | null>(
    (strictest, next) => (strictest && cutoffMinutes(strictest, noon) >= cutoffMinutes(next, noon) ? strictest : next),
    null,
  );
}

/** How many minutes before a visit starting at `startMinute` the deadline falls. */
export function cutoffMinutes(deadline: ChangeDeadline, startMinute: number): number {
  if (deadline.kind === "before") return deadline.minutes;
  return Math.max(0, deadline.daysBefore * DAY + startMinute - deadline.minute);
}

/** "방문 24시간 전", "방문 전날 18:00"; reads on with 까지. */
export function deadlineLabel(deadline: ChangeDeadline): string {
  if (deadline.kind === "clock") {
    const { daysBefore, minute } = deadline;
    const day = daysBefore === 0 ? "당일" : daysBefore === 1 ? "전날" : `${daysBefore}일 전`;
    return `방문 ${day} ${minute === END_OF_DAY && daysBefore > 0 ? "밤 12시" : formatMinute(minute)}`;
  }
  const { minutes } = deadline;
  if (minutes > DAY && minutes % DAY === 0) return `방문 ${minutes / DAY}일(${minutes / HOUR}시간) 전`;
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  return `방문 ${[hours > 0 && `${hours}시간`, rest > 0 && `${rest}분`].filter(Boolean).join(" ")} 전`;
}

function deadlinesIn(clause: string): ChangeDeadline[] {
  const refused = REFUSED.test(clause);
  const deadlines: ChangeDeadline[] = [];

  for (const match of clause.matchAll(DURATION)) {
    const [text, duration, half, , within] = match;
    const rest = clause.slice(match.index + text.length);
    // "1시간 이내 취소 불가" sets a deadline; "예약 후 1시간 이내 취소 가능" does not.
    if (within && !refused) continue;
    if (ABOUT_ARRIVING.test(rest) || COUNTS_FROM_CLOSING.test(clause.slice(0, match.index))) continue;
    const minutes = durationMinutes(duration) + (half ? HOUR / 2 : 0);
    const time = within || /시간|분/.test(duration) ? "none" : timeOfDay(rest);
    if (typeof time === "number") deadlines.push(clockDeadline(minutes / DAY, time));
    else if (time === "none" && minutes > 0) deadlines.push({ kind: "before", minutes });
  }
  for (const match of clause.matchAll(DAY_NAME)) {
    const rest = clause.slice(match.index + match[0].length);
    const daysBefore = match[0] === "당일" ? 0 : 1;
    const time = timeOfDay(rest);
    if (typeof time === "number") deadlines.push(clockDeadline(daysBefore, time));
    // "전날 문자를 보내며 취소는 2시간 전까지": the duration is the deadline.
    else if (deadlinePhrase(rest).search(DURATION) >= 0) continue;
    else if (daysBefore === 1 && time === "none") deadlines.push(clockDeadline(1, END_OF_DAY));
    else if (daysBefore === 0 && refused && ABOUT_CHANGES.test(clause) && !CONSEQUENCE.test(rest)) {
      deadlines.push(clockDeadline(1, END_OF_DAY));
    }
  }
  return deadlines;
}

/** Midnight ends the day it is written with, except on the visit day, where only the first one can be meant. */
function clockDeadline(daysBefore: number, minute: number): ChangeDeadline {
  if (daysBefore === 0 && minute >= DAY) return { kind: "clock", daysBefore: 1, minute: END_OF_DAY };
  return { kind: "clock", daysBefore, minute: Math.min(minute, END_OF_DAY) };
}

const deadlinePhrase = (rest: string) => DEADLINE_PHRASE.exec(rest)?.[0] ?? "";

/** The clock time written after a day. "unread" when there is one this file cannot read, or two that disagree. */
function timeOfDay(rest: string): number | "none" | "unread" {
  const phrase = deadlinePhrase(rest);
  const times = new Set([...phrase.matchAll(CLOCK_TIME)].map(clockMinute));
  if (times.size > 1 || UNREAD_TIME.test(phrase.replace(CLOCK_TIME, " "))) return "unread";
  return [...times].at(0) ?? "none";
}

function durationMinutes(text: string): number {
  let total = 0;
  for (const [part, amount, unit] of text.matchAll(/([\d.]+|[한두세네])\s*(주일?|일|시간|분)|하루|이틀|사흘|나흘|닷새|일주일/g)) {
    total += unit ? (NUMBER_WORDS[amount] ?? Number(amount)) * UNIT_MINUTES[unit] : DAY_WORDS[part] * DAY;
  }
  return total;
}

/** Minutes from the start of the day; 1440 for midnight at its end. */
function clockMinute([, named, half, hourText, colonMinute, minute, halfPast]: RegExpMatchArray): number {
  if (named) return named === "정오" ? DAY / 2 : DAY;
  const spoken = HOUR_WORDS.indexOf(hourText) + 1;
  const hour = spoken || Number(hourText);
  // A shop's "6시까지" is 18:00; "06시" and "6:00" are written on the 24-hour clock.
  const afternoon = !half && !colonMinute && !hourText.startsWith("0") && hour >= 1 && hour <= 6;
  const hour24 = half ? HOUR_OF[half](hour) : afternoon ? hour + 12 : hour;
  return Math.min(hour24 * HOUR + (halfPast ? HOUR / 2 : Number(colonMinute ?? minute ?? 0)), DAY);
}
