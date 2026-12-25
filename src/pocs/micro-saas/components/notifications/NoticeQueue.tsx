import Link from "next/link";
import { formatMinute, shortDayLabel } from "../../domain/time";
import type { NoticeToSend } from "../../server/queries";
import ui from "../world/ui.module.css";
import { CopyNotice } from "./CopyNotice";
import styles from "./notifications.module.css";

/** Customers to write to now, each with a finished message. */
export function NoticeQueue({
  title,
  note,
  notices,
  today,
  empty,
}: {
  title: string;
  note: string;
  notices: NoticeToSend[];
  today: string;
  empty: string;
}) {
  return (
    <section className={ui.sheet} aria-label={title}>
      <div className={`${ui.sheetHead} ${styles.queueHead}`}>
        <h2>
          {title} {notices.length > 0 ? `${notices.length}건` : ""}
        </h2>
        <p className={ui.sheetNote}>{note}</p>
      </div>
      {notices.length === 0 ? (
        <p className={ui.emptyLine}>{empty}</p>
      ) : (
        <ul className={styles.queue}>
          {notices.map((notice) => (
            <li key={notice.id}>
              <span>
                <span className={styles.queueDay}>{shortDayLabel(notice.date, today)}</span>
                <span className={styles.queueTime}>{formatMinute(notice.startMinute)}</span>
              </span>
              <span className={styles.queueWho}>
                <strong>{notice.customerName}</strong>
                <span>
                  {notice.serviceName} · {notice.phone}
                </span>
              </span>
              <span className={styles.queueActions}>
                <Link
                  href={`/micro-saas/notifications?type=${notice.type}&booking=${notice.id}#preview`}
                  className={`${ui.btn} ${ui.text} ${ui.small}`}
                  aria-label={`${notice.customerName}님 안내 미리보기`}
                >
                  미리보기
                </Link>
                <CopyNotice text={notice.text} about={`${notice.customerName}님`} done={`${notice.customerName}님께 보낼 문구를 복사했어요.`} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
