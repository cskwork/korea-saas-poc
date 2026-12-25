import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeliverySheet } from "@/pocs/ai-content-agency/components/orders/DeliverySheet";
import { KIND_LABEL } from "@/pocs/ai-content-agency/domain/content";
import { orderCode } from "@/pocs/ai-content-agency/domain/pipeline";
import { getOrder } from "@/pocs/ai-content-agency/server/queries";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await getOrder((await params).id);
  if (!detail) return { title: "납품서를 찾을 수 없어요" };
  return {
    title: `납품서 ${orderCode(detail.order.number)}`,
    description: `${detail.order.clientName}에 납품한 ${KIND_LABEL[detail.order.kind]} 원고.`,
    robots: { index: false },
  };
}

export default async function DeliveryPage({ params }: { params: Params }) {
  const detail = await getOrder((await params).id);
  if (!detail) notFound();
  return <DeliverySheet detail={detail} />;
}
