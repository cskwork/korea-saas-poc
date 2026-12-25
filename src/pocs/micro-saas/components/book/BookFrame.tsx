import type { ReactNode } from "react";
import { ToastProvider } from "../world/Toast";
import world from "../world/world.module.css";
import { OwnerPreview } from "./OwnerPreview";
import styles from "./book.module.css";

/** The customer side's page: skip link, one line saying this is a trial shop, and a phone-width column. */
export function BookFrame({ skipLabel, children }: { skipLabel: string; children: ReactNode }) {
  return (
    <ToastProvider>
      <a className={world.skipLink} href="#slip">
        {skipLabel}
      </a>
      <div className={styles.frame}>
        <OwnerPreview />
        <p className={styles.demoStrip}>체험용 샘플 매장이에요. 실제 예약은 잡히지 않고 알림톡도 가지 않아요.</p>
        <main className={styles.booking}>{children}</main>
      </div>
    </ToastProvider>
  );
}
