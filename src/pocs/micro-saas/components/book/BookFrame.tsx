import Link from "next/link";
import type { ReactNode } from "react";
import { ToastProvider } from "../world/Toast";
import world from "../world/world.module.css";
import styles from "./book.module.css";

/** The customer side's page: skip link, the "this is a demo" strip and a phone-width column. */
export function BookFrame({ skipLabel, children }: { skipLabel: string; children: ReactNode }) {
  return (
    <ToastProvider>
      <a className={world.skipLink} href="#slip">
        {skipLabel}
      </a>
      <div className={styles.frame}>
        <p className={styles.demoStrip}>
          <span>손님에게 보이는 예약 페이지예요 (데모).</span>
          <Link href="/micro-saas">사장님 화면으로</Link>
        </p>
        <main className={styles.booking}>{children}</main>
      </div>
    </ToastProvider>
  );
}
