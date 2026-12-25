import Link from "next/link";
import { formatDate, formatTime } from "@/core/format";
import { KIND_LABEL } from "../../domain/content";
import { josa } from "../../domain/korean";
import { orderCode } from "../../domain/pipeline";
import type { getDraftDetail } from "../../server/store/drafts";
import type { listOpenOrders } from "../../server/store/orders";
import { BannerProof } from "../proof/BannerProof";
import { BackLink } from "../ui/BackLink";
import { KindTag, SOURCE_LABEL, SourceTag } from "../ui/Tags";
import { DraftBody } from "./DraftBody";
import { DeleteDraft, LinkOrder, RestoreVersion } from "./DraftSideActions";
import { DraftWorkbench } from "./DraftWorkbench";
import { LiveCount, LiveDraft, LiveReview } from "./LiveDraft";
import { VersionCompare } from "./VersionCompare";
import { VersionList } from "./VersionList";
import styles from "./drafts.module.css";

const BASE = "/ai-content-agency";

export type DraftDetail = NonNullable<Awaited<ReturnType<typeof getDraftDetail>>> & {
  openOrders: Awaited<ReturnType<typeof listOpenOrders>>;
};

/** One draft: the proof and copy, its checks, versions and request. */
export function DraftSheet({
  detail,
  query,
}: {
  detail: DraftDetail;
  query: Record<string, string | string[] | undefined>;
}) {
  const { draft, versions, order, openOrders, fix } = detail;
  const requested = Number(query.v);
  const preview = versions.find((v) => v.version === requested && v.version !== draft.currentVersion) ?? null;
  const shown = preview ?? { title: draft.title, body: draft.body, version: draft.currentVersion };
  const previous = versions.find((v) => v.version === shown.version - 1) ?? null;
  const comparing = query.compare === "1" && previous !== null;
  const meta = (
    <div className={styles.meta}>
      <KindTag kind={draft.kind} />
      <span>주제: {draft.topic}</span>
      {order ? (
        <Link href={`${BASE}/orders/${order.id}`}>
          {orderCode(order.number)} {order.clientName}
        </Link>
      ) : null}
      <SourceTag source={draft.source} />
      <span>
        v{draft.currentVersion} · {formatDate(draft.updatedAt, { month: "long", day: "numeric" })}{" "}
        {formatTime(draft.updatedAt)} 수정
      </span>
    </div>
  );
  // The copy a client received stays as delivered until the order goes back to 검수.
  const deliveredIn =
    order && order.status === "delivered" && order.deliveredDraftId === draft.id
      ? { id: order.id, code: orderCode(order.number) }
      : null;
  const byline = `${order ? order.clientName : "의뢰 없이 쓴 원고"} · ${KIND_LABEL[draft.kind]} 시안 v${shown.version}`;

  return (
    <>
      <BackLink href={`${BASE}/drafts`}>원고함</BackLink>
      <LiveDraft
        draftId={draft.id}
        title={draft.title}
        body={draft.body}
        version={draft.currentVersion}
        editable={!preview && !comparing && !deliveredIn}
        startEditing={query.edit === "1"}
      >
      <div className={styles.workspace}>
        <div>
          {comparing ? (
            <>
              <BannerProof
                title={shown.title}
                kind={draft.kind}
                keywords={draft.keywords}
                byline={byline}
                headingLevel={1}
              />
              {meta}
              <VersionCompare draftId={draft.id} before={previous} after={shown} current={draft.currentVersion} />
            </>
          ) : preview ? (
            <>
              <div className={styles.previewBar} role="status">
                <span>
                  예전 버전 {josa(`v${preview.version}`, "을/를")} 보는 중 ·{" "}
                  {preview.note || SOURCE_LABEL[preview.source]}
                </span>
                <span className={styles.formActions}>
                  {deliveredIn ? null : <RestoreVersion draftId={draft.id} version={preview.version} />}
                  <Link href={`${BASE}/drafts/${draft.id}`}>지금 버전으로</Link>
                </span>
              </div>
              <BannerProof
                title={preview.title}
                kind={draft.kind}
                keywords={draft.keywords}
                byline={byline}
                headingLevel={1}
              />
              {meta}
              <div className={`${styles.document} ${styles.previewDocument}`}>
                <DraftBody body={preview.body} />
              </div>
            </>
          ) : (
            <DraftWorkbench
              meta={meta}
              fresh={query.fresh === "1"}
              deliveredIn={deliveredIn}
              fix={fix}
              order={
                order
                  ? {
                      id: order.id,
                      status: order.status,
                      topic: order.topic,
                      brief: order.brief,
                      keywords: order.keywords,
                      dueDate: order.dueDate,
                    }
                  : null
              }
              draft={{
                id: draft.id,
                kind: draft.kind,
                title: draft.title,
                body: draft.body,
                keywords: draft.keywords,
                tone: draft.tone,
                length: draft.length,
                version: draft.currentVersion,
                source: draft.source,
                byline,
              }}
            />
          )}
        </div>

        <aside className={styles.side} aria-label="원고 정보">
          <LiveReview
            title={shown.title}
            body={shown.body}
            kind={draft.kind}
            keywords={draft.keywords}
            length={draft.length}
            request={order?.brief}
            version={shown.version}
          />
          <section className={styles.sidePanel} aria-labelledby="count-title">
            <h2 id="count-title" className={styles.sideTitle}>
              글자수{preview ? ` (v${preview.version})` : ""}
            </h2>
            <LiveCount body={shown.body} kind={draft.kind} length={draft.length} />
          </section>
          <section className={styles.sidePanel} aria-labelledby="versions-title">
            <h2 id="versions-title" className={styles.sideTitle}>
              버전 기록 {versions.length}개
            </h2>
            <VersionList draftId={draft.id} versions={versions} current={draft.currentVersion} viewing={shown.version} comparing={comparing} />
          </section>
          <section className={styles.sidePanel} aria-labelledby="link-title">
            <h2 id="link-title" className={styles.sideTitle}>
              의뢰
            </h2>
            {deliveredIn && order ? (
              <p className={styles.sideNote}>
                <Link href={`${BASE}/orders/${order.id}`}>
                  {deliveredIn.code} {order.clientName} · {order.topic}
                </Link>
                에 납품한 원고라 연결을 바꾸거나 지울 수 없어요.
              </p>
            ) : (
              <LinkOrder
                draftId={draft.id}
                orderId={draft.orderId}
                orders={openOrders}
                linked={
                  order ? { id: order.id, number: order.number, clientName: order.clientName, topic: order.topic } : null
                }
              />
            )}
          </section>
          {deliveredIn ? null : <DeleteDraft draftId={draft.id} />}
        </aside>
      </div>
      </LiveDraft>
    </>
  );
}
