import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "../world/EmptyState";
import ui from "../world/ui.module.css";
import styles from "./book.module.css";

/** Centres a fallback (error, unknown receipt) in the booking page's column. */
export function BookNotice({ children }: { children: ReactNode }) {
  return <div className={styles.notice}>{children}</div>;
}

/** A receipt or booking this browser cannot open. */
export function BookNotFound({ title, children }: { title: string; children: ReactNode }) {
  return (
    <BookNotice>
      <div className={ui.sheet}>
        <EmptyState
          heading="h1"
          title={title}
          action={
            <Link className={`${ui.btn} ${ui.ink}`} href="/micro-saas/book">
              예약 페이지로
            </Link>
          }
        >
          {children}
        </EmptyState>
      </div>
    </BookNotice>
  );
}
