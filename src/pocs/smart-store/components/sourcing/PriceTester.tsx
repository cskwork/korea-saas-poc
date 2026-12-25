"use client";

import clsx from "clsx";
import { formatNumber, formatPercent } from "@/core/format";
import { computeMargin, priceForTargetMargin, type MarginBreakdown } from "../../domain/margin";
import { parseWon, type usePriceDraft } from "../listings/usePriceDraft";
import { InputField } from "../ui/Field";
import { MarginReceipt } from "../ui/MarginReceipt";
import styles from "./detail.module.css";

const TARGETS = [0.2, 0.3, 0.4];

/** Choose a sale price before listing: the receipt follows, and target margins are one tap away. */
export function PriceTester({
  suggested,
  breakEven,
  draft,
  listed,
}: {
  suggested: MarginBreakdown;
  breakEven: number;
  draft: ReturnType<typeof usePriceDraft>;
  /** Already in the store: its price is changed on the listing, not here. */
  listed: boolean;
}) {
  const { price, cost, shipping, feeRateBp } = suggested;
  const negative = draft.values.price.trim().startsWith("-");
  const now = negative ? 0 : parseWon(draft.values.price);
  const choices = [
    { label: "권장", price },
    { label: "손익분기", price: breakEven },
    ...TARGETS.flatMap((target) => {
      const reach = priceForTargetMargin(cost, shipping, feeRateBp, target);
      return reach ? [{ label: `마진 ${formatPercent(target, 0)}`, price: reach }] : [];
    }),
  ];
  return (
    <>
      <InputField
        id="try-price"
        label="판매가를 바꿔 보기 (원)"
        type="number"
        min={0}
        step={100}
        numeric
        value={draft.values.price}
        errors={negative ? ["판매가는 0원보다 커야 해요."] : undefined}
        onChange={(event) => draft.set("price")(event.target.value)}
        hint={listed ? "여기서는 계산만 해요. 판매가는 등록한 상품 화면에서 바꿔요." : "고른 가격 그대로 등록돼요. 등록한 뒤에도 바꿀 수 있어요."}
      />
      <ul className={styles.choices}>
        {choices.map((choice) => (
          <li key={choice.label}>
            <button
              type="button"
              className={clsx(styles.choice, now === choice.price && styles.choiceOn)}
              aria-pressed={now === choice.price}
              onClick={() => draft.set("price")(String(choice.price))}
            >
              <span>{choice.label}</span>
              <strong>{formatNumber(choice.price)}</strong>
              <span>
                {computeMargin({ price: choice.price, cost, shipping, feeRateBp }).profit > 0 ? "+" : ""}
                {formatNumber(computeMargin({ price: choice.price, cost, shipping, feeRateBp }).profit)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        <MarginReceipt margin={negative ? { ...draft.margin, price: 0 } : draft.margin} />
      </div>
    </>
  );
}
