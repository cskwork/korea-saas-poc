import { CircleCheck, FileCheck2 } from "lucide-react";
import Link from "next/link";
import { KIND_LABEL } from "../../domain/content";
import { longDate } from "../../domain/dates";
import { orderCode } from "../../domain/pipeline";
import type { getOrderDetail } from "../../server/store/orders";
import { buttonClass } from "../ui/buttons";
import { CopyAddress } from "../ui/CopyButton";
import { ClearSent } from "../ui/ClearSent";
import ui from "../ui/ui.module.css";
import { AddContact } from "./AddContact";
import styles from "./orders.module.css";

const BASE = "/ai-content-agency";

/** What a client sees after sending a request: that it arrived, what happens next and when. */
export function ReceiptSheet({ detail }: { detail: NonNullable<Awaited<ReturnType<typeof getOrderDetail>>> }) {
  const { order } = detail;
  const delivered = order.status === "delivered";
  return (
    <article className={styles.delivery}>
      <ClearSent />
      <header className={styles.receiptHead}>
        <CircleCheck size={40} aria-hidden="true" />
        <div>
          <h1 className={ui.pageTitle}>{delivered ? "글이 완성됐어요" : "의뢰를 받았어요"}</h1>
          <p className={styles.deliverySender}>
            {delivered ? (
              <>맡기신 {KIND_LABEL[order.kind]} 글을 아래에서 받아 보세요.</>
            ) : (
              <>
                <strong>{longDate(order.dueDate)}</strong>까지 완성된 글을 보내 드려요.{" "}
                {order.contactEmail ? "지금은 더 하실 일이 없어요." : "연락처만 아래에 남겨 주세요."}
              </>
            )}
          </p>
        </div>
      </header>
      {delivered ? (
        <Link href={`${BASE}/orders/${order.id}/delivery`} className={buttonClass("primary")}>
          <FileCheck2 size={18} aria-hidden="true" />
          완성된 글 보기
        </Link>
      ) : (
        <ol className={styles.receiptSteps}>
          <li data-state="done">
            <strong>접수</strong>
            <span>접수 번호는 {orderCode(order.number)}이에요.</span>
          </li>
          <li data-state={order.status === "received" ? "next" : "done"}>
            <strong>글쓰기</strong>
            <span>
              에디터가 적어 주신 내용으로 글을 써요.{" "}
              {order.contactEmail
                ? `더 알아야 할 것이 있으면 남겨 주신 연락처(${order.contactEmail})로 여쭤봐요.`
                : "더 알아야 할 것이 있으면 여쭤봐야 하는데, 아직 연락처가 없어요."}
            </span>
            {order.contactEmail ? null : <AddContact orderId={order.id} />}
          </li>
          <li>
            <strong>검수하고 보내 드리기</strong>
            <span>
              {longDate(order.dueDate)}까지 이 화면에서 완성된 글을 받아 보실 수 있어요. 다시 오실 때는 ‘글 맡기기’ 화면의 ‘맡기신
              글’을 누르거나, 이 주소를 적어 두세요.
            </span>
            <div className={styles.receiptAction}>
              <CopyAddress />
            </div>
          </li>
        </ol>
      )}
      <p className={styles.demoFact}>
        체험판이에요. 의뢰는 이 브라우저에만 저장되고, 실제 에디터에게 전달되거나 연락이 가지는 않아요.
      </p>
      <section className={styles.panel} aria-labelledby="receipt-title">
        <h2 id="receipt-title" className={styles.panelTitle}>
          맡기신 내용
        </h2>
        <dl className={styles.facts}>
          <dt>가게</dt>
          <dd>{order.clientName}</dd>
          <dt>글 종류</dt>
          <dd>{KIND_LABEL[order.kind]}</dd>
          <dt>주제</dt>
          <dd>{order.topic}</dd>
          {order.brief ? (
            <>
              <dt>넣을 내용</dt>
              <dd className={styles.briefText}>{order.brief}</dd>
            </>
          ) : null}
        </dl>
      </section>
      <div className={styles.actionsRow}>
        <Link href={`${BASE}/request`} className={buttonClass("secondary")}>
          다른 글도 맡기기
        </Link>
        <Link href={`${BASE}/orders/${order.id}`} className={buttonClass("quiet")}>
          직원 작업실에서 이 의뢰 보기
        </Link>
      </div>
    </article>
  );
}
