"use client";

import { useActionState } from "react";
import clsx from "clsx";
import { LoaderCircle, Play } from "lucide-react";
import { idleState, type ActionState } from "@/core/actions";
import { fillListingBlanks } from "../../server/actions";
import { InputField } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Slip } from "../ui/Slip";
import { useToast } from "../ui/Toast";
import ui from "../ui/ui.module.css";
import styles from "./listings.module.css";

/** The one thing left before a new listing sells: a question per blank in its description. */
export function FillBlanks({ id, labels, selling }: { id: string; labels: string[]; selling: boolean }) {
  const toast = useToast();
  const [state, submit, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await fillListingBlanks(previous, formData);
    if (result.status === "success" && result.message) toast(result.message);
    return result;
  }, idleState);
  return (
    <Slip title={`상세설명 빈칸 ${labels.length}곳`} titleId="blanks-title" className={styles.fill}>
      <form action={submit} className={styles.fields} noValidate>
        <input type="hidden" name="id" value={id} />
        <p>
          {selling
            ? "손님이 보는 설명에 빈칸이 남아 있어요. 도매처 페이지에서 확인한 내용을 적어 주세요."
            : "도매처 페이지에서 확인한 내용만 적으면 판매를 시작할 수 있어요. 모르는 칸은 비워 두고 저장해도 돼요."}
        </p>
        <div className={styles.fillFields}>
          {labels.map((label, i) => (
            <InputField key={`${i}-${label}`} id={`blank-${i}`} name="answers" label={label} maxLength={300} autoComplete="off" />
          ))}
        </div>
        {state.status === "error" ? <Notice tone="error">{state.message}</Notice> : null}
        <div className={styles.saveBar}>
          <button type="submit" className={clsx(ui.btn, ui.btnPop)} disabled={pending} aria-busy={pending || undefined}>
            {pending ? (
              <LoaderCircle size={16} className={ui.spin} aria-hidden />
            ) : (
              <Play size={16} strokeWidth={2} aria-hidden />
            )}
            {pending ? "저장 중…" : selling ? "빈칸 저장" : "채우고 판매 시작"}
          </button>
        </div>
      </form>
    </Slip>
  );
}
