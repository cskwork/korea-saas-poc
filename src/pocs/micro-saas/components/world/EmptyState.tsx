import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./empty.module.css";

/** An open, unwritten ledger page: the illustration sits on the paper, the text carries the meaning. */
export function EmptyState({
  title,
  heading: Title = "p",
  children,
  action,
}: {
  title: string;
  /** "h1" when the page has nothing else on it. */
  heading?: "p" | "h1";
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <Image src="/micro-saas/empty-book-480.webp" width={480} height={480} alt="" className={styles.art} sizes="180px" />
      <Title className={styles.title}>{title}</Title>
      <p className={styles.body}>{children}</p>
      {action}
    </div>
  );
}
