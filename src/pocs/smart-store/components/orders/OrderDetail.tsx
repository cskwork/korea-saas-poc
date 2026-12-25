import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft } from "lucide-react";
import { formatDate, formatKrw, formatNumber, formatTime } from "@/core/format";
import { categoryLabel } from "../../domain/categories";
import { ORDER_STATUS_LABEL, formatTrackingNumber, orderTimeline } from "../../domain/orders";
import type { OrderEntry } from "../../server/data/orders";
import { CopyButton } from "../ui/CopyButton";
import { MarginReceipt } from "../ui/MarginReceipt";
import { PageHead } from "../ui/PageHead";
import { Slip } from "../ui/Slip";
import { StatusChip } from "../ui/StatusChip";
import ui from "../ui/ui.module.css";
import { OrderActions } from "./OrderActions";
import styles from "./order-detail.module.css";
import { stepNote } from "./stepNote";

/** One order: what is left to do, what it earns, and how the product has been selling. */
export function OrderDetail({ order, siblings, now }: { order: OrderEntry; siblings: OrderEntry[]; now: Date }) {
  const { amounts } = order;
  const cancelled = order.status === "cancelled";
  return (
    <>
      <Link href="/smart-store/orders" className={styles.back}>
        <ChevronLeft size={16} strokeWidth={2} aria-hidden /> 주문
      </Link>
      <PageHead
        title={order.productName}
        lede={
          <span className={styles.lede}>
            <StatusChip kind={order.status} />
            {order.isTest ? <StatusChip kind="quiet">테스트</StatusChip> : null}
            <span className={ui.num}>주문번호 {order.orderNo}</span>
          </span>
        }
      />
      <div className={styles.layout}>
        <div className={styles.column}>
          <Slip title="처리 단계" titleId="steps-title" meta={cancelled ? undefined : stepNote(order, now)}>
            <ol className={styles.steps}>
              {orderTimeline(order).map((step) => (
                <li
                  key={step.status}
                  className={clsx(step.at && styles.reached, step.current && styles.current)}
                  aria-current={step.current ? "step" : undefined}
                >
                  <strong>{ORDER_STATUS_LABEL[step.status]}</strong>
                  {step.at ? (
                    <time dateTime={step.at.toISOString()}>
                      {formatDate(step.at, { month: "numeric", day: "numeric" })} {formatTime(step.at)}
                    </time>
                  ) : (
                    <span>{step.current ? "" : "아직"}</span>
                  )}
                </li>
              ))}
            </ol>
            {order.trackingNumber ? (
              <p className={styles.tracking}>
                <span>
                  {order.courier} <strong className={ui.num}>{formatTrackingNumber(order.trackingNumber)}</strong>
                </span>
                <CopyButton text={order.trackingNumber} done="송장번호를 복사했어요.">
                  송장번호 복사
                </CopyButton>
              </p>
            ) : null}
            <OrderActions id={order.id} status={order.status} orderNo={order.orderNo} />
          </Slip>

          <Slip title="주문 내용" titleId="who-title">
            <dl className={styles.facts}>
              <div>
                <dt>구매자</dt>
                <dd>{order.customerName}</dd>
              </div>
              <div>
                <dt>보낼 곳</dt>
                <dd>{order.region}</dd>
              </div>
              <div>
                <dt>수량</dt>
                <dd>{formatNumber(order.quantity)}개</dd>
              </div>
              <div>
                <dt>카테고리</dt>
                <dd>{categoryLabel(order.category)}</dd>
              </div>
              <div>
                <dt>등록 상품</dt>
                <dd>
                  {order.listingId ? (
                    <Link href={`/smart-store/listings/${order.listingId}`}>가격과 상품명 보기</Link>
                  ) : (
                    "삭제한 상품"
                  )}
                </dd>
              </div>
            </dl>
          </Slip>
        </div>

        <div className={styles.column}>
          <Slip title={cancelled ? "취소 전 금액" : "이 주문으로 남는 돈"} titleId="money-title">
            <MarginReceipt
              priceLabel={
                order.quantity > 1
                  ? `상품 금액 ${formatNumber(order.unitPrice)}원 × ${formatNumber(order.quantity)}`
                  : "상품 금액"
              }
              margin={{
                price: amounts.revenue,
                cost: amounts.cost,
                shipping: amounts.shipping,
                feeRateBp: order.feeRateBp,
                fee: amounts.fee,
                profit: amounts.profit,
                marginRate: amounts.revenue > 0 ? amounts.profit / amounts.revenue : 0,
              }}
            />
            <p className={styles.note}>
              {cancelled
                ? "취소한 주문은 매출과 남는 돈에 넣지 않아요."
                : "가격은 주문 받은 때의 값이에요. 지금 판매가를 바꿔도 이 주문은 그대로예요."}
            </p>
          </Slip>
          <Slip title="같은 상품의 다른 주문" titleId="siblings-title" meta="최근 5건" flush>
            {siblings.length === 0 ? (
              <p className={styles.none}>이 상품은 이번이 첫 주문이에요.</p>
            ) : (
              <ul className={styles.siblings}>
                {siblings.map((sibling) => (
                  <li key={sibling.id}>
                    <Link href={`/smart-store/orders/${sibling.id}`}>
                      <time dateTime={sibling.orderedAt.toISOString()}>
                        {formatDate(sibling.orderedAt, { month: "numeric", day: "numeric" })}
                      </time>
                      <span>
                        {sibling.customerName} · {formatNumber(sibling.quantity)}개
                      </span>
                      <strong>{formatKrw(sibling.amounts.revenue)}</strong>
                      <StatusChip kind={sibling.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Slip>
        </div>
      </div>
    </>
  );
}
