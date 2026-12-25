import { FileCheck2 } from "lucide-react";
import Link from "next/link";
import { formatDate, seoulDateKey } from "@/core/format";
import { CONTENT_KINDS, KIND_LABEL, industryLabel } from "../../domain/content";
import { longDate } from "../../domain/dates";
import { josa } from "../../domain/korean";
import { ADVANCE_LABEL, RETREAT_LABEL, nextStatus, openFix, orderCode, previousStatus } from "../../domain/pipeline";
import { PLANS } from "../../domain/plans";
import type { getOrder } from "../../server/queries";
import { Grommets } from "../shell/Grommets";
import { BackLink } from "../ui/BackLink";
import { buttonClass } from "../ui/buttons";
import { ClearSent } from "../ui/ClearSent";
import { DueSticker } from "../ui/DueSticker";
import { KindTag } from "../ui/Tags";
import ui from "../ui/ui.module.css";
import { DeliverPanel } from "./DeliverPanel";
import { DraftLines } from "./DraftLines";
import { EventLog } from "./EventLog";
import { FixNote } from "./FixRequests";
import { MoveButton } from "./MoveButton";
import { DeleteOrder, DraftFromOrder } from "./OrderActions";
import { OrderBriefPanel } from "./OrderBriefPanel";
import { PublishCase } from "./PublishCase";
import { SendBack } from "./SendBack";
import { StageSteps } from "./StageSteps";
import styles from "./orders.module.css";

const BASE = "/ai-content-agency";

