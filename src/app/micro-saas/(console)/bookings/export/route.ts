import { csvResponse } from "@/core/csv";
import { bookingTable } from "@/pocs/micro-saas/domain/booking-table";
import { parseBookingFilter } from "@/pocs/micro-saas/domain/booking-filter";
import { getBookingExport } from "@/pocs/micro-saas/server/queries";

/** The booking list as a spreadsheet, with the list's own filters. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const value = (key: string) => params.get(key) ?? undefined;
  const filter = parseBookingFilter({ when: value("when"), status: value("status"), q: value("q") });
  const { rows, today } = await getBookingExport(filter);
  return csvResponse(bookingTable(rows), { ascii: `bookings-${today}.csv`, korean: `예약목록_${today}.csv` });
}
