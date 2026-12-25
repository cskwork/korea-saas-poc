import type { Metadata } from "next";
import { Notifications } from "@/pocs/micro-saas/components/notifications/Notifications";
import { getNotificationPreview } from "@/pocs/micro-saas/server/queries";
import { one, type SearchParams } from "../search-params";

export const metadata: Metadata = {
  title: "안내 문구",
  description: "리마인더와 취소 안내를 손님별로 완성된 문구로 복사하고, 알림톡 모습으로 미리 봐요.",
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <Notifications data={await getNotificationPreview({ type: one(params.type), booking: one(params.booking) })} />
  );
}
