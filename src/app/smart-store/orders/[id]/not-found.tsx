import { NotFoundSlip } from "@/pocs/smart-store/components/ui/NotFoundSlip";

export default function NotFound() {
  return <NotFoundSlip title="주문을 찾을 수 없어요." href="/smart-store/orders" linkLabel="주문 목록으로" />;
}
