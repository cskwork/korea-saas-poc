import type { Metadata } from "next";
import { ReportPage } from "@/pocs/ai-content-agency/components/report/ReportPage";
import { getMonthlyReport } from "@/pocs/ai-content-agency/server/queries";

export const metadata: Metadata = {
  title: "월간 납품 리포트",
  description: "한 달 동안 납품한 원고, 분량, 마감 준수를 고객별로 정리해 인쇄해요.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  return <ReportPage {...await getMonthlyReport(await searchParams)} />;
}
