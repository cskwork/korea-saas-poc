import Form from "next/form";
import Link from "next/link";
import type { SlotState } from "../../domain/availability";
import { WEEKDAY_LABELS, formatDayLabel, formatMinute, weekdayOf } from "../../domain/time";
import type { OpenSlots } from "../../server/queries";
import ui from "../world/ui.module.css";
import styles from "./book.module.css";

const OFF_REASON: Record<Exclude<SlotState, "open">, string> = {
  past: "지난 시간",
  full: "예약 마감",
  overrun: "영업 종료 전에 끝나지 않음",
};

/** Date strip, any-date field and the day's slots. Every choice is a link, so it works before hydration. */
export function SlotPicker({
  slots: { strip, date, availability, today, lastDay },
  hrefFor,
  action,
  search,
  current,
}: {
  slots: OpenSlots;
  hrefFor: (date: string, time?: number) => string;
  /** Page the any-date form returns to, with the query it must keep. */
  action: string;
  search: Record<string, string>;
  /** The slot already booked, when moving a booking. */
  current?: { date: string; startMinute: number };
}) {
  return (
    <>
      <ul className={styles.dates} aria-label="날짜">
        {strip.map((d) => {
          const weekday = weekdayOf(d.date);
          const off = d.closed || d.open === 0;
          const classes = [
            styles.date,
            d.date === date && styles.dateOn,
            off && styles.dateOff,
            weekday === 0 && styles.sun,
            weekday === 6 && styles.sat,
          ];
          return (
            <li key={d.date}>
              <Link
                href={hrefFor(d.date)}
                scroll={false}
                className={classes.filter(Boolean).join(" ")}
                aria-current={d.date === date ? "date" : undefined}
                aria-label={`${formatDayLabel(d.date)}, ${d.closed ? "휴무" : d.open > 0 ? `예약 가능 ${d.open}개` : "마감"}`}
              >
                <span className={styles.dateDow}>{d.date === today ? "오늘" : WEEKDAY_LABELS[weekday]}</span>
                <span className={styles.dateNo}>{Number(d.date.slice(8))}</span>
                <span className={styles.dateLeft}>{d.closed ? "휴무" : d.open > 0 ? `${d.open}칸` : "마감"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Form action={action} scroll={false} className={styles.otherDate}>
        {Object.entries(search).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label className={`${ui.field} ${styles.dateField}`} htmlFor="other-date">
          <span className={ui.fieldLabel}>다른 날짜</span>
          {/* Keyed so the field follows the strip when another day is picked there. */}
          <input key={date} id="other-date" type="date" name="date" min={today} max={lastDay} defaultValue={date} required />
        </label>
        <button type="submit" className={`${ui.btn} ${ui.line}`}>
          보기
        </button>
      </Form>

      {date && availability ? (
        <>
          <p className={ui.hint} aria-live="polite">
            {availability.closedDay
              ? `${formatDayLabel(date)}은 휴무일이에요. 다른 날짜를 골라 주세요.`
              : availability.openCount > 0
                ? `${formatDayLabel(date)} · 예약 가능 ${availability.openCount}개 시간`
                : `${formatDayLabel(date)}은 예약 가능한 시간이 없어요. 다른 날짜를 골라 주세요.`}
          </p>
          {availability.closedDay ? null : (
            <ul className={styles.slots} aria-label="예약 가능 시간">
              {availability.slots.map((slot) => {
                const time = formatMinute(slot.minute);
                const booked = current?.date === date && current.startMinute === slot.minute;
                return (
                  <li key={slot.minute}>
                    {slot.state === "open" && !booked ? (
                      <Link className={styles.slot} href={hrefFor(date, slot.minute)} scroll={false}>
                        {time}
                      </Link>
                    ) : (
                      <span className={`${styles.slot} ${booked ? styles.slotMine : styles.slotOff}`}>
                        {time}
                        <span className={booked ? styles.slotNote : ui.visuallyHidden}>
                          {booked ? "지금 예약" : slot.state === "open" ? "" : ` ${OFF_REASON[slot.state]}`}
                        </span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <p className={ui.hint}>앞으로 2주 동안 빈 시간이 없어요. 다른 날짜를 골라 주세요.</p>
      )}
    </>
  );
}
