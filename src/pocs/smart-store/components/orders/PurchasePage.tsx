import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft } from "lucide-react";
import { formatMonthDay, formatNumber } from "@/core/format";
import { buildPurchaseSheets, type PurchaseOrder } from "../../domain/purchase";
import { EmptyState } from "../ui/EmptyState";
import { PageHead } from "../ui/PageHead";
import { Slip } from "../ui/Slip";
import ui from "../ui/ui.module.css";
import { PurchaseSheetSlip } from "./PurchaseSheetSlip";
import { TrackingImport } from "./TrackingImport";
import styles from "./purchase.module.css";

interface Props {
  toPlace: PurchaseOrder[];
  toShip: PurchaseOrder[];
  now: Date;
}

/** The two bulk jobs of a consignment day: place one order per wholesaler, then enter the parcels they sent. */
export function PurchasePage({ toPlace, toShip, now }: Props) {
  const sheets = buildPurchaseSheets(toPlace);
  const total = sheets.reduce((sum, sheet) => sum + sheet.total, 0);
  return (
    <>
      <Link href="/smart-store/orders" className={styles.back}>
        <ChevronLeft size={16} strokeWidth={2} aria-hidden /> 주문
      </Link>
      <PageHead
        title="발주서와 송장"
        lede="신규주문을 도매처별로 모아 한 번에 발주하고, 도매처가 보낸 송장도 한 번에 넣어요. 모든 주문은 샘플이에요."
      />

      <section aria-labelledby="place-title">
        <div className={styles.stepHead}>
          <h2 className={styles.stepTitle} id="place-title">
            발주할 주문 <span className={ui.num}>{formatNumber(toPlace.length)}건</span>
          </h2>
          {sheets.length > 0 ? (
            <p className={styles.stepNote}>
              도매처에 낼 돈은 모두 <strong className={ui.num}>{formatNumber(total)}원</strong>이에요.
            </p>
          ) : null}
        </div>
        {sheets.length > 0 ? (
          <div className={styles.sheets}>
            {sheets.map((sheet) => (
              <PurchaseSheetSlip key={sheet.supplier ?? "none"} sheet={sheet} dateLabel={formatMonthDay(now)} />
            ))}
          </div>
        ) : (
          <Slip flush>
            <EmptyState
              title="발주할 주문이 없어요."
              action={
                <Link href="/smart-store/orders" className={clsx(ui.btn, ui.btnSm)}>
                  주문 화면으로
                </Link>
              }
            >
              새 주문이 들어오면 도매처별 발주서가 여기에 만들어져요. 주문 화면에서 테스트 주문을 넣어 볼 수 있어요.
            </EmptyState>
          </Slip>
        )}
      </section>

      <section aria-labelledby="ship-title">
        <div className={styles.stepHead}>
          <h2 className={styles.stepTitle} id="ship-title">
            송장을 기다리는 주문 <span className={ui.num}>{formatNumber(toShip.length)}건</span>
          </h2>
        </div>
        <TrackingImport orders={toShip} />
      </section>
    </>
  );
}
