import type { Metadata } from "next";
import { OpenAtTop } from "@/core/navigation/OpenAtTop";
import { ModuleRoot } from "@/pocs/ai-content-agency/components/shell/ModuleRoot";
import { meta } from "@/pocs/ai-content-agency/meta";

/** 글품's browser demo. Served at /ai-content-agency/* through the rewrite in next.config.ts. */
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

export default function GeulpumDemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModuleRoot>
      <OpenAtTop />
      {children}
    </ModuleRoot>
  );
}
