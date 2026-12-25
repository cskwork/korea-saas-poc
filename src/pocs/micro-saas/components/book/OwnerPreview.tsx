"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Icon } from "../world/Icon";
import { useToast } from "../world/Toast";
import ui from "../world/ui.module.css";
import styles from "./book.module.css";

const KEY = "yeyakitda-owner-preview";
const subscribe = () => () => {};

/** True in a tab the owner opened from the console (`?preview=1`); it stays so while they click through. */
function isOwnerPreview(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("preview")) sessionStorage.setItem(KEY, "1");
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** The owner's tools on the customer's page. A customer with the shop's link never sees them. */
export function OwnerPreview() {
  const toast = useToast();
  const shown = useSyncExternalStore(subscribe, isOwnerPreview, () => false);
  if (!shown) return null;
  const copyLink = async () => {
    const url = `${window.location.origin}/micro-saas/book`;
    try {
      await navigator.clipboard.writeText(url);
      toast("예약 링크를 복사했어요. 손님께 보내 주세요.");
    } catch {
      toast(`복사하지 못했어요. 주소: ${url}`, { tone: "error" });
    }
  };
  return (
    <div className={styles.ownerBar}>
      <p>사장님만 보이는 미리보기 줄</p>
      <Link href="/micro-saas" className={`${ui.btn} ${ui.line} ${ui.small}`}>
        <Icon name="left" />
        <span>사장님 화면</span>
      </Link>
      <button type="button" className={`${ui.btn} ${ui.line} ${ui.small}`} onClick={copyLink}>
        <Icon name="copy" />
        <span>예약 링크 복사</span>
      </button>
    </div>
  );
}
