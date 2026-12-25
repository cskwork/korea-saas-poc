"use client";

import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import { formatKrw, formatNumber } from "@/core/format";
import { RANKINGS, rankSellers, type Ranking, type Seller } from "../../domain/analytics";
import { EmptyState } from "../ui/EmptyState";
import { Slip } from "../ui/Slip";
import ui from "../ui/ui.module.css";
import analytics from "./analytics.module.css";
import styles from "./charts.module.css";

const TITLE: Record<Ranking, string> = {
  profit: "돈이 많이 남은 상품",
  revenue: "매출이 큰 상품",
  units: "많이 팔린 상품",
};

/** Products in the order the seller asks about; the figure they are ranked by is the big one. */
export function SellerRanking({ sellers }: { sellers: Seller[] }) {
  const [by, setBy] = useState<Ranking>("profit");
  const ranked = rankSellers(sellers, by);
  const max = Math.max(...ranked.map((seller) => seller[by]), 1);
  const figure = (seller: Seller) => (by === "units" ? `${formatNumber(seller.units)}개` : formatKrw(seller[by]));
  return (
    <Slip title={TITLE[by]} titleId="top-title" meta={sellers.length > ranked.length ? `${sellers.length}개 중 ${ranked.length}개` : undefined}>
      {ranked.length === 0 ? (
        <EmptyState title="이 기간에 팔린 상품이 없어요." />
      ) : (
        <>
          <div className={clsx(analytics.periods, styles.rankBy)} role="group" aria-label="순서 기준">
            {RANKINGS.map((ranking) => (
              <button
                key={ranking.key}
                type="button"
                className={clsx(analytics.period, ranking.key === by && analytics.periodCurrent)}
                aria-pressed={ranking.key === by}
                onClick={() => setBy(ranking.key)}
              >
                {ranking.label}
              </button>
            ))}
          </div>
          <ol className={styles.ranked}>
            {ranked.map((seller, i) => (
              <li key={seller.productKey} className={styles.rankRow}>
                <span className={styles.rankNo} aria-hidden>
                  {i + 1}
                </span>
                {seller.listingId ? (
                  <Link href={`/smart-store/listings/${seller.listingId}`} className={styles.rankName}>
                    <span className={styles.visuallyHiddenInline}>{i + 1}위 </span>
                    {seller.productName}
                  </Link>
                ) : (
                  <span className={styles.rankName}>{seller.productName}</span>
                )}
                <span className={clsx(styles.rankValue, by !== "units" && seller[by] < 0 && ui.loss)}>{figure(seller)}</span>
                <span className={styles.rankTrack} aria-hidden>
                  <span className={styles.rankBar} style={{ width: `${(Math.max(seller[by], 0) / max) * 100}%` }} />
                </span>
                <span className={styles.rankMeta}>
                  {[
                    by === "profit" ? null : `남는 돈 ${formatKrw(seller.profit)}`,
                    by === "revenue" ? null : `매출 ${formatKrw(seller.revenue)}`,
                    by === "units" ? null : `${formatNumber(seller.units)}개 판매`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Slip>
  );
}
