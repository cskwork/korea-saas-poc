import type { Metadata } from "next";
import { StorageNotice } from "@/core/modules/StorageNotice";
import { ModuleShell } from "@/pocs/affiliate-marketing/components/shell/ModuleShell";
import { meta } from "@/pocs/affiliate-marketing/meta";
import { affiliateMarketing } from "@/pocs/affiliate-marketing/module";

export const metadata: Metadata = {
  title: { default: `${meta.name} — ${meta.tagline}`, template: `%s · ${meta.name}` },
  description: meta.description,
  applicationName: meta.name,
  openGraph: { title: meta.name, description: meta.description, locale: "ko_KR", type: "website" },
};

export default function AffiliateMarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StorageNotice module={affiliateMarketing} />
      <ModuleShell>{children}</ModuleShell>
    </>
  );
}
