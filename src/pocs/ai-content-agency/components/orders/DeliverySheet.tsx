import Link from "next/link";
import { formatDate, formatNumber } from "@/core/format";
import { KIND_LABEL, composeCopy, countCharacters } from "../../domain/content";
import { longDate } from "../../domain/dates";
import { orderCode } from "../../domain/pipeline";
import { countOpenChecks, withoutWorkMarks } from "../../domain/templates";
import type { getOrderDetail } from "../../server/store/orders";
import { DraftBody } from "../drafts/DraftBody";
import draftStyles from "../drafts/drafts.module.css";
import { BannerProof } from "../proof/BannerProof";
import { CopyButton } from "../ui/CopyButton";
import { DownloadText } from "../ui/DownloadText";
import { Empty } from "../ui/PageHeader";
import { SampleMark } from "../ui/Tags";
import ui from "../ui/ui.module.css";
import { PrintButton } from "./PrintButton";
import styles from "./orders.module.css";

const BASE = "/ai-content-agency";

/** What the client receives: the delivered copy, ready to paste or print. */
export function DeliverySheet({ detail }: { detail: NonNullable<Awaited<ReturnType<typeof getOrderDetail>>> }) {
  const { order, drafts: orderDrafts } = detail;
  const delivered = orderDrafts.find((d) => d.id === order.deliveredDraftId);
  // The desk's [확인 필요] marks never reach a client; the sheet says what is still to come instead.
  const open = delivered ? countOpenChecks(delivered.body) : 0;
  const draft = delivered && { ...delivered, title: withoutWorkMarks(delivered.title) || order.topic, body: withoutWorkMarks(delivered.body) };

  // In the demo the operator opens this page from the order; a real client would get the link.
  const preview = (
    <p className={styles.previewNote}>
      <span>고객에게 보내는 화면이에요.</span>
      <Link href={`${BASE}/orders/${order.id}`}>작업실의 의뢰 {orderCode(order.number)}로 돌아가기</Link>
    </p>
  );

  if (order.status !== "delivered" || !draft) {
    return (
      <div className={styles.delivery}>
        {preview}
        <Empty title="아직 납품 전이에요.">
          <p>에디터 검수가 끝나면 이 주소에서 원고를 받아 볼 수 있어요.</p>
        </Empty>
      </div>
    );
  }

  const count = countCharacters(draft.body);
  return (
    <article className={styles.delivery}>
      {preview}
      <header className={styles.deliveryHead}>
        <h1 className={ui.pageTitle}>납품서</h1>
        <p className={styles.deliverySender}>
          {order.clientName} 담당자님, 의뢰하신 {KIND_LABEL[order.kind]} 원고를 글품 에디터가 검수해 보내 드려요.
        </p>
        <p className={styles.deliveryFacts}>
          <SampleMark />
          <span>의뢰 {orderCode(order.number)}</span>
          <span>마감 {longDate(order.dueDate)}</span>
          {order.deliveredAt ? <span>납품 {formatDate(order.deliveredAt, { dateStyle: "long" })}</span> : null}
          <span>
            {formatNumber(count.withSpaces)}자 · 원고지 {formatNumber(count.manuscriptPages, 1)}매
          </span>
        </p>
      </header>
      <BannerProof
        title={draft.title}
        kind={order.kind}
        keywords={order.keywords}
        byline={`${order.clientName} · ${KIND_LABEL[order.kind]}`}
        size="compact"
      />
      <div className={styles.deliveryActions}>
        <CopyButton text={composeCopy(draft.title, draft.body)} label="전체 복사" variant="primary" />
        <CopyButton text={draft.title} label="제목만 복사" />
        <CopyButton text={draft.body} label="본문만 복사" />
        <DownloadText title={draft.title} text={composeCopy(draft.title, draft.body)} />
        <PrintButton />
      </div>
      {open > 0 ? (
        <p className={styles.demoFact}>아직 확인하고 있는 내용 {open}곳은 글에서 빼 두었어요. 확인되면 담당 에디터가 채워서 다시 보내 드려요.</p>
      ) : null}
      <div className={draftStyles.document}>
        <DraftBody body={draft.body} />
      </div>
      <p className={ui.hint}>
        에디터 검수를 거친 v{draft.currentVersion} 원고예요. 고칠 곳이 있으면 담당 에디터에게 알려 주세요.
      </p>
    </article>
  );
}
