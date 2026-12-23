"use client";

import clsx from "clsx";
import { ClipboardCheck, Copy, Download } from "lucide-react";
import { formatNumber } from "@/core/format";
import { purchaseCsv, purchaseSheetText, type PurchaseSheet } from "../../domain/purchase";
import { confirmPurchase } from "../../server/actions";
import { ActionButton } from "../ui/ActionButton";
import { Slip } from "../ui/Slip";
import { useToast } from "../ui/Toast";
import ui from "../ui/ui.module.css";
import { downloadCsv } from "./download";
import styles from "./purchase.module.css";

/** One wholesaler's 발주서 as a 장끼: what to buy, what it costs, and the button that marks it placed. */
export function PurchaseSheetSlip({ sheet, dateLabel }: { sheet: PurchaseSheet; dateLabel: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(purchaseSheetText(sheet, dateLabel));
      toast(`${sheet.label} 발주서를 복사했어요.`);
    } catch {
      toast("복사하지 못했어요. CSV로 받아 주세요.", "error");
    }
  };

  return (
    <Slip
      title={sheet.label}
      titleId={`sheet-${sheet.supplier ?? "none"}`}
      meta={`주문 ${formatNumber(sheet.orders.length)}건 · 상품 ${formatNumber(sheet.quantity)}개`}
      flush
      className={styles.sheet}
    >
      <ol className={styles.lines}>
        {sheet.lines.map((line) => (
          <li key={line.key} className={styles.line}>
            <div className={styles.lineMain}>
              <p className={styles.lineName}>{line.itemName}</p>
              <p className={styles.lineMeta}>
                {line.itemCode ? `${line.itemCode} · ` : ""}
                {formatNumber(line.unitCost)}원 · 주문 {formatNumber(line.orderCount)}건
              </p>
            </div>
            <span className={styles.lineQuantity}>{formatNumber(line.quantity)}개</span>
            <span className={styles.lineCost}>{formatNumber(line.cost)}원</span>
          </li>
        ))}
      </ol>
      <dl className={styles.totals}>
        <div>
          <dt>상품 금액</dt>
          <dd>{formatNumber(sheet.goodsCost)}원</dd>
        </div>
        <div>
          <dt>배송비</dt>
          <dd>{sheet.shippingCost > 0 ? `${formatNumber(sheet.shippingCost)}원` : "도매처 무료"}</dd>
        </div>
        <div className={styles.total}>
          <dt>낼 돈</dt>
          <dd>{formatNumber(sheet.total)}원</dd>
        </div>
      </dl>
      <div className={styles.sheetActions}>
        <button type="button" className={clsx(ui.btn, ui.btnSm)} onClick={copy}>
          <Copy size={14} strokeWidth={2} aria-hidden /> 발주서 복사
        </button>
        <button
          type="button"
          className={clsx(ui.btn, ui.btnSm)}
          onClick={() => downloadCsv(`발주서-${sheet.label}.csv`, purchaseCsv(sheet.orders))}
        >
          <Download size={14} strokeWidth={2} aria-hidden /> CSV 받기
        </button>
        <ActionButton
          action={confirmPurchase}
          input={{ ids: sheet.orders.map((order) => order.id) }}
          className={clsx(ui.btn, ui.btnPop, styles.place)}
          confirm={{
            title: `${sheet.label}에 발주했나요?`,
            text: `주문 ${formatNumber(sheet.orders.length)}건을 발주확인으로 바꿔요. 이 화면이 도매처에 대신 주문하지는 않아요.`,
            confirmLabel: "발주했어요",
          }}
        >
          <ClipboardCheck size={16} strokeWidth={2} aria-hidden /> {formatNumber(sheet.orders.length)}건 발주 확인
        </ActionButton>
      </div>
    </Slip>
  );
}
