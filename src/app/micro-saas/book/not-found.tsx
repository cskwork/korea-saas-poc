import { BookNotFound } from "@/pocs/micro-saas/components/book/BookNotice";

export default function ReceiptNotFound() {
  return (
    <BookNotFound title="접수 기록을 찾을 수 없어요">예약한 브라우저에서만 접수증을 다시 볼 수 있어요.</BookNotFound>
  );
}
