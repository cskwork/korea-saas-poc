import { csvResponse } from "@/core/csv";
import { dailySalesTable } from "@/pocs/smart-store/domain/tables";
import { getSalesAnalytics } from "@/pocs/smart-store/server/queries";
import { analyticsPeriod } from "@/pocs/smart-store/server/search-params";

/** Daily sales of the shown period as a spreadsheet. */
export async function GET(request: Request) {
  const period = analyticsPeriod(Object.fromEntries(new URL(request.url).searchParams));
  const { days } = await getSalesAnalytics(period);
  const last = days[days.length - 1].date;
  return csvResponse(dailySalesTable(days), {
    ascii: `sales-${period}d-${last}.csv`,
    korean: `일별매출_${period}일_${last}.csv`,
  });
}
