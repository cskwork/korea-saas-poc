import type { Metadata } from "next";
import { PurchasePage } from "@/pocs/smart-store/components/orders/PurchasePage";
import { getPurchaseDesk } from "@/pocs/smart-store/server/queries";

export const metadata: Metadata = {
  title: "발주서와 송장",
  description: "신규주문을 도매처별 발주서로 모아 한 번에 발주하고, 송장번호를 한꺼번에 등록합니다.",
};

export default async function Page() {
  return <PurchasePage {...await getPurchaseDesk()} now={new Date()} />;
}
