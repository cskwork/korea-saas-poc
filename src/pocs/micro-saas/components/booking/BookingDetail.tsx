import Link from "next/link";
import { formatWon } from "@/core/format";
import type { getBookingDetail } from "../../server/queries";
import { SOURCE_LABEL, STATUS_LABEL } from "../../domain/status";
import { formatLongDayLabel, formatMinute, hasBegun, relativeDayLabel } from "../../domain/time";
import { Icon } from "../world/Icon";
import ui from "../world/ui.module.css";
import { EditBookingForm } from "./EditBookingForm";
import { StampPanel } from "./StampPanel";
import styles from "./detail.module.css";

type Detail = Awaited<ReturnType<typeof getBookingDetail>>;

/** One booking as its own slip: the record, the 결재란, and the form to move or correct it. */
export function BookingDetail({ data }: { data: Detail }) {
  const { booking, shop, services, customer, clock } = data;
  const notice = booking.status === "cancelled" ? "cancel" : booking.status === "no_show" ? "missed" : "confirm";

  return (
    <div className={styles.layout}>
      <div className={styles.page}>
        <Link href={`/micro-saas/calendar?date=${booking.date}`} className={styles.back}>
          <Icon name="left" />
          <span>{formatLongDayLabel(booking.date)} 예약장으로</span>
        </Link>

        <section className={`${ui.sheet} ${styles.slip}`} aria-labelledby="slip-title">
          <div className={ui.sheetHead}>
            <h2 id="slip-title">
              {booking.customerName}님 · {formatMinute(booking.startMinute)} {booking.serviceName}
            </h2>
            <p className={ui.sheetNote}>{SOURCE_LABEL[booking.source]}</p>
          </div>
          <div className={styles.quick}>
            <a className={`${ui.btn} ${ui.ink}`} href="#edit">
              <Icon name="pencil" />
              <span>시간 바꾸기</span>
            </a>
            <Link className={`${ui.btn} ${ui.line}`} href={`/micro-saas/notifications?type=${notice}&booking=${booking.id}#preview`}>
              <Icon name="chat" />
              <span>보낼 문구</span>
            </Link>
          </div>
          <div className={styles.slipBody}>
            <dl className={ui.formRows}>
              <div>
                <dt>고객</dt>
                <dd>
                  <Link href={`/micro-saas/customers/${booking.customerId}`}>{booking.customerName}</Link>
                </dd>
              </div>
              <div>
                <dt>연락처</dt>
                <dd>
                  <a href={`tel:${booking.customerPhone.replaceAll("-", "")}`}>{booking.customerPhone}</a>
                </dd>
              </div>
              <div>
                <dt>일시</dt>
                <dd>
                  {formatLongDayLabel(booking.date)} {formatMinute(booking.startMinute)}~
                  {formatMinute(booking.startMinute + booking.durationMinutes)}
                </dd>
              </div>
              <div>
                <dt>서비스</dt>
                <dd>
                  {booking.serviceName} · {booking.durationMinutes}분
                  {booking.serviceId ? null : <span className={styles.muted}> (지금은 없는 서비스)</span>}
                </dd>
              </div>
              <div>
                <dt>금액</dt>
                <dd>{formatWon(booking.price)}</dd>
              </div>
              <div>
                <dt>메모</dt>
                <dd>{booking.memo || <span className={styles.muted}>없음</span>}</dd>
              </div>
            </dl>
            <StampPanel booking={booking} begun={hasBegun(booking.date, booking.startMinute, clock)} />
          </div>
          <p className={styles.links}>
            <Link href={`/micro-saas/book/${booking.id}?preview=1`}>손님이 보는 예약 화면</Link>
          </p>
        </section>

        <section id="edit" className={`${ui.sheet} ${styles.edit}`} aria-labelledby="edit-title">
          <div className={ui.sheetHead}>
            <h2 id="edit-title">예약 옮기기 · 고치기</h2>
            <p className={ui.sheetNote}>
              영업 {formatMinute(shop.openMinute)}–{formatMinute(shop.closeMinute)} · 좌석 {shop.seats}개
            </p>
          </div>
          <div className={styles.editBody}>
            <EditBookingForm
              booking={booking}
              services={services}
              hours={{ openMinute: shop.openMinute, closeMinute: shop.closeMinute }}
            />
          </div>
        </section>
      </div>
      <CustomerRecord booking={booking} customer={customer} today={clock.date} />
    </div>
  );
}

/** Who is coming: what the owner wants to remember before the customer sits down. */
function CustomerRecord({
  booking,
  customer,
  today,
}: {
  booking: Detail["booking"];
  customer: Detail["customer"];
  today: string;
}) {
  const { memo, summary, others } = customer;
  return (
    <aside className={`${ui.sheet} ${styles.record}`} aria-labelledby="record-title">
      <div className={ui.sheetHead}>
        <h2 id="record-title">{booking.customerName}님의 다른 예약</h2>
        <p className={ui.sheetNote}>
          {summary.visits > 0 ? `${summary.visits}회 방문 · ${formatWon(summary.spent)}` : "첫 방문이에요"}
        </p>
      </div>
      {memo ? <p className={styles.customerMemo}>{memo}</p> : null}
      {others.length > 0 ? (
        <ol className={styles.others}>
          {others.map((visit) => (
            <li key={visit.id}>
              <Link href={`/micro-saas/bookings/${visit.id}`}>{visit.serviceName}</Link>
              <span>
                {relativeDayLabel(visit.date, today)} · {STATUS_LABEL[visit.status]}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className={ui.emptyLine}>다른 예약이 없어요.</p>
      )}
      <Link href={`/micro-saas/customers/${booking.customerId}`} className={`${ui.btn} ${ui.line} ${ui.small}`}>
        고객 기록 전체 보기
      </Link>
    </aside>
  );
}
