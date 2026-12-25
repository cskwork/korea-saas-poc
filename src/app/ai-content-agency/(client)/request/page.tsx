import type { Metadata } from "next";
import { RequestPage } from "@/pocs/ai-content-agency/components/orders/RequestPage";
import { createOrderAction } from "@/pocs/ai-content-agency/server/actions";
import { getNewOrderContext } from "@/pocs/ai-content-agency/server/queries";

export const metadata: Metadata = {
  title: "글 맡기기",
  description: "가게 블로그 글, 상품 설명, 광고 문구를 맡겨요. 질문에 답하면 정한 날까지 써 드려요.",
};

export default async function ClientRequestPage() {
  const { plan, used, today, requests } = await getNewOrderContext();
  return <RequestPage action={createOrderAction} plan={plan} used={used} today={today} requests={requests} />;
}
