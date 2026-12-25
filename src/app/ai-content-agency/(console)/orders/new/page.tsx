import type { Metadata } from "next";
import { NewOrderSheet } from "@/pocs/ai-content-agency/components/orders/NewOrderSheet";
import { BackLink } from "@/pocs/ai-content-agency/components/ui/BackLink";
import { PageHeader } from "@/pocs/ai-content-agency/components/ui/PageHeader";
import { createOrderAction } from "@/pocs/ai-content-agency/server/actions";
import { getNewOrderContext } from "@/pocs/ai-content-agency/server/queries";

export const metadata: Metadata = {
  title: "의뢰서 쓰기",
  description: "블로그·상품 설명·광고 카피 의뢰를 받아 마감일과 함께 게시대에 걸어요.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function NewOrderPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await getNewOrderContext((await searchParams).from);
  return (
    <>
      <BackLink href="/ai-content-agency/orders">의뢰 게시대</BackLink>
      <PageHeader
        title="의뢰서 쓰기"
        lead="고객이 원하는 것을 적어 두면, 접수 단계에 걸리고 마감일까지 게시대에서 챙길 수 있어요."
      />
      <NewOrderSheet action={createOrderAction} {...context} />
    </>
  );
}
