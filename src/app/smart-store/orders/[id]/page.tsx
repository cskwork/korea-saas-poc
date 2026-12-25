import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OrderDetail } from "@/pocs/smart-store/components/orders/OrderDetail";
import { getOrderDetail } from "@/pocs/smart-store/server/queries";

export const metadata: Metadata = {
  title: "주문 상세",
  description: "주문 한 건의 처리 단계, 송장, 남는 돈과 같은 상품의 다른 주문을 봐요.",
  robots: { index: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getOrderDetail(id);
  if (!detail) notFound();
  return <OrderDetail {...detail} now={new Date()} />;
}