/** One order at the desk: where it stands, what the client asked for, its drafts and the next step. */
export function OrderSheet({
  detail,
  aiMode,
  justReceived = false,
}: {
  detail: NonNullable<Awaited<ReturnType<typeof getOrder>>>;
  aiMode: "claude" | "template";
  /** The page a new request lands on. */
  justReceived?: boolean;
}) {
  const { order, events, drafts, publishedCase, plan, today } = detail;
  // A request keeps its own kind even if the plan no longer takes it; switching needs a plan that does.
  const allowedKinds = CONTENT_KINDS.filter((k) => k === order.kind || PLANS[plan].kinds.includes(k));
  const next = nextStatus(order.status);
  const deliveredDraft = drafts.find((d) => d.id === order.deliveredDraftId);
  const fix = order.status === "writing" ? openFix(events) : null;

  return (
    <>
      <BackLink href={`${BASE}/orders`}>의뢰 게시대</BackLink>
      {justReceived ? (
        <div className={styles.received} role="status">
          <ClearSent />
          <p>
            <strong>
              의뢰를 받았어요. {orderCode(order.number)} · {longDate(order.dueDate)}까지 납품
            </strong>
            <span>
              {order.status === "received"
                ? "이제 아래에서 ‘시안 쓰기’를 누르면 의뢰서 내용으로 첫 시안을 만들어요."
                : "의뢰는 게시대에 걸려 있어요."}{" "}
              체험판이라 실제로 다른 곳에 전달되지는 않아요.
            </span>
          </p>
          <Link href={`${BASE}/orders/${order.id}/receipt`} className={buttonClass("secondary")}>
            <FileCheck2 size={16} aria-hidden="true" />
            고객이 보는 접수 안내
          </Link>
        </div>
      ) : null}
      <div className={styles.sheetHead} data-stage={order.status}>
        <Grommets className={styles.sheetGrommets} />
        <div className={styles.sheetTitleRow}>
          <h1 className={ui.pageTitle}>{order.topic}</h1>
          <DueSticker
            dueDate={order.dueDate}
            today={today}
            status={order.status}
            deliveredOn={order.deliveredAt ? seoulDateKey(order.deliveredAt) : null}
          />
        </div>
        <div className={styles.sheetMeta}>
          <span>{orderCode(order.number)}</span>
          <KindTag kind={order.kind} />
          <span>
            <Link href={`${BASE}/clients?name=${encodeURIComponent(order.clientName)}`}>{order.clientName}</Link> ·{" "}
            {industryLabel(order.industry)}
          </span>
          <span>접수 {formatDate(order.createdAt, { month: "long", day: "numeric" })}</span>
        </div>
      </div>

      <StageSteps status={order.status} events={events} />

      <div className={styles.sheet}>
        <div>
          <OrderBriefPanel
            orderId={order.id}
            allowedKinds={allowedKinds}
            order={{
              clientName: order.clientName,
              industry: order.industry,
              contactName: order.contactName,
              contactEmail: order.contactEmail,
              kind: order.kind,
              topic: order.topic,
              brief: order.brief,
              keywords: order.keywords,
              tone: order.tone,
              length: order.length,
              dueDate: order.dueDate,
            }}
          />
          <section className={styles.panel} aria-labelledby="log-title">
            <h2 id="log-title" className={styles.panelTitle}>
              진행 기록
            </h2>
            <EventLog events={events} />
          </section>
        </div>

        <div className={styles.sheetSide}>
          <section className={styles.panel} aria-labelledby="progress-title">
            <div className={styles.panelHead}>
              <h2 id="progress-title" className={styles.panelTitle}>
                시안과 진행
              </h2>
            </div>
            {fix ? <FixNote fix={fix} /> : null}
            {order.status !== "delivered" ? (
              <DraftFromOrder orderId={order.id} hasDrafts={drafts.length > 0} aiMode={aiMode} />
            ) : null}
            {order.status === "review" ? (
              <DeliverPanel
                orderId={order.id}
                drafts={drafts}
                brief={{ kind: order.kind, keywords: order.keywords, length: order.length, request: order.brief }}
              />
            ) : (
              <DraftLines drafts={drafts} deliveredDraftId={order.deliveredDraftId} />
            )}
            <div className={styles.actionsRow}>
              {next && order.status !== "review" && order.status !== "delivered" ? (
                <MoveButton
                  orderId={order.id}
                  to={next}
                  label={
                    order.status === "received"
                      ? "시안 없이 작성중으로"
                      : fix
                        ? "다시 검수 요청"
                        : ADVANCE_LABEL[order.status]
                  }
                  size="regular"
                  // Writing a draft already starts the order; once there are drafts, 검수 요청 is the next step.
                  variant={order.status === "received" ? "quiet" : drafts.length > 0 ? "primary" : "secondary"}
                />
              ) : null}
              {order.status === "review" ? <SendBack orderId={order.id} /> : null}
              {order.status === "writing" || order.status === "delivered" ? (
                <MoveButton
                  orderId={order.id}
                  to={previousStatus(order.status)!}
                  label={RETREAT_LABEL[order.status]}
                  back
                  size="regular"
                />
              ) : null}
            </div>
          </section>

          {order.status === "delivered" && deliveredDraft ? (
            <section className={styles.panel} aria-labelledby="delivery-title">
              <div className={styles.panelHead}>
                <h2 id="delivery-title" className={styles.panelTitle}>
                  납품
                </h2>
                <Link href={`${BASE}/orders/${order.id}/delivery`} className={buttonClass("secondary", "small")}>
                  <FileCheck2 size={14} aria-hidden="true" />
                  고객용 납품서
                </Link>
              </div>
              <p>
                {order.deliveredAt ? `${formatDate(order.deliveredAt, { month: "long", day: "numeric" })}에 ` : ""}「
                <Link href={`${BASE}/drafts/${deliveredDraft.id}`}>{deliveredDraft.title}</Link>」{" "}
                {josa(`v${deliveredDraft.currentVersion}`, "을/를")} 넘겼어요.
              </p>
              {publishedCase ? (
                <p>
                  사례 게시판에 <Link href={`${BASE}/portfolio`}>「{publishedCase.title}」</Link>로 올라가 있어요.
                </p>
              ) : (
                <PublishCase
                  orderId={order.id}
                  defaultTitle={order.topic.slice(0, 60)}
                  defaultSummary={`${order.clientName}의 ${KIND_LABEL[order.kind]}를 시안과 에디터 검수로 납품했어요.`}
                />
              )}
            </section>
          ) : null}
        </div>
      </div>
      <div className={styles.dangerZone}>
        <span>의뢰를 지우면 진행 기록도 함께 사라져요.</span>
        <DeleteOrder orderId={order.id} />
      </div>
    </>
  );
}
