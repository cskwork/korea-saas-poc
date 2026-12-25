import { describe, expect, it } from "vitest";
import { clientBook, type ClientOrder } from "./clients";
import { textFileName } from "./content";
import { diffSize, diffWords } from "./diff";
import { isMonth, monthlyReport, shiftMonth } from "./monthly-report";
import { reviewDraft, type ReviewInput } from "./review";
import { CONTENT_KINDS } from "./content";
import { writeTemplateDraft } from "./templates";

const clean: ReviewInput = {
  kind: "product",
  title: "원목 테이블 소개",
  body: `원목 테이블은 접어서 세워 둘 수 있어요.\n\n${"작은 방에도 잘 어울려요 ".repeat(35)}`,
  keywords: ["원목 테이블"],
  length: "medium",
};
const states = (over: Partial<ReviewInput>) =>
  Object.fromEntries(reviewDraft({ ...clean, ...over }).map((c) => [c.key, c.state]));

describe("reviewDraft", () => {
  it("passes finished copy", () => {
    expect(new Set(Object.values(states({})))).toEqual(new Set(["ok"]));
  });

  it("puts open [확인 필요] marks first, wherever they are", () => {
    const checks = reviewDraft({ ...clean, title: "[확인 필요: 상품명]", keywords: ["없는 말"] });
    expect(checks[0]).toMatchObject({ key: "blanks", state: "fix" });
  });

  it("holds search ads to 15 and 45 characters", () => {
    const body = (title: string) => `- 제목 (15자 이내): ${title}\n- 설명 (45자 이내): 지금 확인해 보세요.`;
    expect(states({ kind: "ad", body: body("가".repeat(15)) }).adLength).toBe("ok");
    const over = reviewDraft({ ...clean, kind: "ad", body: body("가".repeat(16)) });
    expect(over[0]).toMatchObject({ key: "adLength", state: "fix" });
    expect(over[0].text).toContain("16자예요");
  });

  it("points at wording that needs proof, not at ordinary words", () => {
    const claims = (body: string) => reviewDraft({ ...clean, body }).find((c) => c.key === "claims");
    expect(claims("업계 1위, 100% 완벽한 효과")?.text).toContain("업계 1위");
    expect(claims("부작용이 없습니다")?.state).toBe("look");
    expect(claims("오늘 최고기온은 3도예요. 단어 11위까지 외워요.")?.state).toBe("ok");
  });

  it("finds missing keywords and copied sentences", () => {
    expect(states({ keywords: ["원목 테이블", "좌식"] }).keywords).toBe("look");
    expect(states({ keywords: ["방에도"] }).titleKeyword).toBe("look");
    expect(states({ body: "같은 문장을 그대로 붙여 넣었어요. 같은 문장을 그대로 붙여 넣었어요." }).repeats).toBe("look");
  });

  it("finds no copied sentence or unproven claim in the template writer's own drafts", () => {
    for (const kind of CONTENT_KINDS) {
      for (const tone of ["friendly", "professional", "emotional", "witty"] as const) {
        const keywords = ["좌식 테이블"];
        const draft = writeTemplateDraft({ kind, topic: "원목 좌식 테이블", tone, length: "long", keywords });
        const found = reviewDraft({ kind, ...draft, keywords, length: "long" });
        expect(found.filter((c) => ["claims", "repeats", "adLength"].includes(c.key) && c.state !== "ok")).toEqual([]);
      }
    }
  });
});

