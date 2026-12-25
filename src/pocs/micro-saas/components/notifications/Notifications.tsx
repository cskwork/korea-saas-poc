import Link from "next/link";
import type { getNotificationPreview } from "../../server/queries";
import { NOTICE_LABEL, NOTICE_TYPES, noticeFits, type NoticeType } from "../../domain/notifications";
import { STATUS_LABEL } from "../../domain/status";
import { formatMinute, relativeDayLabel } from "../../domain/time";
import ui from "../world/ui.module.css";
import { BookingPicker } from "./BookingPicker";
import { CopyNotice } from "./CopyNotice";
import { KakaoPreview } from "./KakaoPreview";
import { NoticeQueue } from "./NoticeQueue";
import styles from "./notifications.module.css";

type Data = Awaited<ReturnType<typeof getNotificationPreview>>;

/** Who to write to now, and how the notice looks as a 알림톡 for any upcoming booking. */
export function Notifications({ data }: { data: Data }) {
  const { type, candidates, booking, message, text, queue, shop, clock } = data;
  // The other notice keeps the booking only when it is true of it; otherwise it picks its own.
  const withBooking = (t: NoticeType) =>
    `/micro-saas/notifications?type=${t}${booking && noticeFits(t, booking.status) ? `&booking=${booking.id}` : ""}`;
  const reminderDay = queue.reminderDate ? relativeDayLabel(queue.reminderDate, clock.date) : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.side}>
        <p className={styles.disclaimer}>
          이 데모는 알림톡을 직접 보내지 않아요. 완성된 문구를 복사해 쓰던 카카오톡이나 문자에 붙여 넣으세요.
        </p>
        {queue.missed.length > 0 ? (
          <NoticeQueue title="안 오신 손님" note="최근 7일 · 다시 예약 권하기" notices={queue.missed} today={clock.date} empty="" />
        ) : null}
        <NoticeQueue
          title={reminderDay ? `${reminderDay} 방문 리마인더` : "방문 리마인더"}
          note="다음 예약일의 확정 손님"
          notices={queue.reminders}
          today={clock.date}
          empty="앞으로 30일 안에 확정된 예약이 없어요. 예약을 확정하면 여기에 보낼 문구가 준비돼요."
        />
        <NoticeQueue
          title="취소 안내"
          note="방문 전에 취소된 예약"
          notices={queue.cancelled}
          today={clock.date}
          empty="안내할 취소 예약이 없어요."
        />
      </div>

      <section id="preview" className={styles.preview} aria-labelledby="preview-title">
        <h2 id="preview-title" className={ui.visuallyHidden}>
          알림톡 미리보기
        </h2>
        <nav className={ui.segmented} aria-label="알림 종류">
          {NOTICE_TYPES.map((t) => (
            <Link key={t} href={withBooking(t)} className={ui.segment} aria-current={t === type ? "page" : undefined} scroll={false}>
              {NOTICE_LABEL[t]}
            </Link>
          ))}
        </nav>
        {candidates.length > 0 ? (
          <BookingPicker
            type={type}
            selected={booking?.id}
            options={candidates.map((c) => ({
              id: c.id,
              label: `${relativeDayLabel(c.date, clock.date)} ${formatMinute(c.startMinute)} ${c.customerName} · ${c.serviceName} (${STATUS_LABEL[c.status]})`,
            }))}
          />
        ) : null}
        <KakaoPreview
          shopName={shop.name}
          message={message}
          sentAt={formatMinute(clock.minute)}
          empty={
            type === "missed"
              ? "예약장에서 ‘안 오심’을 누르면 그 손님께 보낼 문구가 여기에 나와요."
              : "보낼 예약이 생기면 여기에 메시지가 나타나요."
          }
        />
        {booking && !noticeFits(type, booking.status) ? (
          <p className={ui.warn} role="note">
            이 예약은 지금 {STATUS_LABEL[booking.status]} 상태예요. {NOTICE_LABEL[type]} 문구를 보내도 되는지 먼저 확인하세요.
          </p>
        ) : null}
        {booking && text ? (
          <div className={styles.previewActions}>
            <CopyNotice primary text={text} label="이 문구 복사" done={`${booking.customerName}님께 보낼 문구를 복사했어요.`} />
            <Link href={`/micro-saas/bookings/${booking.id}`} className={`${ui.btn} ${ui.text} ${ui.small}`}>
              예약 보기
            </Link>
          </div>
        ) : null}
        <p className={styles.source}>
          예약 확인의 마지막 줄은 <Link href="/micro-saas/settings">매장 설정</Link>의 취소 규정에서 가져와요.
        </p>
      </section>
    </div>
  );
}
