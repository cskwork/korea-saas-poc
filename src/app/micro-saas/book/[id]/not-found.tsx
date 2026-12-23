import { BookNotFound } from "@/pocs/micro-saas/components/book/BookNotice";

export default function GuestBookingNotFound() {
  return (
    <BookNotFound title="예약을 찾을 수 없어요">
      주소가 맞는지 확인해 주세요. 예약은 예약할 때 쓴 브라우저에서만 볼 수 있어요.
    </BookNotFound>
  );
}
