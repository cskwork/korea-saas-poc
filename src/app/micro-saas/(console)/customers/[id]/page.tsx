import type { Metadata } from "next";
import { CustomersView } from "@/pocs/micro-saas/components/customers/CustomersView";
import { parseCustomerList } from "@/pocs/micro-saas/domain/customer-list";
import { getCustomerDetail, getCustomers } from "@/pocs/micro-saas/server/queries";
import { one, type SearchParams } from "../../search-params";

export const metadata: Metadata = {
  title: "고객 상세",
  description: "고객 한 명의 방문 기록, 누적 이용 금액, 다음 예약과 메모.",
  robots: { index: false },
};

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  const list = parseCustomerList({ q: one(raw.q), sort: one(raw.sort), due: one(raw.due) });
  const detail = await getCustomerDetail(id);
  return <CustomersView list={await getCustomers(list)} {...list} detail={detail} />;
}
