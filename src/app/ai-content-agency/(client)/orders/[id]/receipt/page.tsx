import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReceiptSheet } from "@/pocs/ai-content-agency/components/orders/ReceiptSheet";
import { getOrder } from "@/pocs/ai-content-agency/server/queries";

export const metadata: Metadata = {
  title: "접수 안내",
  description: "맡긴 글이 언제 어떻게 도착하는지 알려 드려요.",
  robots: { index: false },
};

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const detail = await getOrder((await params).id);
  if (!detail) notFound();
  return <ReceiptSheet detail={detail} />;
}
