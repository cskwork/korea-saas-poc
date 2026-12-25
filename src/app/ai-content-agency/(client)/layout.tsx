import { ClientShell } from "@/pocs/ai-content-agency/components/shell/ClientShell";

/** Pages a client opens: sending a request, its receipt and the delivery note, without the desk's console. */
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <ClientShell role="콘텐츠 대행">{children}</ClientShell>;
}
