"use client";

import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import ui from "./ui.module.css";

/** Back to the screen the visitor came from, whichever it was. */
export function BackButton() {
  const router = useRouter();
  return (
    <button type="button" className={clsx(ui.btn, ui.btnPop)} onClick={() => router.back()}>
      <ArrowLeft size={16} strokeWidth={2} aria-hidden /> 보던 화면으로
    </button>
  );
}
