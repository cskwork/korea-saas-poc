import clsx from "clsx";
import { Check, CircleAlert, Lightbulb } from "lucide-react";
import { checkListing } from "../../domain/listing-check";
import { splitHashtags, splitKeywords } from "../../domain/listing-copy";
import { CopyButton } from "../ui/CopyButton";
import { Slip } from "../ui/Slip";
import styles from "./listings.module.css";

const ICON = { fix: CircleAlert, look: Lightbulb, ok: Check };
const STATE_LABEL = { fix: "고칠 것", look: "살펴볼 것", ok: "괜찮음" };

/** Live check of the copy as typed, and the copy buttons to carry it into 스마트스토어센터. */
export function ListingCheckSlip(draft: { title: string; description: string; keywords: string; hashtags: string }) {
  const checks = checkListing({ ...draft, keywords: splitKeywords(draft.keywords) });
  const fixes = checks.filter((check) => check.state === "fix").length;
  return (
    <Slip
      title="올리기 전 확인"
      titleId="check-title"
      meta={fixes > 0 ? `고칠 것 ${fixes}가지` : "고칠 것이 없어요"}
      className={styles.checkSlip}
    >
      <ul className={styles.checks}>
        {checks.map((check) => {
          const Icon = ICON[check.state];
          return (
            <li key={check.key} className={styles[`check_${check.state}`]}>
              <Icon size={16} strokeWidth={2} aria-label={STATE_LABEL[check.state]} />
              <span>{check.text}</span>
            </li>
          );
        })}
      </ul>
      <div className={clsx(styles.sideActions, styles.copyRow)}>
        <CopyButton text={draft.title} done="상품명을 복사했어요.">
          상품명 복사
        </CopyButton>
        <CopyButton text={draft.description} done="상세설명을 복사했어요.">
          상세설명 복사
        </CopyButton>
        <CopyButton
          text={splitHashtags(draft.hashtags)
            .map((tag) => tag.replace(/^#/, ""))
            .join(", ")}
          done="태그를 복사했어요."
        >
          태그 복사
        </CopyButton>
      </div>
      <p className={styles.checkNote}>
        이 데모는 네이버에 직접 올리지 않아요. 문구를 복사해 스마트스토어센터의 상품 등록 화면에 붙여 넣으세요. 확인 항목은
        이 도구의 작성 기준이고, 네이버의 검색 순위 기준은 아니에요.
      </p>
    </Slip>
  );
}
