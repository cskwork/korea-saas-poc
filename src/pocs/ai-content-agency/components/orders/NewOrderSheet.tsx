import Link from "next/link";
import type { ActionState } from "@/core/actions";
import type { OrderRow } from "../../db/schema";
import { KIND_LABEL } from "../../domain/content";
import { addBusinessDays } from "../../domain/dates";
import { orderCode } from "../../domain/pipeline";
import { PLANS, type PlanId } from "../../domain/plans";
import { OrderForm } from "./OrderForm";
import styles from "./orders.module.css";

const BASE = "/ai-content-agency";

/** The request form with what the plan still takes. A repeat request starts from the client's last one. */
export function NewOrderSheet({
  action,
  plan: planId,
  used,
  today,
  template,
  via = "desk",
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  plan: PlanId;
  used: number;
  today: string;
  template: OrderRow | null;
  via?: "client" | "desk";
}) {
  const plan = PLANS[planId];
  const left = plan.monthlyQuota === null ? null : Math.max(0, plan.monthlyQuota - used);
  // A plan change since then can rule the old kind out.
  const kind = template && plan.kinds.includes(template.kind) ? template.kind : "blog";
  const client = via === "client";
  return (
    <div className={client ? undefined : styles.requestLayout}>
      {/* The fields keep what was typed, so another starting point needs a fresh form. */}
      <OrderForm
        key={template?.id ?? "blank"}
        action={action}
        minDate={today}
        allowedKinds={plan.kinds}
        via={via}
        keepAs={`${via}:${template?.id ?? "blank"}`}
        submitLabel={client ? "글 맡기기" : "의뢰서 접수"}
        defaults={{
          clientName: template?.clientName ?? "",
          industry: template?.industry ?? "",
          contactName: template?.contactName ?? "",
          contactEmail: template?.contactEmail ?? "",
          kind,
          topic: "",
          brief: "",
          keywords: template?.keywords ?? [],
          tone: template?.tone ?? "friendly",
          length: template?.length ?? "medium",
          dueDate: addBusinessDays(today, 3),
        }}
      />
      {client ? null : <aside className={styles.aside} aria-label="접수 안내">
        <div className={`${styles.asideBox} ${styles.asideClient}`}>
          <strong>가게 사장님이신가요?</strong>
          <span>직접 맡기실 때는 쉬운 말로 된 화면이 따로 있어요.</span>
          <Link href={`${BASE}/request`}>글 맡기기 화면으로</Link>
        </div>
        {template ? (
          <div className={styles.asideBox}>
            <strong>{template.clientName}의 지난 의뢰에서 시작해요</strong>
            <span>
              {orderCode(template.number)} 「{template.topic}」의 고객 정보, 유형, 키워드, 말투, 분량을 채워 뒀어요. 주제와
              상세 요청만 새로 적어 주세요.
            </span>
          </div>
        ) : null}
        <div className={styles.asideBox}>
          <strong>{plan.name} 요금제</strong>
          <span>
            {left === null
              ? `이번 달 ${used}건 접수 · 건수 제한 없음`
              : `이번 달 ${used}건 접수 · ${left}건 더 받을 수 있어요`}
          </span>
          <span>받는 유형: {plan.kinds.map((k) => KIND_LABEL[k]).join(", ")}</span>
          <Link href={`${BASE}/pricing`}>요금제 보기</Link>
        </div>
        <div className={styles.asideBox}>
          <strong>접수 뒤에는</strong>
          <span>
            의뢰는 접수 → 작성중 → 검수 → 납품완료 순서로 옮겨져요. 의뢰 화면에서 ‘시안 쓰기’를 누르면 첫 시안이
            만들어지고, 에디터가 검수한 원고만 납품돼요.
          </span>
        </div>
      </aside>}
    </div>
  );
}
