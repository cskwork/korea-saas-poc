import { BookNotFound } from "@/pocs/micro-saas/components/book/BookNotice";

export default function ReceiptNotFound() {
  return (
    <BookNotFound title="접수 기록을 찾을 수 없어요">접수증은 예약하신 브라우저에서만 다시 볼 수 있어요. 다른 휴대폰이나 다른 앱에서 여셨다면 매장으로 전화해 주세요.</BookNotFound>
  );
}
