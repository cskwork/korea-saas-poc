import type { Metadata } from "next";
import { GuestBookingPage } from "@/pocs/micro-saas/components/book/GuestBookingPage";
import { getGuestBooking } from "@/pocs/micro-saas/server/queries";

export const metadata: Metadata = {
  title: "내 예약",
  description: "예약 상태를 확인하고 시간을 바꾸거나 취소합니다.",
  robots: { index: false },
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function GuestBookingRoute({ params, searchParams }: Props) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const data = await getGuestBooking(id, {
    change: one(search.change),
    date: one(search.date),
    time: one(search.time),
    moved: one(search.moved),
  });
  return <GuestBookingPage data={data} />;
}