describe("diffWords", () => {
  const rebuild = (parts: ReturnType<typeof diffWords>, skip: string) =>
    parts.filter((p) => p.type !== skip).map((p) => p.text).join("");

  it("marks changed words and rebuilds both versions exactly", () => {
    const before = "소금빵은 [확인 필요: 시간]에 구워요.\n\n버터를 넣어요.";
    const after = "소금빵은 새벽 6시에 구워요.\n\n고메 버터를 넣어요.";
    const parts = diffWords(before, after);
    expect(rebuild(parts, "added")).toBe(before);
    expect(rebuild(parts, "removed")).toBe(after);
    expect(parts.some((p) => p.type === "same" && p.text.includes("구워요."))).toBe(true);
    expect(diffSize(parts).added).toBeGreaterThan(0);
  });

  it("reads a rewritten sentence as one removal and one addition", () => {
    expect(diffWords("작은 팀을 위한 글이에요", "우리 팀을 아끼는 글이에요").map((p) => p.type)).toEqual([
      "removed",
      "added",
      "same",
    ]);
  });

  it("handles identical, empty and very long texts", () => {
    expect(diffWords("같아요", "같아요")).toEqual([{ type: "same", text: "같아요" }]);
    expect(diffWords("", "새 글")).toEqual([{ type: "added", text: "새 글" }]);
    const long = (word: string) => Array.from({ length: 3000 }, (_, i) => `${word}${i}`).join(" ");
    const parts = diffWords(long("가"), long("나"));
    expect(rebuild(parts, "added")).toBe(long("가"));
  });
});

const order = (number: number, over: Partial<ClientOrder> = {}): ClientOrder => ({
  id: `o${number}`,
  number,
  clientName: "밀과결 베이커리",
  industry: "F&B",
  contactName: "",
  contactEmail: "",
  topic: "소금빵",
  kind: "blog",
  status: "delivered",
  keywords: ["소금빵"],
  tone: "friendly",
  length: "short",
  createdOn: "2026-11-28",
  dueDate: "2026-12-02",
  deliveredOn: "2026-12-02",
  delivered: { title: "소금빵 이야기", characters: 700 },
  ...over,
});
const open = { status: "writing", deliveredOn: null, delivered: null } as const;

describe("clientBook", () => {
  it("joins one client's orders across spacing, keeping the latest contact that was filled in", () => {
    const [client, ...rest] = clientBook([
      order(1, { contactName: "한지윤" }),
      order(2, { clientName: " 밀과결  베이커리 ", ...open, dueDate: "2026-12-30", keywords: ["식빵", "소금빵"] }),
    ]);
    expect(rest).toEqual([]);
    expect(client).toMatchObject({ name: "밀과결 베이커리", contactName: "한지윤", open: 1, nextDue: "2026-12-30", characters: 700 });
    expect(client.keywords[0]).toBe("소금빵");
    expect(client.orders.map((o) => o.number)).toEqual([2, 1]);
  });

  it("lists clients with open work first", () => {
    const names = clientBook([order(1, { clientName: "가", ...open }), order(5, { clientName: "나" })]).map((c) => c.name);
    expect(names).toEqual(["가", "나"]);
  });
});

describe("monthlyReport", () => {
  const today = "2026-12-25";
  const orders = [
    order(1),
    order(2, { clientName: "온담한의원", deliveredOn: "2026-12-05", kind: "ad" }),
    order(3, { deliveredOn: "2026-11-30" }),
    order(4, { createdOn: "2026-12-20", ...open }),
  ];

  it("counts what was delivered in the month, with late days against the due date", () => {
    const report = monthlyReport(orders, { month: "2026-12", client: null, today });
    expect(report.deliveries.map((d) => [d.number, d.lateBy])).toEqual([[1, 0], [2, 3]]);
    expect(report).toMatchObject({ received: 1, characters: 1400, previous: "2026-11", next: null });
    expect(report.performance.onTimeRate).toBe(0.5);
  });

  it("narrows to one client but keeps the other choices", () => {
    const report = monthlyReport(orders, { month: "2026-12", client: "온담한의원", today });
    expect(report.deliveries).toHaveLength(1);
    expect(report.clients).toEqual(["밀과결 베이커리", "온담한의원"]);
  });

  it("steps over the year and reads only real months", () => {
    expect([shiftMonth("2026-12", 1), shiftMonth("2026-01", -1)]).toEqual(["2027-01", "2025-12"]);
    expect([isMonth("2026-12"), isMonth("2026-13"), isMonth(undefined)]).toEqual([true, false, false]);
  });
});

describe("textFileName", () => {
  it("drops characters a file system refuses", () => {
    expect(textFileName('소금빵 "새벽": 6/7시?')).toBe("소금빵 새벽 6 7시.txt");
    expect(textFileName("///")).toBe("원고.txt");
  });
});
