import { Suspense } from "react";
import { isStorageTemporary } from "@/core/db";
import { getModuleContext } from "./context";
import type { ModuleDefinition } from "./define";
import styles from "./storage-notice.module.css";

/**
 * Tells the visitor when a module runs on temporary data (the shared database is out), because
 * what they type then disappears. Renders nothing in normal operation.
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
  // Resolving the module first settles which database this request uses. If that fails for good,
  // the page's own error boundary says so.
  const ready = await getModuleContext(module).then(
    () => true,
    () => false,
  );
  if (!ready || !(await isStorageTemporary())) return null;
  return (
    <p className={styles.notice} role="status">
      <strong>임시 데이터로 보여 드리고 있어요.</strong> 저장소를 점검하는 동안 바꾼 내용은 사라질 수 있어요.
    </p>
  );
}
