"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CHECK_MARK } from "../../domain/templates";
import { dropKept, keep, readKept, useHydrated } from "../ui/kept";
import { CharCount } from "./CharCount";
import { ReviewPanel } from "./ReviewPanel";

export type Mode = "view" | "edit" | "rewrite";

export interface Typing {
  title: string;
  body: string;
  note: string;
  /** The version it was started from, and when the last key was pressed. */
  version: number;
  at: string;
}

interface Live {
  mode: Mode;
  setMode: (mode: Mode) => void;
  /** Writing not saved as a version yet; kept in this browser. */
  unsaved: Typing | null;
  /** Whether that writing was found on arrival rather than typed just now. */
  restored: boolean;
  values: Pick<Typing, "title" | "body" | "note">;
  type: (change: Partial<Pick<Typing, "title" | "body" | "note">>) => void;
  /** Lets go of the unsaved writing: saved as a version, or thrown away. */
  settle: () => void;
  bodyRef: React.RefObject<HTMLTextAreaElement | null>;
  /** Opens the editor and selects the next [확인 필요]; null while the copy cannot be edited. */
  toNextBlank: (() => void) | null;
}

const LiveContext = createContext<Live | null>(null);

export function useLive(): Live {
  const live = useContext(LiveContext);
  if (!live) throw new Error("useLive needs a LiveDraft above it.");
  return live;
}

/** Height of the text above `at` in a textarea, wrapped lines included. */
function heightBefore(field: HTMLTextAreaElement, at: number): number {
  const copy = field.cloneNode() as HTMLTextAreaElement;
  copy.removeAttribute("id");
  copy.style.cssText = `position:absolute;visibility:hidden;height:0;min-height:0;width:${field.offsetWidth}px`;
  copy.value = field.value.slice(0, at);
  field.after(copy);
  const height = copy.scrollHeight;
  copy.remove();
  return height;
}

function selectNextBlank(field: HTMLTextAreaElement | null) {
  if (!field) return;
  const from = document.activeElement === field ? field.selectionEnd : 0;
  const next = field.value.indexOf(CHECK_MARK, from);
  const start = next >= 0 ? next : field.value.indexOf(CHECK_MARK);
  field.focus({ preventScroll: true });
  if (start < 0) return;
  const close = field.value.indexOf("]", start);
  field.setSelectionRange(start, close < 0 ? start + CHECK_MARK.length : close + 1);
  field.scrollTop = heightBefore(field, start) - field.clientHeight / 2;
  field.scrollIntoView({ block: "center" });
}

interface LiveDraftProps {
  draftId: string;
  title: string;
  body: string;
  version: number;
  /** False for an older version, a comparison or a delivered copy. */
  editable: boolean;
  startEditing: boolean;
  children: React.ReactNode;
}

/** Shares what is being typed with the checks beside it, and keeps it when the page is left. */
export function LiveDraft(props: LiveDraftProps) {
  const hydrated = useHydrated();
  return <LiveState key={String(hydrated)} {...props} kept={hydrated ? readKept<Typing>(`draft:${props.draftId}`) : null} />;
}

function LiveState({ draftId, title, body, version, editable, startEditing, kept, children }: LiveDraftProps & { kept: Typing | null }) {
  const key = `draft:${draftId}`;
  const [found] = useState(() => (kept && (kept.title !== title || kept.body !== body) ? kept : null));
  const [unsaved, setUnsaved] = useState<Typing | null>(found);
  const [mode, setMode] = useState<Mode>(found || startEditing ? "edit" : "view");
  const [touched, setTouched] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // ?edit=1 opens the editor once; a reload after saving should not open it again.
    const url = new URL(window.location.href);
    if (!url.searchParams.has("edit")) return;
    url.searchParams.delete("edit");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, []);

  const values = unsaved ?? { title, body, note: "" };
  const type: Live["type"] = (change) => {
    const next = { ...values, ...change, version: unsaved?.version ?? version, at: new Date().toISOString() };
    setTouched(true);
    if (next.title === title && next.body === body && !next.note) {
      setUnsaved(null);
      dropKept(key);
    } else {
      setUnsaved(next);
      keep(key, next);
    }
  };

  return (
    <LiveContext.Provider
      value={{
        mode: editable ? mode : "view",
        setMode,
        unsaved,
        restored: found !== null && !touched,
        values,
        type,
        settle: () => {
          setUnsaved(null);
          dropKept(key);
        },
        bodyRef,
        toNextBlank: editable
          ? () => {
              if (mode !== "edit") flushSync(() => setMode("edit"));
              selectNextBlank(bodyRef.current);
            }
          : null,
      }}
    >
      {children}
    </LiveContext.Provider>
  );
}

/** 검수 점검 for the words on screen: the saved version, or what is being typed. */
export function LiveReview(props: React.ComponentProps<typeof ReviewPanel>) {
  const { mode, values, unsaved } = useLive();
  const typing = mode === "edit" && unsaved !== null;
  return <ReviewPanel {...props} {...(typing ? { title: values.title, body: values.body, typing } : {})} />;
}

/** 글자수 for the words on screen, with the way to the next blank. */
export function LiveCount(props: React.ComponentProps<typeof CharCount>) {
  const { mode, values, toNextBlank } = useLive();
  return <CharCount {...props} body={mode === "edit" ? values.body : props.body} onNextBlank={toNextBlank ?? undefined} />;
}
