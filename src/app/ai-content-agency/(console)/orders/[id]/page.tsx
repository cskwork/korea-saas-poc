import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderSheet } from "@/pocs/ai-content-agency/components/orders/OrderSheet";
import { KIND_LABEL } from "@/pocs/ai-content-agency/domain/content";
import { orderCode } from "@/pocs/ai-content-agency/domain/pipeline";
import { getAiMode, getOrder } from "@/pocs/ai-content-agency/server/queries";

/** "시안 쓰기" runs here. */
export const maxDuration = 60;

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await getOrder((await params).id);
  if (!detail) return { title: "의뢰를 찾을 수 없어요" };
  const { order } = detail;
  return {
    title: `${orderCode(order.number)} ${order.topic}`,
    description: `${order.clientName}의 ${KIND_LABEL[order.kind]} 의뢰: 진행 단계, 시안, 납품 기록.`,
  };
}

export default async function OrderPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const detail = await getOrder(id);
  if (!detail) notFound();
  return <OrderSheet detail={detail} aiMode={getAiMode()} justReceived={query.new === "1"} />;
}
