import { describe, expect, it } from "vitest";
import { blankLabels, countBlanks, fillBlanks, listingStage } from "./listing-blanks";
import { templateListingCopy } from "./listing-copy";

const { description } = templateListingCopy({ name: "티트리 앰플", category: "beauty" });

describe("listing blanks", () => {
  it("asks for each blank by the words in front of it", () => {
    expect(blankLabels(description)).toEqual(["전성분", "용량·사용기한", "제조업자·책임판매업자", "사용 시 주의사항"]);
    expect(blankLabels("[소재를 입력]\n크기 [입력] 무게: [입력]")).toEqual(["빈칸 1", "크기", "크기  무게"]);
  });

  it("fills blanks in order and leaves the unanswered ones", () => {
    const filled = fillBlanks(description, ["정제수, 티트리잎수", "", " 30ml "]);
    expect(filled).toContain("· 전성분: 정제수, 티트리잎수");
    expect(filled).toContain("· 제조업자·책임판매업자: 30ml");
    expect(countBlanks(filled)).toBe(2);
    expect(fillBlanks("값: [입력]", ["$& 5천원"])).toBe("값: $& 5천원");
  });

  it("calls a listing with blanks 'preparing' until it is on sale, and 'paused' once it has sold", () => {
    expect(listingStage({ status: "paused", description })).toBe("preparing");
    expect(listingStage({ status: "paused", description, stats: { orders: 3 } })).toBe("paused");
    expect(listingStage({ status: "paused", description: "다 채웠어요" })).toBe("paused");
    expect(listingStage({ status: "selling", description })).toBe("selling");
  });
});
