import type { Metadata } from "next";
import { ReportPage } from "@/pocs/micro-saas/components/report/ReportPage";
import { getMonthReport } from "@/pocs/micro-saas/server/queries";
import { one, type SearchParams } from "../search-params";

export const metadata: Metadata = {
  title: "월 결산",
  description: "이 달의 방문과 매출, 붐비는 시간, 잘 나가는 서비스를 예약장 기록으로 계산해요.",
};

export default async function StatsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <ReportPage data={await getMonthReport({ month: one((await searchParams).month) })} />;
}
