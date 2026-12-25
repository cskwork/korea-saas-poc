"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { bookingFilterQuery, type BookingFilter } from "../../domain/booking-filter";
import { STATUS_LABEL } from "../../domain/status";
import { Icon } from "../world/Icon";
import ui from "../world/ui.module.css";
import styles from "./bookings.module.css";

const TYPING_PAUSE_MS = 250;

/** Search, period and status, kept in the address. Works as a plain GET form without JS. */
export function BookingFilterBar({
  filter,
  periods,
  count,
}: {
  filter: BookingFilter;
  periods: { value: string; label: string }[];
  count: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const box = useRef<HTMLInputElement>(null);
  /** Searches this box asked for that the address has not shown yet. */
  const asked = useRef<string[]>([]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The box owns its text while someone types. Only a search that came from elsewhere
  // (조건 지우기, the back button) is written into it.
  useEffect(() => {
    const own = asked.current.lastIndexOf(filter.query);
    asked.current = asked.current.slice(own + 1);
    if (own >= 0 || !box.current || box.current.value.trim() === filter.query) return;
    clearTimeout(timer.current);
    box.current.value = filter.query;
  }, [filter.query]);

  const go = (change: Partial<BookingFilter>) => {
    clearTimeout(timer.current);
    const next = { ...filter, query: box.current?.value.trim() ?? "", ...change, page: 1 };
    if (next.query !== filter.query) asked.current.push(next.query);
    startTransition(() => router.replace(`/micro-saas/bookings${bookingFilterQuery(next)}`, { scroll: false }));
  };

  return (
    <form
      className={styles.filters}
      action="/micro-saas/bookings"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go({});
      }}
    >
      <div className={styles.search} aria-busy={pending}>
        <label htmlFor="booking-search" className={ui.visuallyHidden}>
          예약 검색
        </label>
        <Icon name="search" />
        <input
          ref={box}
          id="booking-search"
          name="q"
          type="search"
          maxLength={40}
          placeholder="이름, 연락처, 서비스로 찾기"
          autoComplete="off"
          defaultValue={filter.query}
          onChange={() => {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => go({}), TYPING_PAUSE_MS);
          }}
        />
        <span className={styles.count} aria-live="polite">
          {count}
        </span>
      </div>
      <select name="when" aria-label="기간" value={filter.when} onChange={(event) => go({ when: event.target.value })}>
        {periods.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <select
        name="status"
        aria-label="상태"
        value={filter.status}
        onChange={(event) => go({ status: event.target.value as BookingFilter["status"] })}
      >
        <option value="any">모든 상태</option>
        {(["pending", "confirmed", "cancelled", "no_show"] as const).map((status) => (
          <option key={status} value={status}>
            {STATUS_LABEL[status]}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className={`${ui.btn} ${ui.line}`}>
          찾기
        </button>
      </noscript>
    </form>
  );
}
