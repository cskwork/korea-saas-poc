"use client";

import { Icon } from "../world/Icon";
import { useToast } from "../world/Toast";
import ui from "../world/ui.module.css";

/** Puts a notice on the clipboard, ready to paste into 카카오톡 or a text message. */
export function CopyNotice({
  text,
  done,
  label = "문구 복사",
  about,
  primary = false,
}: {
  text: string;
  /** Toast after copying. */
  done: string;
  label?: string;
  /** Who the notice is for, read out with the label. */
  about?: string;
  primary?: boolean;
}) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      toast("복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.", { tone: "error" });
    }
  };
  return (
    <button type="button" className={`${ui.btn} ${primary ? ui.ink : ui.line} ${ui.small}`} onClick={copy}>
      <Icon name="copy" />
      <span>
        {about ? <span className={ui.visuallyHidden}>{about} </span> : null}
        {label}
      </span>
    </button>
  );
}
