import type { Metadata } from "next";
import { StorageNotice } from "@/core/modules/StorageNotice";
import { ModuleRoot } from "@/pocs/ai-content-agency/components/shell/ModuleRoot";
import { meta } from "@/pocs/ai-content-agency/meta";
import { contentAgency } from "@/pocs/ai-content-agency/module";

export const metadata: Metadata = {
  title: { template: "%s · 글품", default: "글품 — AI 시안, 에디터 검수 콘텐츠 대행" },
  description: meta.description,
  openGraph: {
    title: "글품 — AI 시안, 에디터 검수 콘텐츠 대행",
    description: meta.description,
    locale: "ko_KR",
    type: "website",
  },
};

export default function ContentAgencyLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StorageNotice module={contentAgency} />
      <ModuleRoot>{children}</ModuleRoot>
    </>
  );
}
