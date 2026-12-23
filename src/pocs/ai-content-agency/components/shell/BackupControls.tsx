"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { UserError } from "@/core/actions";
import { seoulDateKey } from "@/core/format";
import { buttonClass } from "../ui/buttons";
import ui from "../ui/ui.module.css";
import styles from "./shell.module.css";

type Message = { tone: "ok" | "error"; text: string };

/** Saves the browser-only workspace to a file and brings it back (asks before replacing). */
export function BackupControls() {
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<{ name: string; text: string } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  /** Database code loads on first use, like the rest of the browser demo. */
  const run = (work: () => Promise<string>) =>
    startTransition(async () => {
      setMessage(null);
      try {
        const text = await work();
        setMessage({ tone: "ok", text });
      } catch (error) {
        setMessage({ tone: "error", text: error instanceof UserError ? error.message : "처리하지 못했어요. 새로고침 후 다시 시도해 주세요." });
      }
    });

  const save = () =>
    run(async () => {
      const [{ exportBackup }, { getDemoContext }] = await Promise.all([import("../../demo/backup"), import("../../demo/database")]);
      const { db, workspaceId } = await getDemoContext();
      const url = URL.createObjectURL(new Blob([await exportBackup(db, workspaceId)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `글품-백업-${seoulDateKey()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      return "백업 파일을 저장했어요.";
    });

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const { BACKUP_MAX_BYTES } = await import("../../demo/backup");
    if (file.size > BACKUP_MAX_BYTES) {
      setMessage({ tone: "error", text: "파일이 너무 커요. 글품에서 받은 백업 파일인지 확인해 주세요." });
      return;
    }
    setMessage(null);
    setChosen({ name: file.name, text: await file.text() });
  };

  const restore = (text: string) =>
    run(async () => {
      setChosen(null);
      const [{ parseBackup, restoreBackup }, { getDemoContext, persistDemoChanges, refreshDemo }] = await Promise.all([
        import("../../demo/backup"),
        import("../../demo/database"),
      ]);
      const backup = parseBackup(text);
      const { db, workspaceId } = await getDemoContext();
      await restoreBackup(db, workspaceId, backup);
      await persistDemoChanges();
      refreshDemo();
      return "백업한 내용으로 되돌렸어요.";
    });

  return (
    <div className={styles.backup}>
      {chosen ? (
        <>
          <span className={ui.confirmText}>지금 내용을 ‘{chosen.name}’의 내용으로 모두 바꿀까요?</span>
          <button type="button" className={buttonClass("dangerSolid", "small")} onClick={() => restore(chosen.text)}>
            바꾸기
          </button>
          <button type="button" className={buttonClass("secondary", "small")} onClick={() => setChosen(null)} autoFocus>
            취소
          </button>
        </>
      ) : (
        <>
          <button type="button" className={buttonClass("secondary", "small")} onClick={save} disabled={pending}>
            <Download size={14} aria-hidden="true" />
            백업 받기
          </button>
          <button type="button" className={buttonClass("secondary", "small")} onClick={() => input.current?.click()} disabled={pending}>
            <Upload size={14} aria-hidden="true" />
            백업 불러오기
          </button>
        </>
      )}
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className={ui.srOnly}
        aria-label="글품 백업 파일"
        tabIndex={-1}
        onChange={choose}
      />
      <span role={message?.tone === "error" ? "alert" : "status"} className={message?.tone === "error" ? styles.backupError : undefined}>
        {pending ? "처리하는 중…" : message?.text}
      </span>
    </div>
  );
}
