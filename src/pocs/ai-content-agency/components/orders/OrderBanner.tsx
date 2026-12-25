import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { seoulDateKey } from "@/core/format";
import { industryLabel } from "../../domain/content";
import { ADVANCE_LABEL, nextStatus, orderCode } from "../../domain/pipeline";
import type { OrderListItem } from "../../server/store/orders";
import { Grommets } from "../shell/Grommets";
import { DueSticker } from "../ui/DueSticker";
import { KindTag } from "../ui/Tags";
import { buttonClass } from "../ui/buttons";
import { MoveButton } from "./MoveButton";
import styles from "./orders.module.css";

/** One order hung on the stand: topic in banner lettering, its 게시기간 sticker, the next move. */
export function OrderBanner({ order, today }: { order: OrderListItem; today: string }) {
  const next = nextStatus(order.status);
  return (
    <article className={styles.banner} data-stage={order.status} aria-labelledby={`order-${order.id}`}>
      <Grommets className={styles.grommets} />
      <div className={styles.bannerTop}>
        <div className={styles.bannerMeta}>
          <span>{orderCode(order.number)}</span>
          <KindTag kind={order.kind} short />
        </div>
        <DueSticker
          dueDate={order.dueDate}
          today={today}
          status={order.status}
          deliveredOn={order.deliveredAt ? seoulDateKey(order.deliveredAt) : null}
        />
      </div>
      <h3 id={`order-${order.id}`} className={styles.bannerTopic}>
        <Link href={`/ai-content-agency/orders/${order.id}`}>{order.topic}</Link>
      </h3>
      <p className={styles.bannerClient}>
        {order.clientName} · {industryLabel(order.industry)}
      </p>
      {order.fix ? (
        <p className={styles.bannerFix}>
          <strong>수정 요청</strong> {order.fix}
        </p>
      ) : null}
      <div className={styles.bannerFoot}>
        <span>{order.draftCount > 0 ? `시안 ${order.draftCount}개` : "시안 없음"}</span>
        {order.status === "review" ? (
          // Delivering means choosing which draft the client gets, so it happens on the order sheet.
          <Link href={`/ai-content-agency/orders/${order.id}#deliver`} className={buttonClass("primary", "small")}>
            <ArrowRight size={14} aria-hidden="true" />
            {ADVANCE_LABEL.review}
          </Link>
        ) : next && order.status !== "delivered" ? (
          <MoveButton orderId={order.id} to={next} label={order.fix ? "다시 검수 요청" : ADVANCE_LABEL[order.status]} variant={order.status === "received" ? "secondary" : "primary"} />
        ) : null}
      </div>
    </article>
  );
}
