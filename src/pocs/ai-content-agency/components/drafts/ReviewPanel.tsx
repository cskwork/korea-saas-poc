import { Check, CircleAlert, Search } from "lucide-react";
import { reviewDraft, type ReviewInput } from "../../domain/review";
import styles from "./drafts.module.css";

const ICON = { fix: CircleAlert, look: Search, ok: Check };
const STATE_LABEL = { fix: "고칠 것", look: "살펴볼 것", ok: "통과" };

/** 검수 점검: what the editor should settle before this version goes to the client. */
export function ReviewPanel({ version, typing = false, ...draft }: ReviewInput & { version: number; typing?: boolean }) {
  const checks = reviewDraft(draft);
  const open = checks.filter((check) => check.state !== "ok").length;
  return (
    <section className={`${styles.sidePanel} ${styles.review}`} aria-labelledby="review-title">
      <h2 id="review-title" className={styles.sideTitle}>
        검수 점검 ({typing ? "쓰는 중" : `v${version}`})
      </h2>
      <p className={styles.sideNote}>{open > 0 ? `납품 전에 살펴볼 것이 ${open}가지 있어요.` : "점검을 모두 통과했어요."}</p>
      <ul className={styles.checks} role="list">
        {checks.map((check) => {
          const Icon = ICON[check.state];
          return (
            <li key={check.text} data-state={check.state}>
              <Icon size={16} aria-label={STATE_LABEL[check.state]} />
              <span>{check.text}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
