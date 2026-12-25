"use client";

import Link from "next/link";
import clsx from "clsx";
import { Calculator } from "lucide-react";
import { formatNumber } from "@/core/format";
import type { CatalogEntry } from "../../server/data/catalog";
import { ListItemButton } from "../listings/ListItemButton";
import { parseWon, usePriceDraft } from "../listings/usePriceDraft";
import { HangTag } from "../ui/HangTag";
import { Slip } from "../ui/Slip";
import { StatusChip } from "../ui/StatusChip";
import ui from "../ui/ui.module.css";
import styles from "./detail.module.css";
import { PriceTester } from "./PriceTester";

/** One price for the whole decision: the tag, the receipt and the button that lists at it. */
export function PriceAndList({ entry, breakEven, writer }: { entry: CatalogEntry; breakEven: number; writer: "claude" | "template" }) {
  const { margin } = entry;
  const draft = usePriceDraft({ price: margin.price, cost: margin.cost, shipping: margin.shipping }, entry.category);
  const negative = draft.values.price.trim().startsWith("-");
  const price = negative ? 0 : parseWon(draft.values.price);
  const suggested = price === entry.suggestedPrice;
  const calculatorHref = `/smart-store/calculator?${new URLSearchParams({
    category: entry.category,
    cost: String(entry.wholesalePrice),
    price: String(price || entry.suggestedPrice),
    shipping: String(entry.shippingCost),
    label: entry.name.slice(0, 40),
  })}`;
  const listButton = (
    <ListItemButton
      catalogItemId={entry.id}
      price={price}
      label={price > 0 ? `${formatNumber(price)}원으로 등록` : "판매가를 넣어 주세요"}
      disabled={price < 100}
      block
    />
  );

  return (
    <>
      <div className={styles.tagColumn}>
        <HangTag
          margin={negative ? { ...draft.margin, price: 0 } : draft.margin}
          caption={suggested ? "권장 판매가" : "내가 정한 판매가"}
          size="lg"
          animate={draft.touched}
        />
        <div className={styles.cta}>
          {entry.listing ? (
            <Link href={`/smart-store/listings/${entry.listing.id}`} className={clsx(ui.btn, ui.btnBlock)}>
              <StatusChip kind={entry.listing.status}>{entry.listing.status === "selling" ? "판매중" : "판매 안 함"}</StatusChip> 등록한 상품 보기
            </Link>
          ) : (
            listButton
          )}
          <Link href={calculatorHref} className={clsx(ui.btn, ui.btnGhost, ui.btnBlock)}>
            <Calculator size={16} strokeWidth={2} aria-hidden /> 한 달 이익까지 계산
          </Link>
          {entry.listing ? null : (
            <p className={styles.ctaNote}>
              {writer === "claude" ? "Claude가" : "기본 양식이"} 상품명·상세설명·키워드를 채워요. 도매처에서 확인할 빈칸을
              다 채운 뒤에 판매가 시작돼요.
            </p>
          )}
        </div>
      </div>

      <Slip title="남는 돈 계산" titleId="receipt-title">
        <PriceTester suggested={margin} breakEven={breakEven} draft={draft} listed={entry.listing !== null} />
        {entry.listing ? null : <div className={styles.ctaAgain}>{listButton}</div>}
      </Slip>
    </>
  );
}
