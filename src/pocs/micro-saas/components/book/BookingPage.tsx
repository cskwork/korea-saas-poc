import Image from "next/image";
import Link from "next/link";
import { formatWon } from "@/core/format";
import type { BookingRow } from "../../server/store/bookings";
import type { getBookingPage } from "../../server/queries";
import { formatClosedWeekdays, formatDayLabel, formatMinute } from "../../domain/time";
import { Icon } from "../world/Icon";
import { RoundSeal } from "../world/Stamp";
import ui from "../world/ui.module.css";
import { CopyLinkButton, GuestForm, StepTitle } from "./BookClient";
import { BookFrame } from "./BookFrame";
import { SlotPicker } from "./SlotPicker";
import styles from "./book.module.css";

type PageData = Awaited<ReturnType<typeof getBookingPage>>;

const STEPS = ["서비스", "날짜·시간", "예약자 정보"] as const;

const slipHref = (params: { service?: string; date?: string; time?: number }) => {
  const search = new URLSearchParams();
  if (params.service) search.set("service", params.service);
  if (params.date) search.set("date", params.date);
  if (params.time !== undefined) search.set("time", String(params.time));
  const query = search.toString();
  return `/micro-saas/book${query ? `?${query}` : ""}`;
};

/**
 * The shop's public booking page: an illustrated shop plate and a three-part booking slip
 * that only offers slots the shop's hours, seats and existing bookings allow.
 */
