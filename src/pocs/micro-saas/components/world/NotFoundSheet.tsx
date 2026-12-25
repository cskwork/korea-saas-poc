import Link from "next/link";
import { EmptyState } from "./EmptyState";
import ui from "./ui.module.css";
import styles from "./empty.module.css";

/** A booking or customer that is not in this shop's book (or no longer is). */
export function NotFoundSheet() {
  return (
    <div className={ui.sheet}>
      <EmptyState
        title="이 기록은 지금 예약장에 없어요"
        action={
          <div className={styles.actions}>
            <Link className={`${ui.btn} ${ui.ink}`} href="/micro-saas/calendar">
              예약 관리로
            </Link>
            <Link className={`${ui.btn} ${ui.line}`} href="/micro-saas/customers">
              고객 목록으로
            </Link>
          </div>
        }
      >
        삭제했거나 샘플 데이터를 새로 만들기 전의 기록이에요. 오늘 예약과 고객은 아래에서 다시 찾을 수 있어요.
      </EmptyState>
    </div>
  );
}
