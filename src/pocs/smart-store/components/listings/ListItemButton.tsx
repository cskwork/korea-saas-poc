"use client";

import { useActionState } from "react";
import clsx from "clsx";
import { LoaderCircle, Tag } from "lucide-react";
import { idleState } from "@/core/actions";
import { listCatalogItem } from "../../server/actions";
import ui from "../ui/ui.module.css";

/**
 * One-click listing: writes the SEO copy (Claude or template), creates the listing at the given
 * price and opens it. A failure stays under the button, so nobody has to guess whether it worked.
 */
export function ListItemButton({
  catalogItemId,
  price,
  block,
  quiet,
  disabled,
  label = "이 상품 등록",
}: {
  catalogItemId: string;
  /** The seller's price; without one the suggested price is used. */
  price?: number;
  block?: boolean;
  /** Secondary styling for dense rows, where a column of POP buttons would drown the margin tags. */
  quiet?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const [state, submit, pending] = useActionState(listCatalogItem, idleState);

  return (
    <form action={submit} className={block ? ui.btnBlock : undefined}>
      <input type="hidden" name="catalogItemId" value={catalogItemId} />
      {price === undefined ? null : <input type="hidden" name="price" value={price} />}
      <button
        type="submit"
        className={clsx(ui.btn, !quiet && ui.btnPop, quiet && ui.btnSm, block && ui.btnBlock)}
        disabled={pending || disabled}
        aria-busy={pending || undefined}
      >
        {pending ? (
          <LoaderCircle size={16} className={ui.spin} aria-hidden />
        ) : (
          <Tag size={16} strokeWidth={2} aria-hidden />
        )}
        {pending ? "상품명·설명 쓰는 중…" : label}
      </button>
      {state.status === "error" && !pending ? (
        <p className={ui.error} role="alert">
          등록하지 못했어요. {state.message}
        </p>
      ) : null}
    </form>
  );
}
