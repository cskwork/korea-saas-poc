import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { formatDate, formatKrw, formatNumber } from "@/core/format";
import { SUPPLIER_LABEL, categoryLabel } from "../../domain/categories";
import { blankLabels, countBlanks, listingStage } from "../../domain/listing-blanks";
import type { ListingEntry } from "../../server/data/listings";
import detail from "../sourcing/detail.module.css";
import { Notice } from "../ui/Notice";
import { PageHead } from "../ui/PageHead";
import { Slip } from "../ui/Slip";
import { StatusChip } from "../ui/StatusChip";
import { CopySourceLabel } from "./CopySourceLabel";
import { FillBlanks } from "./FillBlanks";
import { ListingActions } from "./ListingActions";
import { ListingEditor } from "./ListingEditor";
import styles from "./listings.module.css";

interface Props {
  listing: ListingEntry;
  created: "claude" | "template" | null;
  fellBack: boolean;
  writer: "claude" | "template";
}

export function ListingDetail({ listing, created, fellBack, writer }: Props) {
  const blanks = countBlanks(listing.description);
  return (
    <>
      <Link href="/smart-store/listings" className={detail.back}>
        <ArrowLeft size={14} strokeWidth={2} aria-hidden /> 등록 상품
      </Link>
      <PageHead
        title={listing.originalName}
        lede={
          <>
            {listing.supplier ? `${SUPPLIER_LABEL[listing.supplier]} 위탁 · ` : "직접 등록 · "}
            {categoryLabel(listing.category)} · {formatDate(listing.createdAt)} 등록
          </>
        }
      />
      <div className={styles.bannerRow}>
        {created ? (
          <Notice tone="ok">
            {formatKrw(listing.price)}에 등록했어요. {created === "claude" ? "Claude가" : "기본 양식이"} 상품명·상세설명·키워드를
            채웠어요.{" "}
            {listing.status === "selling"
              ? "판매를 시작했어요."
              : blanks > 0
                ? `아래 빈칸 ${blanks}곳을 채우면 판매가 시작돼요.`
                : "아래에서 판매를 시작할 수 있어요."}
          </Notice>
        ) : null}
        {fellBack ? (
          <Notice tone="info">
            AI 응답을 받지 못해 기본 템플릿으로 썼어요. 잠시 후 다시 쓰기를 눌러 보세요.
          </Notice>
        ) : null}
        <p className={styles.tallyInline}>
          <StatusChip kind={listingStage(listing)} />
          <CopySourceLabel source={listing.copySource} />
          <span>
            주문 <strong>{formatNumber(listing.stats.orders)}건</strong>
          </span>
          <span>
            판매 <strong>{formatNumber(listing.stats.units)}개</strong>
          </span>
          <span>
            누적 매출 <strong>{formatKrw(listing.stats.revenue)}</strong>
          </span>
        </p>
      </div>
      {blanks > 0 ? (
        <FillBlanks
          key={listing.description}
          id={listing.id}
          labels={blankLabels(listing.description)}
          selling={listing.status === "selling"}
        />
      ) : null}
      <ListingEditor
        key={listing.updatedAt.getTime()}
        listing={{
          id: listing.id,
          title: listing.title,
          description: listing.description,
          keywords: listing.keywords,
          hashtags: listing.hashtags,
          category: listing.category,
          price: listing.price,
          cost: listing.cost,
          shippingCost: listing.shippingCost,
        }}
      />
      <Slip title="판매 관리" titleId="manage-title" className={styles.manage}>
        <ListingActions id={listing.id} status={listing.status} writer={writer} blanks={blanks} />
      </Slip>
    </>
  );
}
