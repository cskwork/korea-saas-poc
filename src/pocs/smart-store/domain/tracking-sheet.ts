import { COURIERS, normalizeTrackingNumber, type Courier } from "./orders";

/**
 * Reads tracking numbers pasted from a spreadsheet or from the returned 발주서 CSV and matches
 * them to orders waiting for a parcel. A header row says which column is which. Without one,
 * columns are recognised by what they hold, in any order: phone numbers are never tracking
 * numbers, and a row with two candidates is refused rather than guessed. The preview in the
 * browser and the server action use the same rules.
 */

export const TRACKING_SHEET_MAX_LENGTH = 100_000;

export interface TrackingTarget {
  id: string;
  orderNo: string;
}

export type TrackingRow =
  | { line: number; ok: true; id: string; orderNo: string; courier: Courier; trackingNumber: string }
  | { line: number; ok: false; orderNo: string | null; problem: string };

const COURIER_ALIASES: Record<Courier, readonly string[]> = {
  CJ대한통운: ["cj", "cj택배", "대한통운", "cj대한통운택배"],
  한진택배: ["한진"],
  롯데택배: ["롯데", "롯데글로벌로지스"],
  우체국택배: ["우체국", "우편", "우체국소포"],
  로젠택배: ["로젠"],
};

const courierByName = new Map(
  COURIERS.flatMap((courier) => [courier, ...COURIER_ALIASES[courier]].map((name) => [courierKey(name), courier] as const)),
);

function courierKey(name: string): string {
  return name.toLowerCase().replace(/\s/g, "");
}

export function parseTrackingSheet(text: string, waiting: readonly TrackingTarget[]): TrackingRow[] {
  const byOrderNo = new Map(waiting.map((order) => [order.orderNo, order]));
  const seen = new Set<string>();
  let header: Header | null = null;
  return text
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\r|\n/)
    .flatMap((raw, index): TrackingRow[] => {
      let cells = splitCells(raw);
      if (cells.every((cell) => cell === "")) return [];
      const newHeader = readHeader(cells);
      if (newHeader) {
        header = newHeader;
        return [];
      }
      // Typed by hand: "20261224-72673418 CJ 612345678901". Its words name their columns themselves.
      const typed = !cells.some(isOrderNo);
      if (typed) {
        cells = splitWords(raw);
        if (readHeader(cells)) return [];
      }
      const line = index + 1;
      const fail = (problem: string, orderNo: string | null = null): TrackingRow[] => [{ line, ok: false, orderNo, problem }];

      const { orderNo, couriers, tracking } = readRow(cells, typed ? null : header);
      if (!orderNo) return fail(missingOrderNo(cells));
      const order = byOrderNo.get(orderNo);
      if (!order) return fail("송장을 기다리는 주문이 아니에요.", orderNo);
      if (seen.has(orderNo)) return fail("같은 주문이 위에 한 번 더 있어요.", orderNo);

      if (couriers.length === 0) return fail("택배사 이름을 알아보지 못했어요.", orderNo);
      if (couriers.length > 1) return fail("택배사가 두 개 이상이에요. 하나만 남겨 주세요.", orderNo);
      if ("problem" in tracking) return fail(tracking.problem, orderNo);
      seen.add(orderNo);
      return [{ line, ok: true, id: order.id, orderNo, courier: couriers[0], trackingNumber: tracking.number }];
    });
}

/** Column positions named by a header row; -1 when a column is not named. */
interface Header {
  order: number;
  courier: number;
  tracking: number;
}

const HEADER_NAMES = {
  order: /^주문번호$/,
  courier: /^(택배사|택배회사|배송사|배송업체|운송사)명?$/,
  tracking: /^(운송장|송장)(번호)?$/,
};

function readHeader(cells: readonly string[]): Header | null {
  if (cells.some(isOrderNo)) return null;
  // "송장번호(필수)" and "* 송장 번호" name the same column.
  const names = cells.map((cell) => cell.replace(/\([^)]*\)|[\s*]/g, ""));
  const find = (pattern: RegExp) => names.findIndex((name) => pattern.test(name));
  const header = { order: find(HEADER_NAMES.order), courier: find(HEADER_NAMES.courier), tracking: find(HEADER_NAMES.tracking) };
  return header.order >= 0 || header.tracking >= 0 ? header : null;
}

type Tracking = { number: string } | { problem: string };

function readRow(cells: readonly string[], header: Header | null) {
  const headerFits = header !== null && (header.order < 0 || isOrderNo(cells[header.order] ?? ""));
  const at = (column: number) => (headerFits && column >= 0 ? [cells[column] ?? ""] : null);
  const named = header && at(header.tracking);
  return {
    orderNo: ((header && at(header.order)) ?? cells).filter(isOrderNo).map(digitsOnly).at(0) ?? null,
    couriers: distinct(((header && at(header.courier)) ?? cells).flatMap((cell) => courierByName.get(courierKey(cell)) ?? [])),
    tracking: named ? trackingFromCell(named[0]) : trackingFromRow(cells),
  };
}

