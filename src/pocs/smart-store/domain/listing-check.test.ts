import { describe, expect, it } from "vitest";
import { countBlanks } from "./listing-blanks";
import { checkListing } from "./listing-check";
import { templateListingCopy } from "./listing-copy";

const good = { title: "원목 스탠드 거울 전신 대형 북유럽", description: "원목 거울이에요.", keywords: ["원목 거울"] };
const states = (over: Partial<typeof good>) =>
  Object.fromEntries(checkListing({ ...good, ...over }).map((c) => [c.key, c.state]));

describe("checkListing", () => {
  it("passes copy that is ready to post", () => {
    expect(new Set(Object.values(states({})))).toEqual(new Set(["ok"]));
  });

  it("counts the blanks the template leaves, and only those", () => {
    const copy = templateListingCopy({ name: "국산 견과 30봉", category: "food" });
    expect(countBlanks(copy.description)).toBe(5);
    expect(countBlanks("[국내산] 견과\n[입력")).toBe(0);
    expect(states({ description: copy.description }).blanks).toBe("fix");
  });

  it("flags repeated words, promotional phrases and decoration in the title", () => {
    expect(states({ title: "거울 원목 거울 무료배송 ★대형★" })).toMatchObject({
      repeat: "fix",
      promo: "fix",
      symbols: "fix",
    });
    expect(states({ title: "가".repeat(51) }).length).toBe("fix");
    expect(states({ title: "거울" }).length).toBe("look");
  });

  it("names keywords the copy never uses, ignoring spacing and case", () => {
    const [keywords] = checkListing({ ...good, keywords: ["원목거울", "LED 조명"] }).filter((c) => c.key === "keywords");
    expect(keywords).toMatchObject({ state: "look" });
    expect(keywords.text).toContain("LED 조명");
    expect(keywords.text).not.toContain("원목거울");
    expect(states({ keywords: [] }).keywords).toBe("look");
  });
});
