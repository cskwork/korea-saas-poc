"use client";

import { Undo2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { RETREAT_LABEL } from "../../domain/pipeline";
import { useGeulpumActions } from "../../demo/context";
import { buttonClass } from "../ui/buttons";
import { Field, describedBy } from "../ui/Field";
import { PendingLabel } from "../ui/PendingLabel";
import ui from "../ui/ui.module.css";
import styles from "./orders.module.css";

/** Sends a draft back from 검수 with what to fix; the writer reads it above the editor. */
export function SendBack({ orderId }: { orderId: string }) {
  const { moveOrderAction } = useGeulpumActions();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button type="button" className={buttonClass("quiet")} onClick={() => setOpen(true)}>
        <Undo2 size={14} aria-hidden="true" />
        {RETREAT_LABEL.review}
      </button>
    );
  }

  const send = () => {
    if (!note.trim()) {
      setError("무엇을 고치면 되는지 한 줄이라도 적어 주세요.");
      document.getElementById(id)?.focus();
      return;
    }
    startTransition(async () => {
      const result = await moveOrderAction({ orderId, to: "writing", note });
      if (result.status === "error") setError(result.message);
    });
  };

  return (
    <div className={styles.sendBack}>
      <Field id={id} label="무엇을 고치면 되나요?" hint="원고를 고치는 사람에게 그대로 보여요." error={error}>
        <textarea
          id={id}
          className={ui.textarea}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setError(undefined);
          }}
          placeholder="예: 가격을 빼고, 첫 문단에 영업시간을 넣어 주세요."
          rows={3}
          maxLength={300}
          autoFocus
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { hint: true, error })}
        />
      </Field>
      <div className={styles.actionsRow}>
        <button type="button" className={buttonClass("primary")} onClick={send} disabled={pending} data-pending={pending}>
          <PendingLabel pending={pending} idle="수정 요청 보내기" busy="보내는 중…" />
        </button>
        <button type="button" className={buttonClass("secondary")} onClick={() => setOpen(false)} disabled={pending}>
          취소
        </button>
      </div>
    </div>
  );
}
