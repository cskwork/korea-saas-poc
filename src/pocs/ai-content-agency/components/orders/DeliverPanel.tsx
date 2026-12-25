"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { reviewDraft, type ReviewInput } from "../../domain/review";
import { countOpenChecks } from "../../domain/templates";
import { useGeulpumActions } from "../../demo/context";
import { buttonClass } from "../ui/buttons";
import { ConfirmAction } from "../ui/ConfirmAction";
import { Notice } from "../ui/Notice";
import { PendingLabel } from "../ui/PendingLabel";
import { DraftLine, type DraftSummary } from "./DraftLines";
import styles from "./orders.module.css";

/** In 검수: choose which draft goes to the client, then deliver. */
export function DeliverPanel({ orderId, drafts, brief }: { orderId: string; drafts: DraftSummary[]; brief: Pick<ReviewInput, "kind" | "keywords" | "length" | "request"> }) {
  const { moveOrderAction } = useGeulpumActions();
  const [selected, setSelected] = useState(drafts[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const chosen = drafts.find((d) => d.id === selected);
  const notes = chosen ? reviewDraft({ ...chosen, ...brief }).filter((check) => check.state !== "ok") : [];
  const fixes = notes.filter((check) => check.state === "fix").length;

  const blanks = chosen ? countOpenChecks(`${chosen.title}\n${chosen.body}`) : 0;

  const send = () => moveOrderAction({ orderId, to: "delivered", draftId: selected });
  const deliver = () =>
    startTransition(async () => {
      setError(null);
      const result = await send();
      if (result.status === "error") setError(result.message);
    });

  if (drafts.length === 0) {
    return (
      <div id="deliver">
        <Notice tone="info">납품할 시안이 아직 없어요. 먼저 시안을 써 주세요.</Notice>
      </div>
    );
  }

  return (
    <div className={styles.slipSection} id="deliver">
      <fieldset className={styles.fieldset}>
        <legend className={styles.panelTitle}>납품할 원고</legend>
        <ul className={styles.draftList} role="list">
          {drafts.map((draft) => (
            <li key={draft.id} className={styles.draftItem}>
              <input
                type="radio"
                name={`deliver-${orderId}`}
                value={draft.id}
                checked={selected === draft.id}
                onChange={() => setSelected(draft.id)}
                aria-label={`${draft.title} 고르기`}
              />
              <DraftLine draft={draft} />
            </li>
          ))}
        </ul>
      </fieldset>
      {chosen ? (
        <div className={styles.beforeDelivery} aria-live="polite">
          <strong>{notes.length > 0 ? "납품하기 전에 살펴볼 것" : "검수 점검을 모두 통과했어요."}</strong>
          {notes.length > 0 ? (
            <ul role="list">
              {notes.map((note) => (
                <li key={note.text} data-state={note.state}>
                  {note.text}
                </li>
              ))}
            </ul>
          ) : null}
          {fixes > 0 && blanks === 0 ? (
            <Link href={`/ai-content-agency/drafts/${chosen.id}?edit=1`}>원고를 열어 고치기</Link>
          ) : null}
        </div>
      ) : null}
      <div className={styles.actionsRow}>
        {blanks > 0 && chosen ? (
          <>
            <Link href={`/ai-content-agency/drafts/${chosen.id}?edit=1`} className={buttonClass("primary")}>
              빈칸 {blanks}곳 채우러 가기
            </Link>
            <ConfirmAction
              key={chosen.id}
              quiet
              label="빈칸을 둔 채 납품하기"
              question={`빈칸이 있는 문장 ${blanks}곳은 빼고 보내요. 그대로 납품할까요?`}
              confirmLabel="그대로 납품"
              run={send}
            />
          </>
        ) : (
        <button type="button" className={buttonClass("primary")} onClick={deliver} disabled={pending || !selected} data-pending={pending}>
          <PendingLabel pending={pending} idle="이 원고로 납품하기" busy="납품하는 중…" />
        </button>
        )}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
