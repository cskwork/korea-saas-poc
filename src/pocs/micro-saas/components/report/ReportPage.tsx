import type { CSSProperties } from "react";
import Link from "next/link";
import { formatNumber, formatPercent, formatWon } from "@/core/format";
import type { Comparison, MonthReport } from "../../domain/report";
import { formatDayLabel, formatMonthLabel, shiftMonth } from "../../domain/time";
import type { getMonthReport } from "../../server/queries";
import { EmptyState } from "../world/EmptyState";
import { Icon } from "../world/Icon";
import ui from "../world/ui.module.css";
import styles from "./report.module.css";

type Data = Awaited<ReturnType<typeof getMonthReport>>;

const href = (month: string) => `/micro-saas/stats?month=${month}`;

/** 월 결산: one month settled from the book, compared with the same stretch of the month before. */
export function ReportPage({ data }: { data: Data }) {
  const { month, running, report, before, bookSince, reading, clock, shop } = data;
  const earliest = !bookSince || month <= bookSince.slice(0, 7);
  return (
    <>
      <header className={styles.head}>
        <div className={styles.month}>
          <MonthStep to={earliest ? null : shiftMonth(month, -1)} label="이전 달" icon="left" />
          <h2 aria-live="polite">{formatMonthLabel(month)} 결산</h2>
          <MonthStep to={running ? null : shiftMonth(month, 1)} label="다음 달" icon="right" />
        </div>
        <p className={ui.sheetNote}>
          {shop.name} <span className={ui.tag}>샘플 데이터</span>{" "}
          {running ? `${formatDayLabel(clock.date)}까지 다녀간 손님 기준이에요.` : "그달에 다녀간 손님 기준이에요."}
        </p>
      </header>

      {report.visits === 0 ? (
        <EmptyState
          title={running ? "이번 달에 다녀간 손님이 아직 없어요" : "이 달에는 다녀간 손님이 없어요"}
          action={
            <Link href="/micro-saas/calendar" className={`${ui.btn} ${ui.line}`}>
              예약 관리로
            </Link>
          }
        >
          확정한 예약의 시간이 지나면 방문으로 세고, 서비스 가격을 매출로 더해요.
        </EmptyState>
      ) : (
        <>
          <Totals report={report} before={before} />
          <div className={styles.grid}>
            <div className={styles.col}>
              <DailyRevenue days={report.days} today={clock.date} />
              <BusyTimes heat={report.heat} />
            </div>
            <div className={styles.col}>
              {reading.length > 0 ? (
                <section className={ui.sheet} aria-labelledby="reading-title">
                  <div className={ui.sheetHead}>
                    <h2 id="reading-title">장부가 알려 주는 것</h2>
                  </div>
                  <ul className={styles.reading}>
                    {reading.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              ) : null}
              <Services report={report} />
              <Customers report={report} month={month} />
            </div>
          </div>
        </>
      )}
    </>
  );
}

function MonthStep({ to, label, icon }: { to: string | null; label: string; icon: "left" | "right" }) {
  if (!to) return <span className={styles.stepOff} aria-hidden="true" />;
  return (
    <Link className={ui.iconBtn} href={href(to)} aria-label={label} scroll={false}>
      <Icon name={icon} />
    </Link>
  );
}

function Totals({ report, before }: { report: MonthReport; before: Comparison | null }) {
  const since = before ? `지난달 ${Number(before.until.slice(8))}일까지` : null;
  const change = (now: number, then: number, format: (n: number) => string) => {
    if (!since) return null;
    if (now === then) return `${since}와 같아요`;
    return `${since}보다 ${format(Math.abs(now - then))} ${now > then ? "많아요" : "적어요"}`;
  };
  return (
    <>
      <dl className={styles.totals} aria-label="이 달 합계">
        <div className={styles.lead}>
          <dt>매출</dt>
          <dd>{formatWon(report.revenue)}</dd>
          <dd className={styles.change}>{change(report.revenue, before?.revenue ?? 0, formatWon)}</dd>
        </div>
        <div>
          <dt>방문</dt>
          <dd>{formatNumber(report.visits)}건</dd>
          <dd className={styles.change}>{change(report.visits, before?.visits ?? 0, (n) => `${n}건`)}</dd>
        </div>
        <div>
          <dt>방문당 금액</dt>
          <dd>{formatWon(report.perVisit)}</dd>
          <dd className={styles.change}>온라인 예약 {formatPercent(report.onlineRate, 0)}</dd>
        </div>
        <div>
          <dt>취소율</dt>
          <dd>{formatPercent(report.cancelRate)}</dd>
          <dd className={styles.change}>{report.cancelled}건 취소{report.noShows > 0 ? ` · 안 오심 ${report.noShows}건` : ""}</dd>
        </div>
      </dl>
      <p className={styles.note}>
        {report.ahead.count > 0
          ? `남은 날에 확정된 예약 ${report.ahead.count}건(${formatWon(report.ahead.revenue)})은 위 숫자에 넣지 않았어요. `
          : ""}
        {before ? "" : "예약장에 지난달 기록이 온전하지 않아 비교는 보여 드리지 않아요."}
      </p>
    </>
  );
}

function DailyRevenue({ days, today }: { days: MonthReport["days"]; today: string }) {
  const max = Math.max(1, ...days.map((day) => day.revenue));
  const best = days.reduce((top, day) => (day.revenue > top.revenue ? day : top), days[0]);
  return (
    <section className={ui.sheet} aria-labelledby="daily-title">
      <div className={ui.sheetHead}>
        <h2 id="daily-title">날짜별 매출</h2>
        <p className={ui.sheetNote}>
          가장 많은 날 <strong>{formatDayLabel(best.date)}</strong> {formatWon(best.revenue)}
        </p>
      </div>
      <ol className={styles.daily} style={{ "--days": days.length } as CSSProperties}>
        {days.map((day) => {
          const no = Number(day.date.slice(8));
          const text = `${formatDayLabel(day.date)} ${day.visits}건 ${formatWon(day.revenue)}`;
          return (
            <li key={day.date} title={text} className={day.date > today ? styles.future : day.date === best.date ? styles.best : undefined}>
              <Link href={`/micro-saas/calendar?date=${day.date}`} aria-label={text}>
                <span className={styles.dailyBar} style={{ height: `${(day.revenue / max) * 100}%` }} />
              </Link>
              <span className={styles.dailyNo} aria-hidden="true">
                {no === 1 || no % 5 === 0 ? no : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function BusyTimes({ heat }: { heat: MonthReport["heat"] }) {
  return (
    <section className={ui.sheet} aria-labelledby="busy-title">
      <div className={ui.sheetHead}>
        <h2 id="busy-title">붐비는 시간</h2>
        <p className={ui.sheetNote}>시작 시간 기준 방문 건수</p>
      </div>
      <table className={styles.heat}>
        <thead>
          <tr>
            <th scope="col">
              <span className={ui.visuallyHidden}>시간</span>
            </th>
            {heat.rows.map((row) => (
              <th key={row.weekday} scope="col" className={row.weekday === 0 ? styles.sun : row.weekday === 6 ? styles.sat : undefined}>
                {row.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heat.hours.map((hour, i) => (
            <tr key={hour}>
              <th scope="row">{hour}시</th>
              {heat.rows.map((row) => {
                const count = row.counts[i];
                const level = count / heat.max;
                return (
                  <td
                    key={row.weekday}
                    className={level > 0.6 ? styles.dense : undefined}
                    style={{ "--level": `${Math.round(level * 80)}%` } as CSSProperties}
                  >
                    {count > 0 ? count : <span className={styles.none}>0</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">합계</th>
            {heat.rows.map((row) => (
              <td key={row.weekday}>{row.total}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function Services({ report }: { report: MonthReport }) {
  return (
    <section className={ui.sheet} aria-labelledby="service-title">
      <div className={ui.sheetHead}>
        <h2 id="service-title">서비스별 매출</h2>
        <p className={ui.sheetNote}>매출 순</p>
      </div>
      <ol className={styles.services}>
        {report.services.map((service) => (
          <li key={service.name}>
            <span className={styles.serviceName}>{service.name}</span>
            <span className={styles.serviceValue}>
              {formatWon(service.revenue)} <small>{service.visits}건</small>
            </span>
            <span className={styles.serviceBar} aria-hidden="true">
              <span style={{ width: `${service.share * 100}%` }} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Customers({ report, month }: { report: MonthReport; month: string }) {
  const { all, fresh, returning } = report.customers;
  return (
    <section className={ui.sheet} aria-labelledby="people-title">
      <div className={ui.sheetHead}>
        <h2 id="people-title">다녀간 손님 {all}명</h2>
      </div>
      <dl className={ui.formRows}>
        <div>
          <dt>처음 온 손님</dt>
          <dd>{fresh}명</dd>
        </div>
        <div>
          <dt>다시 온 손님</dt>
          <dd>{returning}명</dd>
        </div>
      </dl>
      <p className={styles.links}>
        <Link href={`/micro-saas/bookings?when=${month}`}>이 달 예약 목록</Link>
        <Link href="/micro-saas/customers?due=1">다시 부를 손님</Link>
      </p>
    </section>
  );
}