const SHORTENED_NUMBER = /^\d(\.\d+)?e\+\d+$/i;
const SHORTENED_PROBLEM = "엑셀이 송장번호를 줄여 썼어요. 셀 서식을 텍스트로 바꿔 다시 붙여 넣어 주세요.";

/** The cell under the 송장번호 heading. */
function trackingFromCell(cell: string): Tracking {
  if (cell === "") return { problem: "송장번호 칸이 비어 있어요." };
  if (SHORTENED_NUMBER.test(cell)) return { problem: SHORTENED_PROBLEM };
  const number = normalizeTrackingNumber(cell);
  if (isPhoneNumber(digitsOnly(cell))) return { problem: "송장번호 칸에 전화번호가 있어요." };
  return number ? { number } : { problem: "송장번호는 숫자 10~14자리예요." };
}

/** The only cell in the row that can be a tracking number. */
function trackingFromRow(cells: readonly string[]): Tracking {
  const candidates = distinct(
    cells.flatMap((cell) => (WRITTEN_AS_OTHER_NUMBER.test(cell) ? [] : (normalizeTrackingNumber(cell) ?? []))),
  ).filter(
    (digits) => !isPhoneNumber(digits) && !LOOKS_LIKE_OTHER_NUMBER.test(digits),
  );
  if (candidates.length === 1) return { number: candidates[0] };
  if (candidates.length > 1) return { problem: "송장번호로 보이는 칸이 두 개 이상이에요. 제목 줄까지 함께 붙여 넣어 주세요." };
  if (cells.some((cell) => SHORTENED_NUMBER.test(cell))) return { problem: SHORTENED_PROBLEM };
  return { problem: "송장번호를 찾지 못했어요. 송장번호는 숫자 10~14자리예요." };
}

/** Korean phone numbers start with 0 (or 82 for +82); 050x safety numbers have 12 digits. */
const isPhoneNumber = (digits: string) => /^(0\d{8,10}|050\d{9}|820?10\d{8})$/.test(digits);
/** A 010, 070 or 050x number whose leading 0 a spreadsheet dropped, a Korean product barcode, or a date and time. */
const LOOKS_LIKE_OTHER_NUMBER =
  /^([17]0\d{8}|50[2-8]\d{8}|880\d{10}|20\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])([01]\d|2[0-3])[0-5]\d[0-5]\d)$/;
/** A business number (123-45-67890) or a phone number with its country code (82-2-900-1234). */
const WRITTEN_AS_OTHER_NUMBER = /^(\d{3}-\d{2}-\d{5}|\+?82[-\s].*)$/;

const digitsOnly = (cell: string) => cell.replace(/[\s-]/g, "");
const isOrderNo = (cell: string) => /^\d{16}$/.test(digitsOnly(cell));
const distinct = <T>(values: readonly T[]) => [...new Set(values)];

/** Says what is there instead of an order number, so the seller sees what to change. */
function missingOrderNo(cells: readonly string[]): string {
  // Order numbers start with the day of the order; 13 digits without one may be a tracking number.
  const near = cells.map(digitsOnly).find((cell) => /^20(?:\d{12,16}|\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{5})$/.test(cell));
  if (near) return `주문번호는 숫자 16자리인데 여기에는 ${near.length}자리가 있어요.`;
  return "주문번호 16자리가 이 줄에 없어요. 주문번호, 택배사, 송장번호를 한 줄에 적어 주세요.";
}

/**
 * Words of a line without columns. Digits written in groups ("6123 4567 8901") are one number, and
 * a courier written with a space ("CJ 대한통운") is one name.
 */
function splitWords(line: string): string[] {
  const words = line.split(/[\s,;/|]+/).filter(Boolean);
  const cells: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const pair = `${words[i]}${words[i + 1] ?? ""}`;
    if (i + 1 < words.length && (courierByName.has(courierKey(pair)) || isOrderNoInTwo(words[i], words[i + 1]))) {
      cells.push(pair);
      i += 1;
      continue;
    }
    let group = words[i];
    while (/^\d{3,5}$/.test(words[i]) && /^\d{3,5}$/.test(words[i + 1] ?? "")) group += words[(i += 1)];
    cells.push(group);
  }
  return cells;
}

const isOrderNoInTwo = (first: string, second: string) => /^20\d{6}$/.test(first) && /^\d{8}$/.test(second);

/** Splits a tab- or comma-separated line, honouring double quotes. Blank cells keep their place. */
function splitCells(line: string): string[] {
  const separator = line.includes("\t") ? "\t" : ",";
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === separator && !quoted) {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  return [...cells, cell].map((value) => value.trim());
}