export function BookingPage({
  data,
  receipt,
  requestedTime,
  moved,
}: {
  data: PageData;
  receipt?: BookingRow;
  requestedTime?: string;
  moved: boolean;
}) {
  const { shop, services, service, slots } = data;
  const { date, slot } = slots ?? {};
  const step = receipt ? 4 : !service ? 1 : slot ? 3 : 2;
  const slotGone = step === 2 && requestedTime !== undefined;

  return (
    <BookFrame skipLabel="예약 양식으로 건너뛰기">
          <header className={styles.shop}>
            <Image
              className={styles.art}
              src="/micro-saas/salon-1400.webp"
              width={1400}
              height={933}
              sizes="(min-width: 700px) 640px, 100vw"
              alt="작은 동네 미용실 내부 일러스트: 거울 앞 의자 하나, 제품 선반, 화분, 카운터 위에 펼친 예약장과 도장, 붉은 인주"
              loading="eager"
              fetchPriority="high"
            />
            <div className={styles.shopBody}>
              <h1 className={styles.shopName}>
                {shop.name} <span className={ui.tag}>샘플 매장</span>
              </h1>
              <p className={styles.line}>
                <Icon name="pin" />
                {shop.address}
              </p>
              <p className={styles.line}>
                <Icon name="phone" />
                <a href={`tel:${shop.phone.replaceAll("-", "")}`}>{shop.phone}</a>
              </p>
              <p className={styles.line}>
                <Icon name="clock" />
                {formatMinute(shop.openMinute)}–{formatMinute(shop.closeMinute)} · {formatClosedWeekdays(shop.closedWeekdays)}
              </p>
              <CopyLinkButton />
            </div>
          </header>

          <div className={styles.slip} id="slip">
            <ol className={styles.steps} aria-label="예약 단계">
              {STEPS.map((name, i) => {
                const n = i + 1;
                const state = n < step ? styles.done : n === step ? styles.current : "";
                return (
                  <li key={name} className={`${styles.step} ${state}`} aria-current={n === step ? "step" : undefined}>
                    <span className={styles.stepNo}>{n < step ? <Icon name="check" /> : n}</span>
                    <span className={styles.stepName}>{name}</span>
                  </li>
                );
              })}
            </ol>

            {receipt ? (
              <Receipt booking={receipt} />
            ) : step === 1 ? (
              <div className={styles.panel}>
                <StepTitle focus={moved}>서비스 선택</StepTitle>
                {services.length === 0 ? (
                  <p className={ui.emptyLine}>지금은 온라인 예약을 받는 서비스가 없어요. 매장으로 전화해 주세요.</p>
                ) : (
                  <ul className={styles.services}>
                    {services.map((s) => (
                      <li key={s.id}>
                        <Link className={styles.service} href={slipHref({ service: s.id })} scroll={false}>
                          <span className={styles.serviceName}>{s.name}</span>
                          <span className={styles.serviceDur}>{s.durationMinutes}분 소요</span>
                          <span className={styles.servicePrice}>{formatWon(s.price)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : step === 2 && service && slots ? (
              <div className={styles.panel}>
                <StepTitle focus={moved}>날짜 및 시간 선택</StepTitle>
                <p className={styles.summary}>
                  {service.name} · {service.durationMinutes}분 · {formatWon(service.price)}{" "}
                  <Link href={slipHref({})} scroll={false}>
                    서비스 바꾸기
                  </Link>
                </p>
                {slotGone ? (
                  <p className={ui.warn} role="alert">
                    고르신 시간은 방금 마감되었어요. 다른 시간을 골라 주세요.
                  </p>
                ) : null}
                <SlotPicker
                  slots={slots}
                  hrefFor={(date, time) => slipHref({ service: service.id, date, time })}
                  search={{ service: service.id }}
                  action="/micro-saas/book"
                />
                <Link className={`${ui.btn} ${ui.line} ${ui.block}`} href={slipHref({})} scroll={false}>
                  <Icon name="left" />
                  <span>이전</span>
                </Link>
              </div>
            ) : service && date && slot ? (
              <div className={styles.panel}>
                <StepTitle focus={moved}>예약자 정보</StepTitle>
                <dl className={`${ui.formRows} ${styles.summaryBox}`}>
                  <div>
                    <dt>서비스</dt>
                    <dd>
                      {service.name} ({formatWon(service.price)})
                    </dd>
                  </div>
                  <div>
                    <dt>일시</dt>
                    <dd>
                      {formatDayLabel(date)} {formatMinute(slot.minute)}~{formatMinute(slot.minute + service.durationMinutes)}
                    </dd>
                  </div>
                </dl>
                <GuestForm
                  serviceId={service.id}
                  date={date}
                  time={formatMinute(slot.minute)}
                  retryHref={slipHref({ service: service.id, date })}
                />
                <Link className={`${ui.btn} ${ui.line} ${ui.block}`} href={slipHref({ service: service.id, date })} scroll={false}>
                  <Icon name="left" />
                  <span>이전</span>
                </Link>
              </div>
            ) : null}
          </div>
    </BookFrame>
  );
}

/** The stamped receipt: the booking is in the shop's book as 대기 until the owner stamps it. */
function Receipt({ booking }: { booking: BookingRow }) {
  return (
    <div className={`${styles.panel} ${styles.receipt}`}>
      <RoundSeal text="접수" className={styles.receiptSeal} fresh />
      <StepTitle focus>예약이 접수되었어요</StepTitle>
      <p className={ui.hint}>매장에서 확정하면 알림톡으로 알려드려요. (데모에서는 알림톡이 발송되지 않아요.)</p>
      <dl className={`${ui.formRows} ${styles.receiptRows}`}>
        <div>
          <dt>서비스</dt>
          <dd>{booking.serviceName}</dd>
        </div>
        <div>
          <dt>일시</dt>
          <dd>
            {formatDayLabel(booking.date)} {formatMinute(booking.startMinute)}
          </dd>
        </div>
        <div>
          <dt>예약자</dt>
          <dd>{booking.customerName}</dd>
        </div>
        <div>
          <dt>상태</dt>
          <dd>{booking.status === "pending" ? "매장 확인 중 (대기)" : booking.status === "confirmed" ? "확정" : "취소됨"}</dd>
        </div>
      </dl>
      <Link className={`${ui.btn} ${ui.ink} ${ui.block}`} href={`/micro-saas/book/${booking.id}`}>
        예약 확인·변경·취소
      </Link>
      <Link className={`${ui.btn} ${ui.line} ${ui.block}`} href="/micro-saas/book">
        새 예약하기
      </Link>
      <Link className={`${ui.btn} ${ui.line} ${ui.block}`} href="/micro-saas">
        사장님 화면에서 도장 찍기 (데모)
      </Link>
    </div>
  );
}
