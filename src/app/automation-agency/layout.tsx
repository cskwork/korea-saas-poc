import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StorageNotice } from "@/core/modules/StorageNotice";
import { Shell } from "@/pocs/automation-agency/components/shell/Shell";
import { meta } from "@/pocs/automation-agency/meta";
import { automationAgency } from "@/pocs/automation-agency/module";

export const metadata: Metadata = {
  title: { default: `${meta.name} · ${meta.category}`, template: `%s · ${meta.name}` },
  description: meta.description,
  openGraph: { title: meta.name, description: meta.description },
};

export default function AutomationAgencyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <StorageNotice module={automationAgency} />
      <Shell>{children}</Shell>
    </>
  );
}
