"use client";

import clsx from "clsx";
import Link from "next/link";
import { Pause, PenLine, Play } from "lucide-react";
import { setListingStatus } from "../../server/actions";
import { ActionButton } from "../ui/ActionButton";
import ui from "../ui/ui.module.css";

/** 판매중 ⇄ 판매중지. Pausing stops new (test) orders; existing orders are untouched. */
export function ListingStatusToggle({
  id,
  status,
  small,
  blanks,
}: {
  id: string;
  status: "selling" | "paused";
  small?: boolean;
  /** Blanks left in the description: they are filled in before it goes on sale. */
  blanks: number;
}) {
  const selling = status === "selling";
  if (!selling && blanks > 0) {
    return (
      <Link href={`/smart-store/listings/${id}#blanks-title`} className={clsx(ui.btn, small && ui.btnSm, ui.btnPop)}>
        <PenLine size={14} strokeWidth={2} aria-hidden /> 빈칸 {blanks}곳 채우기
      </Link>
    );
  }
  return (
    <ActionButton
      action={setListingStatus}
      input={{ id, status: selling ? ("paused" as const) : ("selling" as const) }}
      className={clsx(ui.btn, small && ui.btnSm, !selling && ui.btnPop)}
    >
      {selling ? <Pause size={14} strokeWidth={2} aria-hidden /> : <Play size={14} strokeWidth={2} aria-hidden />}
      {selling ? "판매 중지" : "판매 시작"}
    </ActionButton>
  );
}
