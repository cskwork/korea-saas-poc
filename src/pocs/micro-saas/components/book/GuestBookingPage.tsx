import Link from "next/link";
import { formatWon } from "@/core/format";
import type { BookingStatus } from "../../db/schema";
import { formatDayLabel, formatLongDayLabel, formatMinute } from "../../domain/time";
import type { getGuestBooking } from "../../server/queries";
import { Icon } from "../world/Icon";
import { Stamp } from "../world/Stamp";
import ui from "../world/ui.module.css";
import { StepTitle } from "./BookClient";
import { BookFrame } from "./BookFrame";
import { CancelButton, MoveForm } from "./GuestBookingClient";
import { SlotPicker } from "./SlotPicker";
import styles from "./book.module.css";

type PageData = Awaited<ReturnType<typeof getGuestBooking>>;

const HEADLINE: Record<BookingStatus, { title: string; note: string }> = {
  pending: { title: "매장에서 확인하고 있어요", note: "매장이 확정하면 이 화면의 도장이 ‘확정’으로 바뀌어요." },
  confirmed: { title: "예약이 확정되었어요", note: "예약 시간에 맞춰 방문해 주세요." },
  no_show: { title: "예약 시간이 지났어요", note: "다시 방문하시려면 새로 예약해 주세요." },
  cancelled: { title: "취소된 예약이에요", note: "다시 방문하시려면 새로 예약해 주세요." },
};

/** The customer's side of one booking: its stamp, and moving or cancelling it without a phone call. */
export function GuestBookingPage({ data }: { data: PageData }) {
  const { shop, booking, access, justMoved, slots } = data;
  const base = `/micro-saas/book/${booking.id}`;
  const href = (date?: string, time?: number) => {
    const search = new URLSearchParams({ change: "1" });
    if (date) search.set("date", date);
    if (time !== undefined) search.set("time", String(time));
    return `${base}?${search}`;
  };
  const headline = HEADLINE[booking.status];
  const phoneHref = `tel:${shop.phone.replaceAll("-", "")}`;

  return (
    <BookFrame skipLabel="예약 내용으로 건너뛰기">
      <header className={`${styles.shop} ${styles.shopBody}`}>
        <h1 className={styles.shopName}>
          {shop.name}
        </h1>
        <p className={styles.line}>
          <Icon name="pin" />
          {shop.address}
        </p>
        <p className={styles.line}>
          <Icon name="phone" />
          <a href={phoneHref}>{shop.phone}</a>
        </p>
      </header>

      <div className={`${styles.slip} ${styles.panel}`} id="slip">
        {slots ? (
          <>
            <StepTitle focus>{slots.slot ? "바꿀 시간 확인" : "시간 바꾸기"}</StepTitle>
            <dl className={`${ui.formRows} ${styles.summaryBox}`}>
              <div>
                <dt>서비스</dt>
                <dd>
                  {booking.serviceName} · {booking.durationMinutes}분
                </dd>
              </div>
              <div>
                <dt>지금 예약</dt>
                <dd>
                  {formatDayLabel(booking.date)} {formatMinute(booking.startMinute)}
                </dd>
              </div>
              {slots.slot && slots.date ? (
                <div>
                  <dt>바꿀 시간</dt>
                  <dd>
                    <strong>
                      {formatDayLabel(slots.date)} {formatMinute(slots.slot.minute)}
                    </strong>
                  </dd>
                </div>
              ) : null}
            </dl>
            {slots.slot && slots.date ? (
              <MoveForm
                id={booking.id}
                date={slots.date}
                time={formatMinute(slots.slot.minute)}
                wasConfirmed={booking.status === "confirmed"}
                retryHref={href(slots.date)}
              />
            ) : (
              <SlotPicker slots={slots} hrefFor={href} action={base} search={{ change: "1" }} current={booking} />
            )}
            <Link className={`${ui.btn} ${ui.line} ${ui.block}`} href={slots.slot ? href(slots.date) : base} scroll={false}>
              <Icon name="left" />
              <span>{slots.slot ? "다른 시간 고르기" : "바꾸지 않고 돌아가기"}</span>
            </Link>
          </>
        ) : (
          <>
            {justMoved && booking.status === "pending" ? (
              <p className={ui.formOk} role="status">
                시간을 바꿨어요. 매장에서 새 시간을 다시 확인해요.
              </p>
            ) : null}
            <div className={styles.state}>
              <Stamp status={booking.status} id={booking.id} />
              <div>
                <h2 className={styles.stepTitle}>{headline.title}</h2>
                <p className={ui.hint}>{headline.note}</p>
              </div>
            </div>
            <dl className={`${ui.formRows} ${styles.summaryBox}`}>
              <div>
                <dt>일시</dt>
                <dd>
                  <strong>
                    {formatLongDayLabel(booking.date)} {formatMinute(booking.startMinute)}~
                    {formatMinute(booking.startMinute + booking.durationMinutes)}
                  </strong>
                </dd>
              </div>
              <div>
                <dt>서비스</dt>
                <dd>
                  {booking.serviceName} ({formatWon(booking.price)})
                </dd>
              </div>
              <div>
                <dt>예약자</dt>
                <dd>
                  {booking.customerName} · {booking.customerPhone}
                </dd>
              </div>
              {booking.memo ? (
                <div>
                  <dt>요청사항</dt>
                  <dd>{booking.memo}</dd>
                </div>
              ) : null}
            </dl>
            {access.ok ? (
              <>
                <a className={`${ui.btn} ${ui.ink} ${ui.block}`} href={`${base}/calendar`} download>
                  <Icon name="calendar" />
                  <span>내 캘린더에 추가</span>
                </a>
                <div className={styles.changeRow}>
                  <Link className={`${ui.btn} ${ui.line}`} href={href()} scroll={false}>
                    시간 바꾸기
                  </Link>
                  <CancelButton id={booking.id} when={`${formatDayLabel(booking.date)} ${formatMinute(booking.startMinute)}`} />
                </div>
                {shop.cancelPolicy ? <p className={ui.hint}>{shop.cancelPolicy}</p> : null}
              </>
            ) : (
              <>
                {booking.status === "cancelled" ? null : <p className={ui.warn}>{access.message}</p>}
                <Link className={`${ui.btn} ${ui.ink} ${ui.block}`} href="/micro-saas/book">
                  새로 예약하기
                </Link>
                {booking.status === "cancelled" ? null : (
                  <a className={`${ui.btn} ${ui.line} ${ui.block}`} href={phoneHref}>
                    <Icon name="phone" />
                    <span>매장에 전화하기</span>
                  </a>
                )}
              </>
            )}
          </>
        )}
      </div>
    </BookFrame>
  );
}
