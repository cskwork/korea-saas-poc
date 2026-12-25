import Link from "next/link";
import ui from "../world/ui.module.css";
import styles from "./calendar.module.css";

/** 예약 관리 has two views of the same book: the month grid and a searchable list. */
export function BookingViews({ view }: { view: "calendar" | "list" }) {
  return (
    <nav className={`${ui.segmented} ${styles.views}`} aria-label="예약 보기 방식">
      <Link href="/micro-saas/calendar" className={ui.segment} aria-current={view === "calendar" ? "page" : undefined}>
        달력
      </Link>
      <Link href="/micro-saas/bookings" className={ui.segment} aria-current={view === "list" ? "page" : undefined}>
        목록에서 찾기
      </Link>
    </nav>
  );
}
