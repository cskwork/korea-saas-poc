import type { Metadata } from "next";
import { CustomersView } from "@/pocs/micro-saas/components/customers/CustomersView";
import { parseCustomerList } from "@/pocs/micro-saas/domain/customer-list";
import { getCustomers } from "@/pocs/micro-saas/server/queries";
import { one, type SearchParams } from "../search-params";

export const metadata: Metadata = {
  title: "고객 관리",
  description: "이름이나 연락처로 고객을 찾고, 방문 횟수와 기록, 메모를 한곳에서 봐요.",
};

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const list = parseCustomerList({ q: one(raw.q), sort: one(raw.sort), due: one(raw.due) });
  return <CustomersView list={await getCustomers(list)} {...list} />;
}
