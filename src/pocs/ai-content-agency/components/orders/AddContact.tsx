"use client";

import { useGeulpumActions } from "../../demo/context";
import { buttonClass } from "../ui/buttons";
import { Field, describedBy } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { PendingLabel } from "../ui/PendingLabel";
import ui from "../ui/ui.module.css";
import { useActionForm } from "../ui/useActionForm";
import styles from "./orders.module.css";

/** On the receipt of a request sent without a contact: leave it now instead of filling the form in again. */
export function AddContact({ orderId }: { orderId: string }) {
  const { setContactAction } = useGeulpumActions();
  const { state, pending, onSubmit, errorFor } = useActionForm(setContactAction);
  const error = errorFor("contactEmail");
  return (
    <form className={styles.addContact} onSubmit={onSubmit} noValidate>
      <input type="hidden" name="orderId" value={orderId} />
      <Field id="receipt-contact" label="연락처" hint="전화번호나 이메일이면 돼요." error={error}>
        <input
          id="receipt-contact"
          name="contactEmail"
          className={ui.input}
          autoComplete="tel"
          placeholder="예: 010-1234-5678"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy("receipt-contact", { hint: true, error })}
        />
      </Field>
      <button type="submit" className={buttonClass("primary")} disabled={pending} data-pending={pending}>
        <PendingLabel pending={pending} idle="연락처 남기기" busy="저장하는 중…" />
      </button>
      {state.status === "error" && !error ? <Notice tone="error">{state.message}</Notice> : null}
    </form>
  );
}
