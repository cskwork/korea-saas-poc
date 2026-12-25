"use client";

import { useSyncExternalStore } from "react";

/**
 * Unsaved writing, kept in this browser as it is typed: leaving a page, a reload or a dead
 * battery costs nothing. Storage can be full or blocked; typing then goes on without a copy.
 */

const PREFIX = "geulpum:kept:";
const SENT = "geulpum:sent";

export function readKept<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function keep(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // No room or no permission: nothing to do that would help the person typing.
  }
}

export function dropKept(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {}
}

/** Remembers which kept form is on its way; the page it lands on clears it with `clearSent`. */
export function markSent(key: string): void {
  try {
    window.sessionStorage.setItem(SENT, key);
  } catch {}
}

export function clearSent(): void {
  try {
    const key = window.sessionStorage.getItem(SENT);
    if (key) dropKept(key);
    window.sessionStorage.removeItem(SENT);
  } catch {}
}

const subscribe = () => () => {};

/** False while server HTML is being taken over, true from then on: browser storage is readable. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
