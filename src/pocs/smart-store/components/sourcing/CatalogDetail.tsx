import Link from "next/link";
import clsx from "clsx";
import { ArrowLeft, Calculator } from "lucide-react";
import { formatNumber } from "@/core/format";
import { SUPPLIER_LABEL, categoryLabel } from "../../domain/categories";
import { wholesalerChecks } from "../../domain/listing-copy";
import { breakEvenPrice } from "../../domain/margin";
import type { CatalogEntry } from "../../server/data/catalog";
import { ListItemButton } from "../listings/ListItemButton";
import { HangTag, MarginChip } from "../ui/HangTag";
import { PageHead } from "../ui/PageHead";
import { Slip } from "../ui/Slip";
import { StatusChip } from "../ui/StatusChip";
import ui from "../ui/ui.module.css";
import styles from "./detail.module.css";
import { PriceTester } from "./PriceTester";

export function CatalogDetail({ entry, similar }: { entry: CatalogEntry; similar: CatalogEntry[] }) {
  const { margin } = entry;
  const breakEven = breakEvenPrice(entry.wholesalePrice, entry.shippingCost, margin.feeRateBp);
  const calculatorHref = `/smart-store/calculator?${new URLSearchParams({
    category: entry.category,
    cost: String(entry.wholesalePrice),
    price: String(entry.suggestedPrice),
    shipping: String(entry.shippingCost),
    label: entry.name.slice(0, 40),
  })}`;

  return (
    <>
      <Link href="/smart-store/sourcing" className={styles.back}>
        <ArrowLeft size={14} strokeWidth={2} aria-hidden /> 소싱 목록
      </Link>
      <PageHead
        title={entry.name}
        lede={`${SUPPLIER_LABEL[entry.supplier]} ${entry.code} · ${categoryLabel(entry.category)} · 샘플 도매 상품`}
      />
      <div className={styles.layout}>
        <div className={styles.tagColumn}>
          <HangTag margin={margin} caption="권장 판매가" size="lg" />
          <div className={styles.cta}>
            {entry.listing ? (
              <Link href={`/smart-store/listings/${entry.listing.id}`} className={clsx(ui.btn, ui.btnBlock)}>
                <StatusChip kind={entry.listing.status} /> 등록한 상품 보기
              </Link>
            ) : (
              <ListItemButton catalogItemId={entry.id} block />
            )}
            <Link href={calculatorHref} className={clsx(ui.btn, ui.btnGhost, ui.btnBlock)}>
              <Calculator size={16} strokeWidth={2} aria-hidden /> 마진 계산기에서 조정
            </Link>
            {entry.listing ? null : (
              <p className={styles.ctaNote}>
                AI가 네이버 검색용 상품명·상세설명·키워드를 쓰고 권장 판매가로 판매를 시작해요. 등록 후 바로 고칠 수
                있어요.
              </p>
            )}
          </div>
        </div>

        <Slip title="남는 돈 계산" titleId="receipt-title">
          <PriceTester suggested={margin} category={entry.category} breakEven={breakEven} />
        </Slip>

        <div className={styles.sideColumn}>
          <Slip title="도매처 정보" titleId="facts-title">
            <dl className={styles.facts}>
              <div>
                <dt>도매처</dt>
                <dd>
                  {SUPPLIER_LABEL[entry.supplier]} · {entry.code}
                </dd>
              </div>
              <div>
                <dt>옵션</dt>
                <dd>{entry.options ?? "없음"}</dd>
              </div>
              <div>
                <dt>출고</dt>
                <dd>결제 후 {entry.leadDays}영업일 이내</dd>
              </div>
              <div>
                <dt>도매처 재고</dt>
                <dd>{formatNumber(entry.stock)}개</dd>
              </div>
              <div>
                <dt>배송비(셀러 부담)</dt>
                <dd>{entry.shippingCost ? `${formatNumber(entry.shippingCost)}원` : "무료"}</dd>
              </div>
            </dl>
          </Slip>
          <Slip title="등록 전에 확인할 것" titleId="checks-title">
            <p className={styles.checksLead}>
              도매처 상세페이지에서 아래 내용을 확인해 두면 상세설명을 바로 채울 수 있어요.
            </p>
            <ul className={styles.checks}>
              {wholesalerChecks(entry.category).map((check) => (
                <li key={check}>{check}</li>
              ))}
            </ul>
          </Slip>
        </div>
      </div>

      {similar.length > 0 ? (
        <Slip
          title={`${categoryLabel(entry.category)} 상품과 비교`}
          titleId="similar-title"
          meta="마진율 높은 순"
          flush
          className={styles.similar}
        >
          <div className={ui.tableWrap}>
            <table className={clsx(ui.table, ui.stack)}>
              <thead>
                <tr>
                  <th scope="col">상품</th>
                  <th scope="col" className={ui.right}>
                    매입가
                  </th>
                  <th scope="col" className={ui.right}>
                    권장 판매가
                  </th>
                  <th scope="col" className={ui.right}>
                    출고
                  </th>
                  <th scope="col" className={ui.right}>
                    남는 돈
                  </th>
                </tr>
              </thead>
              <tbody>
                {[entry, ...similar].map((item) => (
                  <tr key={item.id} className={item.id === entry.id ? styles.self : undefined}>
                    <th scope="row">
                      {item.id === entry.id ? (
                        <>{item.name} (지금 보는 상품)</>
                      ) : (
                        <Link href={`/smart-store/sourcing/${item.id}`}>{item.name}</Link>
                      )}
                    </th>
                    <td className={ui.right} data-label="매입가">
                      {formatNumber(item.wholesalePrice)}
                    </td>
                    <td className={ui.right} data-label="권장 판매가">
                      {formatNumber(item.suggestedPrice)}
                    </td>
                    <td className={ui.right} data-label="출고">
                      {item.leadDays}영업일
                    </td>
                    <td className={ui.right} data-label="남는 돈">
                      <MarginChip margin={item.margin} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Slip>
      ) : null}
    </>
  );
}
