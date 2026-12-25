import { csvResponse } from "@/core/csv";
import { seoulDateKey } from "@/core/format";
import { orderTable } from "@/pocs/smart-store/domain/tables";
import { getOrderExport } from "@/pocs/smart-store/server/queries";
import { orderFilters } from "@/pocs/smart-store/server/search-params";

/** The order list as a spreadsheet, with the list's own filters. */
export async function GET(request: Request) {
  const filters = orderFilters(Object.fromEntries(new URL(request.url).searchParams));
  const today = seoulDateKey(new Date());
  return csvResponse(orderTable(await getOrderExport(filters)), {
    ascii: `orders-${today}.csv`,
    korean: `주문목록_${today}.csv`,
  });
}
