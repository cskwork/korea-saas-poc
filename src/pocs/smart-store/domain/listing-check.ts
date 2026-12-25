import { PROMOTIONAL_WORDS, TITLE_MAX_LENGTH, TITLE_SYMBOLS } from "./listing-copy";

/**
 * What to look at before the copy goes into 스마트스토어센터. The rules are the
 * tool's own writing rules (see ./listing-copy), not Naver's ranking formula.
 */
export interface ListingCheck {
  key: "blanks" | "length" | "repeat" | "promo" | "symbols" | "keywords";
  /** fix = finish this first, look = worth another look, ok = nothing to do. */
  state: "fix" | "look" | "ok";
  text: string;
}

const TITLE_SHORT = 12;
const BLANK = /\[[^[\]\n]*입력\]/g;

/** Spots the template left for the seller to fill in from the wholesaler's page. */
export function countBlanks(description: string): number {
  return description.match(BLANK)?.length ?? 0;
}

export function checkListing({
  title,
  description,
  keywords,
}: {
  title: string;
  description: string;
  keywords: readonly string[];
}): ListingCheck[] {
  const words = title.split(/\s+/).filter(Boolean);
  const lower = words.map((word) => word.toLowerCase());
  const repeated = [...new Set(words.filter((_, i) => lower.indexOf(lower[i]) !== i))];
  const promos = PROMOTIONAL_WORDS.filter((word) => title.includes(word));
  const symbols = [...new Set(title.match(TITLE_SYMBOLS) ?? [])];
  const blanks = countBlanks(description);
  const copy = `${title} ${description}`.toLowerCase().replace(/\s+/g, "");
  const missing = keywords.filter((keyword) => !copy.includes(keyword.toLowerCase().replace(/\s+/g, "")));

  return [
    blanks > 0
      ? { key: "blanks", state: "fix", text: `상세설명에 채울 곳이 ${blanks}곳 남았어요. 도매처 페이지에서 확인해 적어 주세요.` }
      : { key: "blanks", state: "ok", text: "상세설명에 빈칸이 없어요." },
    title.length > TITLE_MAX_LENGTH
      ? { key: "length", state: "fix", text: `상품명이 ${title.length}자예요. ${TITLE_MAX_LENGTH}자 안으로 줄여 주세요.` }
      : title.trim().length < TITLE_SHORT
        ? { key: "length", state: "look", text: `상품명이 ${title.trim().length}자로 짧아요. 재질, 용도, 크기 중 하나를 더해 보세요.` }
        : { key: "length", state: "ok", text: `상품명 길이가 알맞아요(${title.length}자).` },
    repeated.length > 0
      ? { key: "repeat", state: "fix", text: `상품명에 같은 단어가 두 번 있어요: ${repeated.join(", ")}` }
      : { key: "repeat", state: "ok", text: "상품명에 겹치는 단어가 없어요." },
    promos.length > 0
      ? { key: "promo", state: "fix", text: `상품명에서 홍보 문구를 빼 주세요: ${promos.join(", ")}` }
      : { key: "promo", state: "ok", text: "상품명에 홍보 문구가 없어요." },
    ...(symbols.length > 0
      ? [{ key: "symbols", state: "fix", text: `상품명에서 기호를 빼 주세요: ${symbols.join(" ")}` } as const]
      : []),
    keywords.length === 0
      ? { key: "keywords", state: "look", text: "검색 키워드가 없어요. 키워드 화면에서 골라 넣어 보세요." }
      : missing.length > 0
        ? { key: "keywords", state: "look", text: `상품명과 설명에 아직 안 쓴 키워드예요: ${missing.join(", ")}` }
        : { key: "keywords", state: "ok", text: "키워드가 모두 상품명이나 설명에 들어 있어요." },
  ];
}
