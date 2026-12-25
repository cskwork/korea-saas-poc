"use client";

import { Download } from "lucide-react";
import { textFileName } from "../../domain/content";
import { buttonClass } from "./buttons";

/** Saves the copy as a .txt file named after its title. */
export function DownloadText({ title, text }: { title: string; text: string }) {
  const save = () => {
    // The byte order mark keeps Korean readable in older Windows editors.
    const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = textFileName(title);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };
  return (
    <button type="button" className={buttonClass("secondary")} onClick={save}>
      <Download size={16} aria-hidden="true" />
      파일로 받기
    </button>
  );
}
