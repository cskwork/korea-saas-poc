import Link from "next/link";
import { bookingFilterQuery, periodOptions, type BookingFilter } from "../../domain/booking-filter";
import type { getBookingList } from "../../server/queries";
import { BookingViews } from "../calendar/BookingViews";
import { BookingList } from "../daybook/DayBook";
import { EmptyState } from "../world/EmptyState";
import { Icon } from "../world/Icon";
import ui from "../world/ui.module.css";
import { BookingFilterBar } from "./BookingFilterBar";
import styles from "./bookings.module.css";

type Data = Awaited<ReturnType<typeof getBookingList>>;

/** Every booking in one ruled list: find one by name, stamp the waiting ones, or take the list to a spreadsheet. */
export function BookingsPage({ data, filter }: { data: Data; filter: BookingFilter }) {
  const { rows, total, page, pages, clock } = data;
  const here = { ...filter, page };
  const narrowed = filter.query !== "" || filter.status !== "any" || filter.when !== "upcoming";
  return (
    <>
      <BookingViews view="list" />
      <section className={ui.sheet} aria-label="예약 목록">
        <BookingFilterBar filter={here} periods={periodOptions(clock.date, filter.when)} count={`${total}건`} />
        {rows.length > 0 ? (
          <BookingList rows={rows} clock={clock} wide />
        ) : (
          <EmptyState
            title={narrowed ? "조건에 맞는 예약이 없어요" : "다가오는 예약이 없어요"}
            action={
              narrowed ? (
                <Link href="/micro-saas/bookings" className={`${ui.btn} ${ui.line}`}>
                  조건 지우기
                </Link>
              ) : null
            }
          >
            {narrowed
              ? "기간을 전체로 바꾸거나 이름 일부, 연락처 숫자로 다시 찾아 보세요."
              : "새 예약을 적거나 고객 예약 페이지 링크를 손님께 보내 보세요."}
          </EmptyState>
        )}
        {total > 0 ? (
          <div className={styles.foot}>
            <a
              className={`${ui.btn} ${ui.line} ${ui.small}`}
              href={`/micro-saas/bookings/export${bookingFilterQuery({ ...filter, page: 1 })}`}
              download
            >
              <Icon name="download" />
              <span>{total}건 엑셀용 CSV 받기</span>
            </a>
            {pages > 1 ? (
              <nav className={styles.pager} aria-label="쪽 이동">
                <PageLink filter={here} to={page - 1} disabled={page <= 1} label="이전 쪽" icon="left" />
                <span>
                  {page} / {pages}쪽
                </span>
                <PageLink filter={here} to={page + 1} disabled={page >= pages} label="다음 쪽" icon="right" />
              </nav>
            ) : null}
          </div>
        ) : null}
      </section>
    </>
  );
}

function PageLink({
  filter,
  to,
  disabled,
  label,
  icon,
}: {
  filter: BookingFilter;
  to: number;
  disabled: boolean;
  label: string;
  icon: "left" | "right";
}) {
  if (disabled) {
    return (
      <span className={`${ui.iconBtn} ${styles.off}`} aria-hidden="true">
        <Icon name={icon} />
      </span>
    );
  }
  return (
    <Link href={`/micro-saas/bookings${bookingFilterQuery({ ...filter, page: to })}`} className={ui.iconBtn} aria-label={label}>
      <Icon name={icon} />
    </Link>
  );
}
