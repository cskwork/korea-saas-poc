import type { Metadata } from "next";
import { BookingsPage } from "@/pocs/micro-saas/components/bookings/BookingsPage";
import { parseBookingFilter } from "@/pocs/micro-saas/domain/booking-filter";
import { getBookingList } from "@/pocs/micro-saas/server/queries";
import { one, type SearchParams } from "../search-params";

export const metadata: Metadata = {
  title: "예약 목록",
  description: "기간, 상태, 이름과 연락처로 예약을 찾고 목록을 CSV 파일로 받아요.",
};

export default async function BookingListPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const filter = parseBookingFilter({
    when: one(raw.when),
    status: one(raw.status),
    q: one(raw.q),
    page: one(raw.page),
  });
  return <BookingsPage data={await getBookingList(filter)} filter={filter} />;
}
