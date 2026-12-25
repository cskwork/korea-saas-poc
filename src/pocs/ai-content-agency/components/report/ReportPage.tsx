import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatNumber, formatPercent } from "@/core/format";
import { KIND_LABEL } from "../../domain/content";
import { shortDate } from "../../domain/dates";
import type { MonthlyReport } from "../../domain/monthly-report";
import { orderCode } from "../../domain/pipeline";
import { PLANS, type PlanId } from "../../domain/plans";
import { PrintButton } from "../orders/PrintButton";
import { BackLink } from "../ui/BackLink";
import { buttonClass } from "../ui/buttons";
import { Empty } from "../ui/PageHeader";
import { SampleMark } from "../ui/Tags";
import ui from "../ui/ui.module.css";
import styles from "./report.module.css";

const BASE = "/ai-content-agency";

function monthLabel(month: string) {
  const [year, index] = month.split("-");
  return `${year}년 ${Number(index)}월`;
}

function reportHref(month: string, client: string | null) {
  return `${BASE}/report?month=${month}${client ? `&client=${encodeURIComponent(client)}` : ""}`;
}

/** What was handed over in a month, on one sheet the client can keep. */
export function ReportPage({ report, plan }: { report: MonthlyReport; plan: PlanId }) {
  const { month, client, deliveries, performance } = report;
  if (!PLANS[plan].monthlyReport) {
    return (
      <Empty title={`${PLANS[plan].name} 요금제에는 월간 납품 리포트가 없어요.`}>
        <p>프로 요금제부터 고객별 리포트를 만들 수 있어요. 의뢰와 납품 기록은 그대로 남아 있어요.</p>
        <Link href={`${BASE}/pricing`} className={buttonClass("primary")}>
          요금제 보기
        </Link>
      </Empty>
    );
  }
  // The choice keeps a client that had no delivery this month, so moving between months does not drop it.
  const choices = client && !report.clients.includes(client) ? [client, ...report.clients] : report.clients;
  return (
    <>
      <div className={styles.back}>
        <BackLink href={`${BASE}/clients`}>고객</BackLink>
      </div>
      <article className={styles.sheet}>
        <header className={styles.head}>
          <div>
            <h1 className={ui.pageTitle}>{monthLabel(month)} 납품 리포트</h1>
            <p className={styles.for}>
              <SampleMark />
              {client ? `${client} 담당자님께` : "모든 고객"}
            </p>
          </div>
          <nav className={styles.months} aria-label="다른 달">
            {report.previous ? (
              <Link href={reportHref(report.previous, client)} className={buttonClass("secondary", "small")}>
                <ChevronLeft size={14} aria-hidden="true" />
                {monthLabel(report.previous)}
              </Link>
            ) : null}
            {report.next ? (
              <Link href={reportHref(report.next, client)} className={buttonClass("secondary", "small")}>
                {monthLabel(report.next)}
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </nav>
        </header>

        <nav className={styles.clients} aria-label="고객 고르기">
          <Link href={reportHref(month, null)} aria-current={client ? undefined : "page"}>
            모든 고객
          </Link>
          {choices.map((name) => (
            <Link key={name} href={reportHref(month, name)} aria-current={name === client ? "page" : undefined}>
              {name}
            </Link>
          ))}
        </nav>

        {deliveries.length === 0 ? (
          <Empty title="이 달에는 납품한 원고가 없어요.">
            <p>
              {report.received > 0
                ? `의뢰 ${report.received}건을 받았어요. 납품을 마치면 여기에 정리돼요.`
                : "의뢰를 납품하면 여기에 정리돼요."}
            </p>
          </Empty>
        ) : (
          <>
            <dl className={styles.totals}>
              <div>
                <dt>납품</dt>
                <dd>{deliveries.length}건</dd>
                <dd>{report.byKind.map((row) => `${KIND_LABEL[row.kind]} ${row.count}`).join(" · ")}</dd>
              </div>
              <div>
                <dt>분량</dt>
                <dd>{formatNumber(report.characters)}자</dd>
                <dd>200자 원고지 {formatNumber(report.characters / 200, 1)}매</dd>
              </div>
              <div>
                <dt>마감 준수</dt>
                <dd>{performance.onTimeRate === null ? "기록 없음" : formatPercent(performance.onTimeRate, 0)}</dd>
                <dd>
                  {performance.delivered}건 중 {performance.onTime}건
                </dd>
              </div>
              <div>
                <dt>평균 소요</dt>
                <dd>
                  {performance.averageTurnaroundDays === null
                    ? "기록 없음"
                    : `${formatNumber(performance.averageTurnaroundDays, 1)}일`}
                </dd>
                <dd>의뢰서를 받은 날부터</dd>
              </div>
            </dl>
            <table className={styles.table}>
              <caption className={ui.srOnly}>납품한 원고</caption>
              <thead>
                <tr>
                  <th scope="col">납품일</th>
                  <th scope="col">원고</th>
                  <th scope="col">유형</th>
                  <th scope="col">분량</th>
                  <th scope="col">마감</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((row) => (
                  <tr key={row.id}>
                    <td>{shortDate(row.deliveredOn)}</td>
                    <th scope="row">
                      <Link href={`${BASE}/orders/${row.id}`}>{row.title}</Link>
                      <span>
                        {orderCode(row.number)} {client ? "" : row.clientName}
                      </span>
                    </th>
                    <td>{KIND_LABEL[row.kind]}</td>
                    <td>{formatNumber(row.characters)}자</td>
                    <td data-late={row.lateBy > 0}>{row.lateBy > 0 ? `${row.lateBy}일 늦음` : "지킴"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <footer className={styles.foot}>
          <p>숫자는 이 작업실의 의뢰와 납품 기록으로 계산했어요. 모든 고객과 원고는 예시예요.</p>
          {deliveries.length > 0 ? <PrintButton /> : null}
        </footer>
      </article>
    </>
  );
}
