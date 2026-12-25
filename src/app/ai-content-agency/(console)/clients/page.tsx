import type { Metadata } from "next";
import { ClientsPage } from "@/pocs/ai-content-agency/components/clients/ClientsPage";
import { getClients } from "@/pocs/ai-content-agency/server/queries";

export const metadata: Metadata = {
  title: "고객",
  description: "고객별로 의뢰와 납품 기록, 자주 쓰는 키워드를 모아 보고 다음 의뢰서를 바로 채워요.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [data, { name }] = await Promise.all([getClients(), searchParams]);
  return <ClientsPage {...data} selected={typeof name === "string" ? name : null} />;
}
