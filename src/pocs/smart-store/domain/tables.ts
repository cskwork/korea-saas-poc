import { formatDate, formatTime } from "@/core/format";
import type { DayPoint } from "./analytics";
import { categoryLabel, type Category } from "./categories";
import { ORDER_STATUS_LABEL, formatTrackingNumber, type OrderAmounts, type OrderStatus } from "./orders";
import { formatOrderNo } from "./purchase";

/** Spreadsheet rows (header first) for the CSV downloads. */
type Table = (string | number)[][];

export interface OrderTableRow {
  orderNo: string;
  orderedAt: Date;
  status: OrderStatus;
  productName: string;
  category: Category;
  quantity: number;
  customerName: string;
  region: string;
  courier: string | null;
  trackingNumber: string | null;
  isTest: boolean;
  amounts: OrderAmounts;
}

export function orderTable(rows: readonly OrderTableRow[]): Table {
  return [
    ["주문번호", "주문일", "주문시각", "상태", "상품명", "카테고리", "수량", "구매자", "지역", "매출", "매입가", "수수료", "배송비", "남는 돈", "택배사", "송장번호", "테스트"],
    ...rows.map((row) => {
      // A cancelled order earns and costs nothing; the page leaves it out of sales too.
      const amounts =
        row.status === "cancelled" ? { revenue: 0, cost: 0, fee: 0, shipping: 0, profit: 0 } : row.amounts;
      return [
        formatOrderNo(row.orderNo),
        formatDate(row.orderedAt, { year: "numeric", month: "2-digit", day: "2-digit" }),
        formatTime(row.orderedAt),
        ORDER_STATUS_LABEL[row.status],
        row.productName,
        categoryLabel(row.category),
        row.quantity,
        row.customerName,
        row.region,
        amounts.revenue,
        amounts.cost,
        amounts.fee,
        amounts.shipping,
        amounts.profit,
        row.courier ?? "",
        row.trackingNumber ? formatTrackingNumber(row.trackingNumber) : "",
        row.isTest ? "테스트" : "",
      ];
    }),
  ];
}

export function dailySalesTable(days: readonly DayPoint[]): Table {
  return [["날짜", "주문", "매출", "남는 돈"], ...days.map((day) => [day.date, day.orders, day.revenue, day.profit])];
}
