"use client";

import { useEffect, useState } from "react";
import type { ActionState } from "@/core/actions";
import {
  CONTENT_KINDS,
  INDUSTRIES,
  INDUSTRY_LABEL,
  KIND_HINT,
  KIND_LABEL,
  LENGTHS,
  LENGTH_LABEL,
  LENGTH_TARGET,
  TONES,
  TONE_EXAMPLE,
  TONE_LABEL,
  TOPIC_PLACEHOLDER,
  type ContentKind,
  type Length,
  type Tone,
} from "../../domain/content";
import { BRIEF_QUESTIONS, composeBrief, isRequestTopic } from "../../domain/facts";
import { buttonClass } from "../ui/buttons";
import { Field, Segmented, describedBy } from "../ui/Field";
import { dropKept, keep, markSent, readKept, useHydrated } from "../ui/kept";
import { Notice } from "../ui/Notice";
import { PendingLabel } from "../ui/PendingLabel";
import ui from "../ui/ui.module.css";
import { useActionForm } from "../ui/useActionForm";
import styles from "./orders.module.css";

export interface OrderFormValues {
  clientName: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  kind: ContentKind;
  topic: string;
  brief: string;
  keywords: string[];
  tone: Tone;
  length: Length;
  dueDate: string;
}

interface OrderFormProps {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  defaults: OrderFormValues;
  orderId?: string;
  minDate?: string;
  allowedKinds: readonly ContentKind[];
  submitLabel: string;
  /** A client filling it in for their own shop, or the desk taking a request down. */
  via?: "client" | "desk";
  /** Name under which a new request is kept while it is written; a correction is not kept. */
  keepAs?: string;
  onCancel?: () => void;
  /** Called once after a successful save (the edit panel closes itself). */
  onSaved?: () => void;
}

type Typed = Record<string, string>;

/** The 의뢰서: a new request, or the same form to correct one. A new one survives leaving the page. */
export function OrderForm(props: OrderFormProps) {
  const hydrated = useHydrated();
  const [round, setRound] = useState(0);
  const { keepAs } = props;
  return (
    <Slip
      key={`${hydrated}-${round}`}
      {...props}
      kept={hydrated && keepAs ? readKept<Typed>(keepAs) : null}
      onStartOver={() => {
        if (keepAs) dropKept(keepAs);
        setRound((n) => n + 1);
      }}
    />
  );
}

