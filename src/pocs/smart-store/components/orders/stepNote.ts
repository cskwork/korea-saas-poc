import { formatMonthDay, formatRelative } from "@/core/format";
import type { OrderEntry } from "../../server/data/orders";

/** Where the order stands and what the seller does next, in one line. */
export function stepNote(order: OrderEntry, now: Date): string {
  const on = (date: Date | null, what: string) => (date ? `${formatMonthDay(date)} ${what}` : what);
  switch (order.status) {
    case "new":
      return `${formatRelative(order.orderedAt, now)} 주문 · 도매처에 발주하고 확인을 눌러 주세요`;
    case "confirmed":
      return `${order.confirmedAt ? `${formatRelative(order.confirmedAt, now)} ` : ""}발주 확인 · 도매처 송장을 입력해 주세요`;
    case "shipping":
      return `${on(order.shippedAt, "발송")} · 구매자가 받으면 배송 완료를 눌러 주세요`;
    case "delivered":
      return on(order.deliveredAt, "배송 완료");
    case "cancelled":
      return on(order.cancelledAt, "취소됨");
  }
}
