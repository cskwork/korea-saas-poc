import { PenLine } from "lucide-react";
import Link from "next/link";
import { longDate } from "../../domain/dates";
import { PLANS, type PlanId } from "../../domain/plans";
import type { HeadlineCounts } from "../../domain/stats";
import type { FixRequest } from "../../server/store/drafts";
import { FixRequests } from "../orders/FixRequests";
import { buttonClass } from "../ui/buttons";
import styles from "./dashboard.module.css";

/** The day's status line: what is late, what is due today and what waits for review. */
export function Headline({
  today,
  counts,
  plan,
  fixes,
}: {
  today: string;
  counts: HeadlineCounts;
  plan: PlanId;
  fixes: FixRequest[];
}) {
  const sub = [
    counts.late > 0 ? "마감이 지난 의뢰부터 챙겨 주세요." : "마감이 지난 의뢰는 없어요.",
    `이번 주 남은 마감 ${counts.dueThisWeek}건.`,
  ].join(" ");
  return (
    <>
    <p className={styles.whoFor}>
      <span>
        <strong>글품 직원 작업실이에요.</strong> 블로그·상품 설명·광고 글 의뢰를 받아 쓰고 납품해요.
      </span>
      <Link href="/ai-content-agency/request" className={buttonClass("secondary")}>
        가게 글을 맡기러 왔어요
      </Link>
    </p>
    <div className={styles.headline}>
      <div>
        <h1 className={styles.headlineText}>
          {counts.late > 0 ? (
            <>
              지연 <mark data-tone="late">{counts.late}건</mark>
              {" · "}
            </>
          ) : null}
          {counts.dueToday > 0 ? (
            <>
              오늘 마감 <mark>{counts.dueToday}건</mark>
            </>
          ) : (
            "오늘 마감은 없어요"
          )}
          {" · "}
          검수 대기 <mark>{counts.awaitingReview}건</mark>
          {fixes.length > 0 ? (
            <>
              {" · "}
              수정 요청 <mark>{fixes.length}건</mark>
            </>
          ) : null}
        </h1>
        <p className={styles.subline}>
          <span className={styles.dateLine}>
            {longDate(today)} · {PLANS[plan].name} 요금제
          </span>
          {sub}
        </p>
      </div>
      <div className={styles.actions}>
        <Link href="/ai-content-agency/write" className={buttonClass("secondary")}>
          <PenLine size={18} aria-hidden="true" />
          의뢰 없이 시안 쓰기
        </Link>
      </div>
    </div>
    <FixRequests fixes={fixes} />
    </>
  );
}
