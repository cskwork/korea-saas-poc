"use client";

import { PenLine } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useGeulpumActions } from "../../demo/context";
import { buttonClass } from "../ui/buttons";
import { ConfirmAction } from "../ui/ConfirmAction";
import { Notice } from "../ui/Notice";
import { PendingLabel } from "../ui/PendingLabel";
import styles from "./orders.module.css";

/** One click: a 시안 written from the request as it stands, then opened. Says what writes it. */
export function DraftFromOrder({
  orderId,
  hasDrafts,
  aiMode,
}: {
  orderId: string;
  hasDrafts: boolean;
  aiMode: "claude" | "template";
}) {
  const { draftFromOrderAction } = useGeulpumActions();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const write = () =>
    startTransition(async () => {
      setError(null);
      // On success the action redirects to the new draft; only failures come back.
      const result = await draftFromOrderAction({ orderId });
      if (result?.status === "error") setError(result.message);
    });
  return (
    <div className={styles.actionsRow}>
      <button type="button" className={buttonClass(hasDrafts ? "secondary" : "primary")} onClick={write} disabled={pending} data-pending={pending}>
        <PendingLabel
          pending={pending}
          idle={hasDrafts ? "시안 하나 더 쓰기" : "시안 쓰기"}
          busy="시안 쓰는 중…"
          icon={<PenLine size={16} aria-hidden="true" />}
        />
      </button>
      <Link href={`/ai-content-agency/write?order=${orderId}`} className={buttonClass("quiet")}>
        조건 바꿔 쓰기
      </Link>
      {hasDrafts ? null : (
        <p className={styles.filterNote}>
          {aiMode === "claude"
            ? "AI가 의뢰서를 읽고 첫 시안을 써요."
            : "의뢰서에 적힌 가격·시간·특징을 기본 양식에 넣어 만들어요. 체험판은 실시간 AI를 쓰지 않아요."}
        </p>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

export function DeleteOrder({ orderId }: { orderId: string }) {
  const { deleteOrderAction } = useGeulpumActions();
  return (
    <ConfirmAction
      label="의뢰 삭제"
      question="의뢰와 진행 기록을 지울까요? 연결된 원고는 원고함에 남아요."
      confirmLabel="삭제"
      size="small"
      run={() => deleteOrderAction({ orderId })}
    />
  );
}
