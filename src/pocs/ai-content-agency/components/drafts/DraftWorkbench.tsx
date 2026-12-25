"use client";

import { ArrowDown, Lock, PencilLine, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { ActionState } from "@/core/actions";
import { formatNumber, formatTime } from "@/core/format";
import type { DraftSource } from "../../db/schema";
import { LENGTHS, LENGTH_LABEL, LENGTH_TARGET, TONES, TONE_LABEL, composeCopy, countCharacters, lengthFit, type ContentKind, type Length, type Tone } from "../../domain/content";
import { longDate } from "../../domain/dates";
import type { OrderStatus } from "../../domain/pipeline";
import { countOpenChecks } from "../../domain/templates";
import { useGeulpumActions } from "../../demo/context";
import { FixNote } from "../orders/FixRequests";
import { MoveButton } from "../orders/MoveButton";
import { BannerProof } from "../proof/BannerProof";
import { buttonClass } from "../ui/buttons";
import { CopyButton } from "../ui/CopyButton";
import { DownloadText } from "../ui/DownloadText";
import { Field, Segmented, describedBy } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { PendingLabel } from "../ui/PendingLabel";
import { focusFirstInvalid } from "../ui/useActionForm";
import ui from "../ui/ui.module.css";
import { DraftBody } from "./DraftBody";
import { useLive, type Mode } from "./LiveDraft";
import styles from "./drafts.module.css";

type Success<T> = Extract<ActionState<T>, { status: "success" }>;

export interface WorkbenchDraft {
  id: string;
  kind: ContentKind;
  title: string;
  body: string;
  keywords: string[];
  tone: Tone;
  length: Length;
  version: number;
  source: DraftSource;
  byline: string;
}

/** The request a draft answers: what the writer needs to see without leaving the editor. */
export interface WorkbenchOrder {
  id: string;
  status: OrderStatus;
  topic: string;
  brief: string;
  keywords: string[];
  dueDate: string;
}

/** Runs a form action in a transition and hands back its state; the caller decides what success means. */
function useSubmit<T>(action: (prev: ActionState<T>, formData: FormData) => Promise<ActionState<T>>, onSuccess: (state: Success<T>) => void) {
  const [state, setState] = useState<ActionState<T>>({ status: "idle" });
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (state.status === "error") focusFirstInvalid(formRef.current);
  }, [state]);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    formRef.current = event.currentTarget;
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await action({ status: "idle" }, formData);
      setState(next);
      if (next.status === "success") onSuccess(next);
    });
  };
  const errorFor = (name: string) => (state.status === "error" ? state.fieldErrors?.[name]?.[0] : undefined);
  return { state, pending, onSubmit, errorFor };
}

/**
 * The draft as a proof and its copy, with the two ways to change it: edit by hand, or
 * have it rewritten. Each save is a new version; a rewrite unrolls the new proof.
 */
