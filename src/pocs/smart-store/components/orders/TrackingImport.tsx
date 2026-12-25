"use client";

import { useActionState, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import clsx from "clsx";
import { Download, FileUp, LoaderCircle, Truck } from "lucide-react";
import { idleState, type ActionState } from "@/core/actions";
import { formatNumber } from "@/core/format";
import { COURIERS, formatTrackingNumber, sampleTrackingNumber } from "../../domain/orders";
import { formatOrderNo, purchaseCsv, type PurchaseOrder } from "../../domain/purchase";
import { TRACKING_SHEET_MAX_LENGTH, parseTrackingSheet } from "../../domain/tracking-sheet";
import { importTracking } from "../../server/actions";
import { EmptyState } from "../ui/EmptyState";
import { TextAreaField } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Slip } from "../ui/Slip";
import { useToast } from "../ui/Toast";
import ui from "../ui/ui.module.css";
import { downloadCsv, readTextFile } from "./download";
import styles from "./purchase.module.css";

type ImportResult = { shipped: number; skipped: number[] };

/** Paste or open the wholesaler's tracking list, check every row, then ship them all. */
export function TrackingImport({ orders }: { orders: PurchaseOrder[] }) {
  const id = useId();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [state, submit, pending] = useActionState(async (previous: ActionState<ImportResult>, formData: FormData) => {
    const result = await importTracking(previous, formData);
    if (result.status === "success") {
      // Lines that could not be used stay in the box, with their reasons in the list below.
      const skipped = new Set(result.data?.skipped);
      setSheet((current) => (skipped.size > 0 ? current.split(/\r\n|\r|\n/).filter((_, i) => skipped.has(i + 1)).join("\n") : ""));
      setLeft(skipped.size);
      if (result.message && skipped.size === 0) toast(result.message);
    }
    return result;
  }, idleState);

  const rows = useMemo(() => parseTrackingSheet(sheet.slice(0, TRACKING_SHEET_MAX_LENGTH), orders), [sheet, orders]);
  const byId = useMemo(() => new Map(orders.map((order) => [order.id, order])), [orders]);
  const ready = rows.filter((row) => row.ok).length;
  const serverErrors = state.status === "error" ? (state.fieldErrors?.sheet ?? [state.message]) : undefined;

  if (orders.length === 0 && sheet.trim() === "") {
    return (
      <Slip flush>
        <EmptyState title="송장을 기다리는 주문이 없어요.">
          위에서 발주를 확인하면 그 주문들의 송장을 여기에 한꺼번에 넣을 수 있어요.
        </EmptyState>
      </Slip>
    );
  }

  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > TRACKING_SHEET_MAX_LENGTH * 3) {
      setFileError("파일이 너무 커요. 송장이 든 부분만 복사해 붙여 넣어 주세요.");
      return;
    }
    setFileError(null);
    setSheet(await readTextFile(file));
  };

  const fillSample = () =>
    setSheet(
      orders
        .map((order, index) => [formatOrderNo(order.orderNo), COURIERS[index % COURIERS.length], sampleTrackingNumber(Math.random())].join("\t"))
        .join("\n"),
    );

  return (
    <Slip>
      <form action={submit} className={styles.import} noValidate>
        <div className={styles.importTools}>
          <button type="button" className={clsx(ui.btn, ui.btnSm)} onClick={() => downloadCsv("송장-대기-주문.csv", purchaseCsv(orders))}>
            <Download size={14} strokeWidth={2} aria-hidden /> 송장 칸이 빈 CSV 받기
          </button>
          <button type="button" className={clsx(ui.btn, ui.btnSm)} onClick={() => fileInput.current?.click()}>
            <FileUp size={14} strokeWidth={2} aria-hidden /> 채운 CSV 열기
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            className={ui.visuallyHidden}
            aria-label="채운 CSV 파일"
            tabIndex={-1}
            onChange={openFile}
          />
          <button type="button" className={clsx(ui.btn, ui.btnGhost, ui.btnSm)} onClick={fillSample}>
            샘플 송장 채우기
          </button>
        </div>
        <TextAreaField
          id={`${id}-sheet`}
          name="sheet"
          label="송장 목록"
          hint="한 줄에 주문번호, 택배사, 송장번호를 적어요. 엑셀에서 복사해 붙여 넣거나 띄어쓰기로 나눠 직접 적어도 돼요."
          rows={6}
          spellCheck={false}
          className={styles.sheetField}
          placeholder={orders[0] ? `${formatOrderNo(orders[0].orderNo)}  CJ대한통운  송장번호` : undefined}
          value={sheet}
          onChange={(event) => setSheet(event.target.value)}
          errors={serverErrors}
        />
        {fileError ? <Notice tone="error">{fileError}</Notice> : null}

        {state.status === "success" && left > 0 && rows.length > 0 ? (
          <Notice tone="info">
            {state.message} 나머지 {left}줄은 아직 등록되지 않았어요. 아래 이유를 보고 고친 뒤 다시 눌러 주세요.
          </Notice>
        ) : null}

        {rows.length > 0 ? (
          <div className={styles.preview}>
            <p className={styles.previewCount} role="status">
              {formatNumber(rows.length)}줄 가운데 <strong>{formatNumber(ready)}줄</strong>을 등록할 수 있어요.
            </p>
            <ol className={styles.previewRows} tabIndex={0} aria-label="송장 미리보기">
              {rows.map((row) => (
                <li key={row.line} className={clsx(styles.previewRow, !row.ok && styles.previewBad)}>
                  <span className={styles.previewLine}>{row.line}줄</span>
                  <span className={styles.previewOrder}>
                    {row.ok ? `${byId.get(row.id)?.customerName} · ${byId.get(row.id)?.itemName}` : row.orderNo ? formatOrderNo(row.orderNo) : "주문번호 없음"}
                  </span>
                  <span className={styles.previewResult}>
                    {row.ok ? `${row.courier} ${formatTrackingNumber(row.trackingNumber)}` : row.problem}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <button
          type="submit"
          className={clsx(ui.btn, ui.btnPop, styles.shipAll)}
          disabled={pending || ready === 0}
          aria-busy={pending || undefined}
        >
          {pending ? (
            <LoaderCircle size={16} className={ui.spin} aria-hidden />
          ) : (
            <Truck size={16} strokeWidth={2} aria-hidden />
          )}
          {ready > 0 ? `${formatNumber(ready)}건 발송 처리` : "발송 처리"}
        </button>
      </form>
    </Slip>
  );
}
