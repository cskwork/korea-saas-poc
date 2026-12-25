import "server-only";
import { cookies } from "next/headers";
import { visitCookieOptions } from "@/core/workspace/visit";
import { idSchema } from "../domain/validation";

/** The bookings made on the public page from this browser, so the shop's link leads back to them. */
const COOKIE = "ysi_bookings";
const KEPT = 5;

export async function ownBookingIds(): Promise<string[]> {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  return value.split(".").filter((id) => idSchema.safeParse(id).success);
}

/** Only in server actions: a page that is already rendering can no longer set cookies. */
export async function rememberBooking(id: string): Promise<void> {
  const ids = [id, ...(await ownBookingIds()).filter((known) => known !== id)].slice(0, KEPT);
  (await cookies()).set(COOKIE, ids.join("."), await visitCookieOptions("/micro-saas"));
}
