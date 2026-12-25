import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftSheet } from "@/pocs/ai-content-agency/components/drafts/DraftSheet";
import { KIND_LABEL } from "@/pocs/ai-content-agency/domain/content";
import { getDraft } from "@/pocs/ai-content-agency/server/queries";

/** "다시 쓰기" runs here. */
export const maxDuration = 60;

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await getDraft((await params).id);
  if (!detail) return { title: "원고를 찾을 수 없어요" };
  return {
    title: detail.draft.title.length > 40 ? `${detail.draft.title.slice(0, 39)}…` : detail.draft.title,
    description: `${KIND_LABEL[detail.draft.kind]} 원고 v${detail.draft.currentVersion}: 본문, 글자수, 버전 기록.`,
  };
}

export default async function DraftPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [detail, query] = await Promise.all([getDraft((await params).id), searchParams]);
  if (!detail) notFound();
  return <DraftSheet detail={detail} query={query} />;
}
