"use client";

import Link from "next/link";
import { useActionState } from "react";
import { idleState } from "@/core/actions";
import { cancelGuestBookingAction, moveGuestBookingAction } from "../../server/actions";
import { ConfirmButton } from "../world/Dialog";
import ui from "../world/ui.module.css";
import styles from "./book.module.css";

/** Last step of moving a booking. The server checks the slot again under the shop lock. */
export function MoveForm({
  id,
  date,
  time,
  wasConfirmed,
  retryHref,
}: {
  id: string;
  date: string;
  time: string;
  wasConfirmed: boolean;
  retryHref: string;
}) {
  const [state, dispatch, pending] = useActionState(moveGuestBookingAction, idleState);
  return (
    <form action={dispatch} className={styles.guest}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="time" value={time} />
      {wasConfirmed ? <p className={ui.hint}>시간을 바꾸면 매장에서 다시 확정해야 해요.</p> : null}
      {state.status === "error" ? (
        <div className={styles.lost} role="alert">
          <p className={ui.formError}>{state.message}</p>
          <Link className={`${ui.btn} ${ui.line} ${ui.block}`} href={retryHref} scroll={false}>
            빈 시간 다시 보기
          </Link>
        </div>
      ) : null}
      <button type="submit" className={`${ui.btn} ${ui.ink} ${ui.block} ${ui.large}`} disabled={pending} aria-busy={pending}>
        {pending ? "바꾸는 중…" : "이 시간으로 바꾸기"}
      </button>
    </form>
  );
}

export function CancelButton({ id, when }: { id: string; when: string }) {
  return (
    <ConfirmButton
      label="예약 취소"
      title="예약을 취소할까요?"
      body={<p>{when} 예약을 취소해요. 취소한 뒤에는 되돌릴 수 없고, 다시 방문하시려면 새로 예약해야 해요.</p>}
      confirmLabel="예약 취소"
      run={() => cancelGuestBookingAction({ id })}
    />
  );
}
