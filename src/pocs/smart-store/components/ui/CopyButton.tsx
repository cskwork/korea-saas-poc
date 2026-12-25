"use client";

import clsx from "clsx";
import { Copy } from "lucide-react";
import { useToast } from "./Toast";
import ui from "./ui.module.css";

/** Copies text for pasting into 스마트스토어센터 or a message. */
export function CopyButton({ text, done, children }: { text: string; done: string; children: React.ReactNode }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      toast("복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.", "error");
    }
  };
  return (
    <button type="button" className={clsx(ui.btn, ui.btnSm)} onClick={copy} disabled={!text.trim()}>
      <Copy size={14} strokeWidth={2} aria-hidden />
      {children}
    </button>
  );
}
