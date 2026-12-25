import { MessageSquareWarning, PencilLine } from "lucide-react";
import Link from "next/link";
import { orderCode } from "../../domain/pipeline";
import type { FixRequest } from "../../server/store/drafts";
import { buttonClass } from "../ui/buttons";
import styles from "./orders.module.css";

const BASE = "/ai-content-agency";

/** Work a 검수 sent back: what to fix, and the way straight into the draft. */
export function FixRequests({ fixes }: { fixes: FixRequest[] }) {
  if (fixes.length === 0) return null;
  return (
    <section className={styles.fixes} aria-labelledby="fixes-title">
      <h2 id="fixes-title" className={styles.panelTitle}>
        수정 요청 {fixes.length}건
      </h2>
      <ul className={styles.fixList} role="list">
        {fixes.map((item) => (
          <li key={item.orderId}>
            <div>
              <p className={styles.fixWho}>
                {orderCode(item.number)} {item.clientName} ·{" "}
                <Link href={`${BASE}/orders/${item.orderId}`}>{item.topic}</Link>
              </p>
              <p className={styles.fixText}>“{item.fix}”</p>
            </div>
            <Link
              href={item.draftId ? `${BASE}/drafts/${item.draftId}?edit=1` : `${BASE}/orders/${item.orderId}`}
              className={buttonClass("primary")}
            >
              <PencilLine size={16} aria-hidden="true" />
              원고 고치기
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The one open request on an order or its draft. */
export function FixNote({ fix }: { fix: string }) {
  return (
    <div className={styles.fixNote} role="note">
      <MessageSquareWarning size={20} aria-hidden="true" />
      <p>
        <strong>검수에서 고쳐 달라고 한 점</strong>
        <span>{fix}</span>
      </p>
    </div>
  );
}
