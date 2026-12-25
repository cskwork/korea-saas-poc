import { Suspense } from "react";
import { getModuleContext } from "./context";
import type { ModuleDefinition } from "./define";
import styles from "./storage-notice.module.css";

/**
 * Tells a visitor whose own rows are in the shared database that it is out, so they see sample data
 * for now. Renders nothing in normal operation.
 */
export function StorageNotice<TSchema extends Record<string, unknown>>({
  module,
}: {
  module: ModuleDefinition<TSchema>;
}) {
  return (
    <Suspense fallback={null}>
      <Notice module={module} />
    </Suspense>
  );
}

async function Notice<TSchema extends Record<string, unknown>>({ module }: { module: ModuleDefinition<TSchema> }) {
  // If this fails for good, the page's own error boundary says so.
  const context = await getModuleContext(module).catch(() => null);
  if (!context?.standIn) return null;
  return (
    <p className={styles.notice} role="status">
      <strong>지금은 샘플 데이터로 보여 드려요.</strong> 저장소를 점검하고 있어요. 전에 저장한 내용은 지워지지 않았고,
      점검이 끝나면 다시 보여요.
    </p>
  );
}
