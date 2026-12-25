import type { BookingSource, BookingStatus } from "../db/schema";
import { SOURCE_LABEL, STATUS_LABEL } from "./status";
import { WEEKDAY_LABELS, formatMinute, weekdayOf } from "./time";

export interface BookingTableRow {
  date: string;
  startMinute: number;
  durationMinutes: number;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  price: number;
  status: BookingStatus;
  source: BookingSource;
  memo: string;
}

const HEADER = ["날짜", "요일", "시작", "끝", "손님", "연락처", "서비스", "금액", "상태", "접수", "메모"];

/** Bookings as spreadsheet rows, header first. */
export function bookingTable(rows: readonly BookingTableRow[]): (string | number)[][] {
  return [
    HEADER,
    ...rows.map((row) => [
      row.date,
      WEEKDAY_LABELS[weekdayOf(row.date)],
      formatMinute(row.startMinute),
      formatMinute(row.startMinute + row.durationMinutes),
      row.customerName,
      row.customerPhone,
      row.serviceName,
      row.price,
      STATUS_LABEL[row.status],
      SOURCE_LABEL[row.source],
      row.memo,
    ]),
  ];
}
