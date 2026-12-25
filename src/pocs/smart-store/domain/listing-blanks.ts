/**
 * Spots the copy leaves for the seller to fill in from the wholesaler's page, such as
 * "· 전성분: [도매처 상세페이지에서 확인해 입력]". A listing goes on sale only once none are left.
 */
export type ListingStage = "selling" | "preparing" | "paused";

const BLANK = /\[[^[\]\n]*입력\]/g;

export function countBlanks(description: string): number {
  return description.match(BLANK)?.length ?? 0;
}

/** What each blank asks for, in the order they appear: the words before it on its line. */
export function blankLabels(description: string): string[] {
  return [...description.matchAll(BLANK)].map((match, i) => {
    const line = description.slice(description.lastIndexOf("\n", match.index) + 1, match.index);
    const words = line.replace(BLANK, "").replace(/^[·\-\s]+|[:：\s]+$/g, "");
    return words || `빈칸 ${i + 1}`;
  });
}

/** Puts the answers into the blanks in order; an empty answer leaves its blank as it is. */
export function fillBlanks(description: string, answers: readonly string[]): string {
  let next = 0;
  return description.replace(BLANK, (blank) => answers[next++]?.trim().replace(/\s+/g, " ") || blank);
}

/** A listing that never sold and still has blanks is being prepared, not stopped. */
export function listingStage(listing: { status: "selling" | "paused"; description: string; stats?: { orders: number } }): ListingStage {
  if (listing.status === "selling") return "selling";
  return countBlanks(listing.description) > 0 && !listing.stats?.orders ? "preparing" : "paused";
}