export function DraftWorkbench({
  draft,
  fresh,
  meta,
  deliveredIn,
  order,
  fix,
}: {
  draft: WorkbenchDraft;
  fresh: boolean;
  meta: React.ReactNode;
  /** The delivered order this draft was handed over in; the copy is locked while it stands. */
  deliveredIn?: { id: string; code: string } | null;
  order: WorkbenchOrder | null;
  /** What a 검수 asked to be fixed, until the draft is handed in again. */
  fix: string | null;
}) {
  const { editDraftAction, regenerateDraftAction } = useGeulpumActions();
  const { mode, setMode, unsaved, restored, values, type, settle, bodyRef, toNextBlank } = useLive();
  const [unfurlVersion, setUnfurlVersion] = useState<number | null>(fresh ? draft.version : null);
  const [message, setMessage] = useState<{ tone: "success" | "info"; text: string; at?: OrderStatus } | null>(null);

  const messageRef = useRef<HTMLDivElement>(null);
  const blanks = countOpenChecks(draft.body);
  const characters = countCharacters(values.body).withSpaces;
  const open = order?.status === "writing" || order?.status === "review" ? order : null;

  // Saving folds a tall editor away: bring the answer and the next step back into view.
  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView({ block: "center" });
  }, [message]);

  const edit = useSubmit(editDraftAction, (state) => {
    settle();
    setMode("view");
    setMessage({ tone: "success", text: state.message ?? "저장했어요.", at: order?.status });
  });
  const rewrite = useSubmit(regenerateDraftAction, (state) => {
    setMode("view");
    if (state.data) setUnfurlVersion(state.data.version);
    setMessage(state.data?.notice ? { tone: "info", text: state.data.notice } : { tone: "success", text: state.message ?? "다시 썼어요." });
  });

  const toggle = (next: Mode) => {
    setMessage(null);
    setMode(mode === next ? "view" : next);
  };

  return (
    <>
      <BannerProof
        key={draft.version}
        title={draft.title}
        kind={draft.kind}
        keywords={draft.keywords}
        byline={draft.byline}
        size={mode === "edit" ? "compact" : "hero"}
        unfurl={unfurlVersion === draft.version}
        headingLevel={1}
      />
      {meta}
      <div className={styles.toolbar} role="toolbar" aria-label="원고 도구">
        <CopyButton text={composeCopy(draft.title, draft.body)} label="제목과 본문 복사" variant={open || mode !== "view" ? "secondary" : "primary"} />
        <DownloadText title={draft.title} text={composeCopy(draft.title, draft.body)} />
        {deliveredIn ? null : (
          <>
            <button type="button" className={buttonClass("secondary")} aria-pressed={mode === "edit"} onClick={() => toggle("edit")}>
              <PencilLine size={16} aria-hidden="true" />
              고치기
            </button>
            <button type="button" className={buttonClass("secondary")} aria-pressed={mode === "rewrite"} onClick={() => toggle("rewrite")}>
              <RefreshCw size={16} aria-hidden="true" />
              다시 쓰기
            </button>
          </>
        )}
      </div>
      {deliveredIn ? (
        <p className={styles.lockNote}>
          <Lock size={16} aria-hidden="true" />
          <span>
            {deliveredIn.code} 의뢰로 납품한 원고예요. 고객이 받은 그대로 남도록 잠가 뒀어요. 고치려면{" "}
            <Link href={`/ai-content-agency/orders/${deliveredIn.id}`}>의뢰에서 검수로 되돌려</Link> 주세요.
          </span>
        </p>
      ) : null}
      <div className={styles.afterTools} ref={messageRef}>
        {fix ? <FixNote fix={fix} /> : null}
        <div aria-live="polite">{message && (!message.at || message.at === order?.status) ? <Notice tone={message.tone}>{message.text}</Notice> : null}</div>
        {unsaved && mode !== "edit" && !deliveredIn ? (
          <div className={styles.keptNote} role="status">
            <span>
              <strong>아직 저장하지 않은 글이 있어요.</strong> {formatTime(new Date(unsaved.at))}까지 쓴 내용이에요.
            </span>
            <button type="button" className={buttonClass("primary", "small")} onClick={() => setMode("edit")}>
              이어서 쓰기
            </button>
            <button type="button" className={buttonClass("quiet", "small")} onClick={settle}>
              버리기
            </button>
          </div>
        ) : null}
        {mode === "view" && open ? (
          <div className={styles.nextStep}>
            {open.status === "review" ? (
              <>
                <p>검수를 기다리는 원고예요. 다 읽었으면 의뢰에서 납품하거나, 고칠 점을 적어 돌려보내요.</p>
                <Link href={`/ai-content-agency/orders/${open.id}#deliver`} className={buttonClass("primary")}>
                  의뢰에서 납품하기
                </Link>
              </>
            ) : (
              <>
                <p>
                  {blanks > 0
                    ? `아직 채워야 할 빈칸이 ${blanks}곳 있어요. 채우고 나서 검수를 요청해 주세요.`
                    : "원고를 다 고쳤으면 검수로 넘겨 주세요."}
                </p>
                {blanks > 0 && toNextBlank ? (
                  <button type="button" className={buttonClass("primary")} onClick={toNextBlank}>
                    빈칸 채우기
                  </button>
                ) : null}
                <MoveButton
                  orderId={open.id}
                  to="review"
                  label={fix ? "다시 검수 요청하기" : "검수 요청하기"}
                  variant={blanks > 0 ? "secondary" : "primary"}
                  size="regular"
                />
              </>
            )}
          </div>
        ) : null}
      </div>

      {mode === "edit" && !deliveredIn ? (
        <form className={styles.editor} onSubmit={edit.onSubmit} noValidate aria-label="원고 고치기">
          <input type="hidden" name="draftId" value={draft.id} />
          {restored && unsaved ? (
            <div className={styles.keptNote} role="status">
              <span>
                <strong>쓰던 글을 그대로 열었어요.</strong> {formatTime(new Date(unsaved.at))}까지 쓴 내용이에요.
                {unsaved.version < draft.version ? ` v${unsaved.version}에서 고치던 글이라 지금 v${draft.version}과 달라요.` : ""}
              </span>
              <button type="button" className={buttonClass("quiet", "small")} onClick={settle}>
                저장된 v{draft.version}로 되돌리기
              </button>
            </div>
          ) : null}
          {order ? (
            <details className={styles.request} open>
              <summary>고객이 부탁한 내용</summary>
              <dl>
                <dt>주제</dt>
                <dd>{order.topic}</dd>
                <dt>요청</dt>
                <dd>{order.brief || "따로 적은 요청이 없어요."}</dd>
                {order.keywords.length > 0 ? (
                  <>
                    <dt>키워드</dt>
                    <dd>{order.keywords.join(", ")}</dd>
                  </>
                ) : null}
                <dt>마감</dt>
                <dd>{longDate(order.dueDate)}</dd>
              </dl>
            </details>
          ) : null}
          <Field id="edit-title" label="제목" error={edit.errorFor("title")}>
            <input
              id="edit-title"
              name="title"
              className={ui.input}
              value={values.title}
              onChange={(event) => type({ title: event.target.value })}
              maxLength={120}
              aria-invalid={edit.errorFor("title") ? true : undefined}
              aria-describedby={describedBy("edit-title", { error: edit.errorFor("title") })}
            />
          </Field>
          <Field id="edit-body" label="본문" hint="## 로 시작하면 소제목, - 로 시작하면 목록이 돼요." error={edit.errorFor("body")}>
            <textarea
              ref={bodyRef}
              id="edit-body"
              name="body"
              className={ui.textarea}
              value={values.body}
              onChange={(event) => type({ body: event.target.value })}
              aria-invalid={edit.errorFor("body") ? true : undefined}
              aria-describedby={describedBy("edit-body", { hint: true, error: edit.errorFor("body") })}
            />
          </Field>
          <EditorStatus characters={characters} target={LENGTH_TARGET[draft.kind][draft.length]} blanks={countOpenChecks(values.body)} onNextBlank={toNextBlank} />
          <Field id="edit-note" label="수정 메모" optional hint="버전 기록에 남아요. 예: 영업시간 채움" error={edit.errorFor("note")}>
            <input id="edit-note" name="note" value={values.note} onChange={(event) => type({ note: event.target.value })} className={ui.input} maxLength={80} aria-describedby={describedBy("edit-note", { hint: true, error: edit.errorFor("note") })} />
          </Field>
          {edit.state.status === "error" ? <Notice tone="error">{edit.state.message}</Notice> : null}
          <div className={styles.formActions}>
            <button type="submit" className={buttonClass("primary")} disabled={edit.pending} data-pending={edit.pending}>
              <PendingLabel pending={edit.pending} idle={`v${draft.version + 1}로 저장`} busy="저장하는 중…" />
            </button>
            <button type="button" className={buttonClass("secondary")} onClick={() => setMode("view")} disabled={edit.pending}>
              닫기
            </button>
            <span className={styles.composerNote}>쓰는 대로 이 브라우저에 보관돼요. 다른 화면을 보고 와도 남아 있어요.</span>
          </div>
        </form>
      ) : null}

      {mode === "rewrite" && !deliveredIn ? (
        <form className={styles.editor} onSubmit={rewrite.onSubmit} noValidate aria-label="다시 쓰기 조건">
          <input type="hidden" name="draftId" value={draft.id} />
          <Segmented name="tone" legend="말투" options={TONES} defaultValue={draft.tone} renderOption={(t) => TONE_LABEL[t]} />
          <Segmented
            name="length"
            legend="분량"
            options={LENGTHS}
            defaultValue={draft.length}
            renderOption={(l) => `${LENGTH_LABEL[l]} · ${formatNumber(LENGTH_TARGET[draft.kind][l])}자`}
          />
          <Field id="rewrite-keywords" label="키워드" optional error={rewrite.errorFor("keywords")}>
            <input id="rewrite-keywords" name="keywords" className={ui.input} defaultValue={draft.keywords.join(", ")} />
          </Field>
          <Field id="rewrite-notes" label="이번에 바꿀 점" optional hint="예: 더 짧고 담백하게, 마지막에 예약 안내" error={rewrite.errorFor("notes")}>
            <textarea
              id="rewrite-notes"
              name="notes"
              className={ui.textarea}
              rows={3}
              maxLength={500}
              aria-describedby={describedBy("rewrite-notes", { hint: true, error: rewrite.errorFor("notes") })}
            />
          </Field>
          {rewrite.state.status === "error" ? <Notice tone="error">{rewrite.state.message}</Notice> : null}
          <div className={styles.formActions}>
            <button type="submit" className={buttonClass("primary")} disabled={rewrite.pending} data-pending={rewrite.pending}>
              <PendingLabel pending={rewrite.pending} idle={`v${draft.version + 1}로 다시 쓰기`} busy="다시 쓰는 중…" icon={<RefreshCw size={16} aria-hidden="true" />} />
            </button>
            <span className={styles.composerNote}>지금 버전은 기록에 그대로 남아요.</span>
          </div>
        </form>
      ) : null}

      {mode !== "edit" ? (
        <div className={styles.document}>
          <DraftBody body={draft.body} />
        </div>
      ) : null}
    </>
  );
}

/** What the numbers are right now, under the fingers: length, target and the blanks left. */
function EditorStatus({ characters, target, blanks, onNextBlank }: { characters: number; target: number; blanks: number; onNextBlank: (() => void) | null }) {
  const { fit } = lengthFit(characters, target);
  return (
    <div className={styles.editorStatus}>
      <span>
        <strong>{formatNumber(characters)}자</strong> / 목표 {formatNumber(target)}자
        {fit === "fit" ? "" : fit === "short" ? " · 조금 더 써도 돼요" : " · 조금 줄여 주세요"}
      </span>
      {blanks > 0 && onNextBlank ? (
        <button type="button" className={styles.blankButton} onClick={onNextBlank}>
          빈칸 {blanks}곳
          <span>
            다음 빈칸으로 <ArrowDown size={14} aria-hidden="true" />
          </span>
        </button>
      ) : (
        <span>빈칸이 없어요</span>
      )}
    </div>
  );
}