function Slip({
  action,
  defaults,
  orderId,
  minDate,
  allowedKinds,
  submitLabel,
  onCancel,
  onSaved,
  via = "desk",
  keepAs,
  kept,
  onStartOver,
}: OrderFormProps & { kept: Typed | null; onStartOver: () => void }) {
  const client = via === "client";
  // The parent reads storage on every render; only what was there at the start fills the fields.
  const [start] = useState(kept);
  const typed = (name: string, fallback: string) => start?.[name] ?? fallback;
  const { state, pending, onSubmit, errorFor } = useActionForm(action, (formData) => {
    if (orderId) return;
    const answers = Object.fromEntries(BRIEF_QUESTIONS.map(({ key }) => [key, String(formData.get(`ask-${key}`) ?? "")]));
    formData.set("brief", composeBrief(answers, String(formData.get("brief") ?? "")));
    if (keepAs) markSent(keepAs);
  });
  const sent = Boolean(keepAs) && state.status === "success";
  useEffect(() => {
    if (state.status === "success") onSaved?.();
  }, [state, onSaved]);
  const [kind, setKind] = useState<ContentKind>(CONTENT_KINDS.find((k) => k === start?.kind) ?? defaults.kind);
  const [tone, setTone] = useState<Tone>(TONES.find((t) => t === start?.tone) ?? defaults.tone);
  const [favour, setFavour] = useState(isRequestTopic(typed("topic", "")));
  const [reachable, setReachable] = useState(typed("contactEmail", defaults.contactEmail).trim() !== "");
  const kindBlocked = !allowedKinds.includes(kind);
  const id = (name: string) => `${orderId ?? "new"}-${name}`;

  return (
    <form
      className={styles.slip}
      onSubmit={onSubmit}
      onChange={keepAs ? (event) => keep(keepAs, Object.fromEntries(new FormData(event.currentTarget))) : undefined}
      noValidate
    >
      {orderId ? <input type="hidden" name="orderId" value={orderId} /> : <input type="hidden" name="via" value={via} />}
      {start ? (
        <div className={styles.keptNote} role="status">
          <span>
            <strong>쓰던 의뢰서를 그대로 열었어요.</strong> 이어서 적으면 돼요.
          </span>
          <button type="button" className={buttonClass("quiet", "small")} onClick={onStartOver}>
            지우고 새로 쓰기
          </button>
        </div>
      ) : null}

      <div className={styles.slipSection}>
        <h2 className={styles.slipTitle}>{client ? "우리 가게" : "고객"}</h2>
        <div className={ui.fieldRow}>
          <Field id={id("client")} label={client ? "상호(가게 이름)" : "상호"} error={errorFor("clientName")}>
            <input
              id={id("client")}
              name="clientName"
              className={ui.input}
              defaultValue={typed("clientName", defaults.clientName)}
              autoComplete="organization"
              aria-invalid={errorFor("clientName") ? true : undefined}
              aria-describedby={describedBy(id("client"), { error: errorFor("clientName") })}
              maxLength={40}
              required
            />
          </Field>
          <Field id={id("industry")} label="업종" error={errorFor("industry")}>
            <select
              id={id("industry")}
              name="industry"
              className={ui.select}
              defaultValue={typed("industry", defaults.industry)}
              aria-invalid={errorFor("industry") ? true : undefined}
              aria-describedby={describedBy(id("industry"), { error: errorFor("industry") })}
              required
            >
              <option value="" disabled>
                업종 고르기
              </option>
              {INDUSTRIES.map((industry) => (
                <option key={industry} value={industry}>
                  {INDUSTRY_LABEL[industry]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className={ui.fieldRow}>
          <Field id={id("contact")} label={client ? "연락받을 분" : "담당자"} optional error={errorFor("contactName")}>
            <input
              id={id("contact")}
              name="contactName"
              className={ui.input}
              defaultValue={typed("contactName", defaults.contactName)}
              autoComplete="name"
              maxLength={30}
              aria-describedby={describedBy(id("contact"), { error: errorFor("contactName") })}
            />
          </Field>
          <Field id={id("email")} label={client ? "연락처" : "이메일·전화"} optional hint={client ? "전화번호나 이메일이면 돼요. 글을 쓰다 궁금한 것을 여쭤볼 곳이에요. 체험판이라 실제로 연락이 가지는 않아요." : "의뢰서에만 적어 둬요. 이 데모는 메일이나 문자를 보내지 않아요."} error={errorFor("contactEmail")}>
            <input
              id={id("email")}
              name="contactEmail"
              type="text"
              placeholder={client ? "예: 010-1234-5678" : undefined}
              onChange={(event) => setReachable(event.target.value.trim() !== "")}
              className={ui.input}
              defaultValue={typed("contactEmail", defaults.contactEmail)}
              autoComplete={client ? "tel" : "email"}
              aria-invalid={errorFor("contactEmail") ? true : undefined}
              aria-describedby={describedBy(id("email"), { hint: true, error: errorFor("contactEmail") })}
            />
          </Field>
        </div>
      </div>

      <div className={styles.slipSection}>
        <h2 className={styles.slipTitle}>{client ? "받고 싶은 글" : "원고"}</h2>
        <Segmented
          name="kind"
          legend="콘텐츠 유형"
          options={CONTENT_KINDS}
          value={kind}
          onChange={setKind}
          error={errorFor("kind")}
          renderOption={(k) => (
            <>
              <span className={ui.swatch} data-kind={k} aria-hidden="true" />
              {KIND_LABEL[k]}
            </>
          )}
        />
        <p className={ui.hint}>{KIND_HINT[kind]}</p>
        {kindBlocked ? <Notice tone="info">지금 요금제에는 {KIND_LABEL[kind]}가 없어요. 요금제를 바꾸면 접수할 수 있어요.</Notice> : null}
        <Field id={id("topic")} label="주제" error={errorFor("topic")} hint={favour ? "무엇을 알리고 싶은지로 바꾸면 글이 더 또렷해져요. 예: 망원동 순대국밥" : "무엇에 대해 쓸지 한 줄로 적어 주세요."}>
          <input
            id={id("topic")}
            name="topic"
            className={ui.input}
            defaultValue={typed("topic", defaults.topic)}
            onBlur={(event) => setFavour(isRequestTopic(event.target.value))}
            placeholder={TOPIC_PLACEHOLDER[kind]}
            maxLength={80}
            aria-invalid={errorFor("topic") ? true : undefined}
            aria-describedby={describedBy(id("topic"), { hint: true, error: errorFor("topic") })}
            required
          />
        </Field>
        {orderId ? null : (
          <fieldset className={styles.asks}>
            <legend>
              <strong>글에 넣을 이야기</strong>
              <span>아는 것만 적어 주세요. 가게 이야기는 시안에 바로 들어가고, 부탁이나 질문은 에디터가 따로 확인해요.</span>
            </legend>
            {BRIEF_QUESTIONS.map(({ key, question, example }) => (
              <Field key={key} id={id(`ask-${key}`)} label={question} optional>
                <input
                  id={id(`ask-${key}`)}
                  name={`ask-${key}`}
                  className={ui.input}
                  defaultValue={typed(`ask-${key}`, "")}
                  placeholder={example}
                  maxLength={120}
                />
              </Field>
            ))}
          </fieldset>
        )}
        <Field
          id={id("brief")}
          label={orderId ? "상세 요청" : "더 하고 싶은 말"}
          optional
          hint="꼭 넣을 내용, 피할 표현, 참고할 링크를 적어 주세요."
          error={errorFor("brief")}
        >
          <textarea
            id={id("brief")}
            name="brief"
            className={ui.textarea}
            defaultValue={typed("brief", defaults.brief)}
            maxLength={orderId ? 2000 : 1000}
            rows={4}
            aria-describedby={describedBy(id("brief"), { hint: true, error: errorFor("brief") })}
          />
        </Field>
        <Field id={id("keywords")} label="키워드" optional hint="손님이 검색할 만한 말을 쉼표로 나눠 적어 주세요. 최대 8개까지 넣어요." error={errorFor("keywords")}>
          <input
            id={id("keywords")}
            name="keywords"
            className={ui.input}
            defaultValue={typed("keywords", defaults.keywords.join(", "))}
            placeholder="예: 소금빵, 성수동 빵집"
            aria-describedby={describedBy(id("keywords"), { hint: true, error: errorFor("keywords") })}
          />
        </Field>
        <div className={ui.fieldRow}>
          <Segmented
            name="tone"
            legend="말투"
            options={TONES}
            value={tone}
            onChange={setTone}
            error={errorFor("tone")}
            renderOption={(t) => TONE_LABEL[t]}
          />
          <Segmented
            name="length"
            legend={`분량 (${KIND_LABEL[kind]})`}
            options={LENGTHS}
            defaultValue={LENGTHS.find((l) => l === start?.length) ?? defaults.length}
            error={errorFor("length")}
            renderOption={(l) => `${LENGTH_LABEL[l]} · ${LENGTH_TARGET[kind][l].toLocaleString("ko-KR")}자`}
          />
        </div>
        <p className={styles.toneExample} aria-live="polite">
          {TONE_LABEL[tone]}: {TONE_EXAMPLE[tone]}
        </p>
      </div>

      <div className={styles.slipSection}>
        <h2 className={styles.slipTitle}>{client ? "받는 날" : "마감"}</h2>
        <Field
          id={id("due")}
          label={client ? "언제까지 받으면 되나요?" : "마감일"}
          hint={client ? "이 날까지 완성된 글을 보내 드려요." : "이 날까지 고객에게 납품해요."} error={errorFor("dueDate")}>
          <input
            id={id("due")}
            name="dueDate"
            type="date"
            defaultValue={minDate && typed("dueDate", defaults.dueDate) < minDate ? defaults.dueDate : typed("dueDate", defaults.dueDate)}
            min={minDate}
            aria-invalid={errorFor("dueDate") ? true : undefined}
            aria-describedby={describedBy(id("due"), { hint: true, error: errorFor("dueDate") })}
            className={`${ui.input} ${styles.dateInput}`}
            required
          />
        </Field>
      </div>

      <div aria-live="polite">
        {state.status === "error" ? <Notice tone="error">{state.message}</Notice> : null}
        {state.status === "success" && state.message ? <Notice tone="success">{state.message}</Notice> : null}
      </div>
      {client && !reachable && !sent ? (
        <Notice tone="info">
          연락처가 비어 있어요. 이대로 맡기셔도 되지만, 글을 쓰다 궁금한 것이 있어도 여쭤볼 수 없어요.{" "}
          <a href={`#${id("email")}`}>연락처 적으러 가기</a>
        </Notice>
      ) : null}
      <div className={styles.submitRow}>
        <button type="submit" className={buttonClass("primary")} disabled={pending || kindBlocked || sent} data-pending={pending}>
          <PendingLabel pending={pending} idle={submitLabel} busy="저장하는 중…" />
        </button>
        {onCancel ? (
          <button type="button" className={buttonClass("secondary")} onClick={onCancel} disabled={pending}>
            닫기
          </button>
        ) : null}
      </div>
    </form>
  );
}
