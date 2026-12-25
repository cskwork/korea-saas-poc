import "server-only";
import { cookies, headers } from "next/headers";
import type { Stored } from "@/core/modules/visitor-copy";
import {
  SAMPLE_COOKIE,
  WORKSPACE_COOKIE,
  WORKSPACE_COOKIE_MAX_AGE,
  formatSampleTime,
  isWorkspaceId,
  parseSampleTime,
  startOfSeoulDay,
  type SampleTime,
} from "./constants";

/**
 * What a visitor changed in a module travels in that module's own cookies (path `/<module>`), so it
 * survives reloads and any server instance can show it. HttpOnly: page scripts never see it.
 */
const CHANGES_COOKIE = "ksp_changes";
/** Browsers cap one cookie at 4 KB, and servers cap all request headers at 16 KB. */
const PART_LENGTH = 3_700;
const PARTS = 3;
const HEAD_LENGTH = 40;
export const MAX_CHANGES_LENGTH = PART_LENGTH * PARTS - HEAD_LENGTH;

const partName = (i: number) => `${CHANGES_COOKIE}_${i}`;

export async function readSampleTime(): Promise<SampleTime> {
  const jar = await cookies();
  const known = isWorkspaceId(jar.get(WORKSPACE_COOKIE)?.value);
  return (
    (known && parseSampleTime(jar.get(SAMPLE_COOKIE)?.value)) || { at: startOfSeoulDay(Date.now()), inDatabase: known }
  );
}

export async function readStored(): Promise<Stored | undefined> {
  const jar = await cookies();
  let value = "";
  for (let i = 0; i < PARTS; i++) value += jar.get(partName(i))?.value ?? "";
  const match = /^(\d+)\.([a-z0-9]+)\.([0-9a-f]*)\.(t?)\.([\w-]*)$/.exec(value);
  if (!match) return undefined;
  const [, revision, at, hash, standIn, payload] = match;
  return { revision: Number(revision), at: parseInt(at, 36), hash, standIn: standIn === "t", payload };
}

/** Only in server actions: a page that is already rendering can no longer set cookies. */
export async function writeStored(moduleId: string, stored: Stored | null): Promise<void> {
  const value = stored
    ? [stored.revision, stored.at.toString(36), stored.hash, stored.standIn ? "t" : "", stored.payload].join(".")
    : "";
  const jar = await cookies();
  const options = await visitCookieOptions(`/${moduleId}`);
  for (let i = 0; i < PARTS; i++) {
    const part = value.slice(i * PART_LENGTH, (i + 1) * PART_LENGTH);
    if (part) jar.set(partName(i), part, options);
    else if (jar.has(partName(i))) jar.set(partName(i), "", { ...options, maxAge: 0 });
  }
}

export async function writeSampleTime(time: SampleTime): Promise<void> {
  (await cookies()).set(SAMPLE_COOKIE, formatSampleTime(time), await visitCookieOptions("/"));
}

export async function visitCookieOptions(path: string) {
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  return { httpOnly: true, sameSite: "lax" as const, secure, path, maxAge: WORKSPACE_COOKIE_MAX_AGE };
}
