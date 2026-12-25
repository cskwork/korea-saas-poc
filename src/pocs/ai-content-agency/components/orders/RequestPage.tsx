import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { KIND_HINT, KIND_LABEL } from "../../domain/content";
import { longDate } from "../../domain/dates";
import { orderCode } from "../../domain/pipeline";
import { PLAN_IDS, PLANS, planPriceLabel } from "../../domain/plans";
import type { listClientRequests } from "../../server/store/orders";
import ui from "../ui/ui.module.css";
import { NewOrderSheet } from "./NewOrderSheet";
import styles from "./orders.module.css";

/** 글 맡기기: what a shop owner needs to know, then the same request form in their words. */
export function RequestPage({
  requests,
  ...props
}: Omit<React.ComponentProps<typeof NewOrderSheet>, "via" | "template"> & { requests: Awaited<ReturnType<typeof listClientRequests>> }) {
  return (
    <div className={styles.request}>
      <header className={styles.requestHead}>
        <h1 className={ui.pageTitle}>가게 글, 대신 써 드려요</h1>
        <p className={ui.pageLead}>
          블로그 글, 상품 설명, 광고 문구를 맡아요. 아래 질문에 아는 만큼만 답해 주세요. 에디터가 다듬어 정한 날까지 보내
          드려요.
        </p>
        <ol className={styles.requestSteps}>
          <li>
            <strong>질문에 답하기</strong>
            <span>아는 만큼만 적어요</span>
          </li>
          <li>
            <strong>에디터가 쓰고 검수</strong>
            <span>모르는 건 여쭤봐요</span>
          </li>
          <li>
            <strong>정한 날에 글 받기</strong>
            <span>복사해서 바로 올려요</span>
          </li>
        </ol>
      </header>
      {requests.length > 0 ? (
        <section className={styles.sentRequests} aria-labelledby="sent-title">
          <h2 id="sent-title" className={styles.panelTitle}>
            맡기신 글
          </h2>
          <ul role="list">
            {requests.map((request) => (
              <li key={request.id}>
                <Link href={`/ai-content-agency/orders/${request.id}/receipt`}>
                  <strong>{request.topic}</strong>
                  <span>
                    {orderCode(request.number)} · {request.clientName} ·{" "}
                    {request.status === "delivered" ? "글이 완성됐어요" : `${longDate(request.dueDate)}까지 보내 드려요`}
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <NewOrderSheet {...props} via="client" template={null} />
      <section className={styles.prices} aria-labelledby="price-title">
        <h2 id="price-title" className={styles.panelTitle}>
          얼마인가요?
        </h2>
        <dl>
          {PLAN_IDS.map((id) => {
            const plan = PLANS[id];
            return (
              <div key={id}>
                <dt>{plan.name}</dt>
                <dd>
                  <strong>{plan.priceWon === null ? planPriceLabel(plan) : `월 ${planPriceLabel(plan)}`}</strong>
                  <span>
                    {plan.monthlyQuota === null ? "건수 제한 없음" : `한 달 ${plan.monthlyQuota}건까지`} ·{" "}
                    {plan.kinds.map((kind) => KIND_LABEL[kind]).join(", ")}
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
        <p className={ui.hint}>
          블로그 포스트는 {KIND_HINT.blog}이에요. 체험판이라 결제는 이뤄지지 않고, 적은 내용은 이 브라우저에만 남아요.
        </p>
      </section>
    </div>
  );
}
