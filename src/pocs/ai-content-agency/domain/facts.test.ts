import { describe, expect, it } from "vitest";
import { composeBrief, isRequestTopic, leftFromRequest, plainTopic, readFacts } from "./facts";
import { reviewDraft } from "./review";
import { countOpenChecks, withoutWorkMarks, writeTemplateDraft, type DraftBrief } from "./templates";

const pasta = "가격 18,000원, 1월 말까지만 판매. 통영 굴 사용. '최고' 같은 표현은 빼 주세요.";
const gukbap = "순대국밥 30년 했어요. 아침 6시에 문 열고 주차장 있어요. 젊은 손님도 왔으면 좋겠어요";

const brief = (overrides: Partial<DraftBrief>): DraftBrief => ({
  kind: "blog",
  topic: "겨울 한정 굴 크림 파스타 소개",
  tone: "friendly",
  length: "medium",
  keywords: ["연남동 파스타", "굴 크림 파스타"],
  clientName: "연남동 파스타집",
  industry: "F&B",
  ...overrides,
});

describe("readFacts", () => {
  it("finds prices, dates and what makes it special, and never the words to avoid", () => {
    const facts = readFacts(pasta);
    expect(facts.known).toEqual({ price: "18,000원", period: "1월 말까지만 판매" });
    expect(facts.points).toEqual(["통영 굴 사용"]);
  });

  it("reads a shop owner's plain sentences", () => {
    const facts = readFacts(gukbap);
    expect(facts.points).toEqual(["순대국밥 30년 했어요"]);
    expect(facts.known).toEqual({ hours: "아침 6시에 문 열어요", parking: "주차장 있어요" });
    expect(facts.audience).toBe("젊은 손님");
  });

  it("takes the fact out of a request sentence, and leaves writing directions alone", () => {
    expect(readFacts("30년째 한자리에서 장사한다는 점을 꼭 넣어 주세요.").points).toEqual(["30년째 한자리에서 장사"]);
    for (const direction of [
      "학부모 대상 원서 읽기 가이드. 레벨별 추천 방식, 학원 수업 소개는 짧게.",
      "수험생 학부모 대상. 효능을 단정하지 말고 생활 습관과 함께 소개.",
      "과장 없이, 성분과 사용감 중심으로.",
      "더 짧고 담백하게, 마지막에 예약 안내",
      "5–20인 팀이 회의록을 자동화하는 방법, 제품 홍보는 마지막에 짧게.",
      "검색광고와 학원 SNS용. 진료 안내 포함.",
      "월넛 원목 좌식 테이블 상세페이지. 자사 제품 언급은 한 문단 이내.",
      "사진은 제가 보내드릴게요.",
    ]) {
      const facts = readFacts(direction);
      expect(facts.points, direction).toEqual([]);
      expect(facts.known, direction).toEqual({});
    }
  });

  it("keeps a forbidden price out", () => {
    const facts = readFacts("가격은 쓰지 말아 주세요. 토종 콩만 써요.");
    expect(facts.leaveOut.has("price")).toBe(true);
    expect(facts.points).toEqual(["토종 콩만 써요"]);
  });

  it("reads the short answers back from one saved request", () => {
    const saved = composeBrief(
      {
        menu: "순대국밥 9,000원",
        pride: "새벽마다 육수를 끓여요",
        visit: "망원역 1번 출구 앞, 아침 6시부터",
        audience: "근처 직장인",
        avoid: "최고",
      },
      "포장도 가능",
    );
    const facts = readFacts(saved);
    expect(facts.menu).toBe("순대국밥");
    expect(facts.known).toEqual({ price: "9,000원", place: "망원역 1번 출구 앞", hours: "아침 6시부터" });
    expect(facts.points).toEqual(["새벽마다 육수를 끓여요", "포장도 가능"]);
    expect(facts.audience).toBe("근처 직장인");
  });
});

describe("nothing the client wrote is dropped without a word", () => {
  const bream = "방어는 매일 아침 노량진에서 가져와요. 육수는 새벽마다 직접 끓여요. 당산역 근처 아침 7시부터 밤 9시";

  it("keeps plain sentences whatever they end with", () => {
    for (const told of [
      "육수는 새벽마다 직접 끓여요",
      "김치는 직접 담가요",
      "한강이 보여요",
      "동네에서 유명함",
      "매장이 넓은 편이죠",
      "부부가 운영하는 집",
      "매일 새벽 시장에서 고른 재료",
      "조미료를 넣지 않아요",
      "조용한 분위기",
      "가게에 좋은 향이 나요",
      "매일 아침 7시에 빵을 구워요",
    ]) {
      const facts = readFacts(told);
      expect([facts.points, facts.known, facts.asides], told).toEqual([[told], {}, []]);
    }
  });

  it("tells a place from the hours when no comma stands between them", () => {
    const facts = readFacts(bream);
    expect(facts.points).toEqual(["방어는 매일 아침 노량진에서 가져와요", "육수는 새벽마다 직접 끓여요"]);
    expect(facts.known).toEqual({ place: "당산역 근처", hours: "아침 7시부터 밤 9시" });
    expect(readFacts(composeBrief({ visit: "당산역 근처 아침 7시부터 밤 9시" }, "")).known).toEqual(facts.known);
    expect(readFacts(composeBrief({ visit: "우체국 골목 2층 평일 10:00~20:00 주차 가능" }, "")).known).toEqual({
      place: "우체국 골목 2층",
      hours: "평일 10:00~20:00",
      parking: "주차 가능",
    });
    expect(readFacts("아침 7시부터 밤 9시까지 당산역 근처").known).toEqual({ place: "당산역 근처", hours: "아침 7시부터 밤 9시까지" });
    expect(readFacts(composeBrief({ visit: "아침 6시부터 망원시장 안" }, "")).known).toEqual({ place: "망원시장 안", hours: "아침 6시부터" });
    expect(readFacts(composeBrief({ visit: "문은 7시에 열어요" }, "")).known).toEqual({ hours: "문은 7시에 열어요" });
    expect(readFacts("당산역 3번 출구 02-123-4567").known).toEqual({ place: "당산역 3번 출구", phone: "02-123-4567" });
  });

  it.each([
    ["망원시장 안, 매일 11시~21시 (화요일 휴무)", "망원시장 안", "매일 11시~21시 (화요일 휴무)"],
    ["서울시 마포구 포은로 25, 매일 오전 10시부터 오후 8시까지 (월요일 쉼)", "서울시 마포구 포은로 25", "매일 오전 10시부터 오후 8시까지 (월요일 쉼)"],
    ["망원시장 안쪽 11:00-21:00 (라스트오더 20:30)", "망원시장 안쪽", "11:00-21:00 (라스트오더 20:30)"],
    ["당산역 근처 매일 아침 7시~밤 9시 (일요일은 쉬어요)", "당산역 근처", "매일 아침 7시~밤 9시 (일요일은 쉬어요)"],
    ["망원시장 안(매일 11시~21시, 화요일 휴무)", "망원시장 안", "매일 11시~21시, 화요일 휴무"],
    ["망원시장 안 (화요일 휴무) 11시~21시", "망원시장 안", "(화요일 휴무) 11시~21시"],
    ["매일 11시~21시 (월, 화 휴무) 망원시장 안", "망원시장 안", "매일 11시~21시 (월, 화 휴무)"],
    ["망원시장 안, 아침 6시부터 재료 떨어질 때까지", "망원시장 안", "아침 6시부터 재료 떨어질 때까지"],
    ["아침 6시부터 재료 소진 시까지 망원시장 안", "망원시장 안", "아침 6시부터 재료 소진 시까지"],
    ["망원시장 안, 월요일 빼고 매일 11시", "망원시장 안", "월요일 빼고 매일 11시"],
    ["망원시장 안, 월, 화 휴무, 11~21시", "망원시장 안", "월, 화 휴무, 11~21시"],
    ["영등포구 당산동 3가 12-3, 매일 11시부터 9시까지 하고 브레이크타임은 3시부터 5시예요", "영등포구 당산동 3가 12-3", "매일 11시부터 9시까지, 브레이크타임은 3시부터 5시"],
  ])("keeps the closing day with the hours: %s", (written, place, hours) => {
    expect(readFacts(composeBrief({ visit: written }, "")).known).toEqual({ place, hours });
    expect(readFacts(written)).toMatchObject({ known: { place, hours }, points: [], asides: [] });
  });

  it("gives what follows the hours to the place only when it looks like one", () => {
    const visit = (text: string) => readFacts(composeBrief({ visit: text }, "")).known;
    expect(visit("할머니 때부터 같은 자리, 아침 6시부터 재료 떨어질 때까지")).toEqual({ place: "할머니 때부터 같은 자리", hours: "아침 6시부터 재료 떨어질 때까지" });
    expect(visit("망원시장 안, 11시~21시, 다 팔리면 끝")).toEqual({ place: "망원시장 안", hours: "11시~21시, 다 팔리면 끝" });
    expect(visit("점심 11시반부터 저녁 9시까지 당산동")).toEqual({ place: "당산동", hours: "점심 11시반부터 저녁 9시까지" });
    expect(visit("우체국 골목 (2층), 11시~21시 (주차 가능)")).toEqual({ place: "우체국 골목 (2층)", hours: "11시~21시", parking: "주차 가능" });
    expect(visit("망원시장 안이에요. 매일 11시부터 9시까지 해요. 화요일은 쉬어요.")).toEqual({
      place: "망원시장 안",
      hours: "매일 11시부터 9시까지 해요, 화요일은 쉬어요",
    });
  });

  it("knows what the shop gives from what the client asks for", () => {
    for (const fact of ["반찬을 넉넉히 줘요", "아이들에게 사탕도 하나씩 줘요", "더 진한 국물이에요"]) expect(readFacts(fact)).toMatchObject({ points: [fact], asides: [] });
    for (const favour of ["더 짧게 써 줘요", "사진도 넣어 줘요"]) expect(readFacts(favour)).toMatchObject({ points: [], asides: [favour] });
  });

  it("does not take a discount or a delivery fee for the price", () => {
    expect(readFacts("배달비 무료, 월 2만원 할인")).toMatchObject({ known: {}, points: ["배달비 무료, 월 2만원 할인"] });
    expect(readFacts("주차 무료").known).toEqual({ parking: "주차 무료" });
  });

  it("hands favours, bans and questions to the editor instead of the copy", () => {
    const facts = readFacts("'최고', '1등' 같은 말은 빼 주세요. 메뉴판 사진도 넣어 주세요. 언제쯤 되나요? 감사합니다!");
    expect(facts.points).toEqual([]);
    expect(facts.asides).toEqual(["'최고', '1등' 같은 말은 빼 주세요", "메뉴판 사진도 넣어 주세요", "언제쯤 되나요?"]);
  });

  it("writes every fact into every kind and length, and the desk check names what an edit took out", () => {
    const notes = `${bream}\n주차 가능, 문의 02-123-4567, 가격 39,000원, 1월 말까지만 판매\n근처 직장인이 왔으면 좋겠어요`;
    for (const kind of ["blog", "product", "ad"] as const)
      for (const length of ["short", "medium", "long"] as const) {
        const { title, body } = writeTemplateDraft(brief({ kind, length, topic: "겨울 대방어 소개", notes, keywords: [] }));
        expect(leftFromRequest(notes, `${title}\n${body}`).facts, `${kind} ${length}`).toEqual([]);
        expect(body, `${kind} ${length}`).toContain("육수는 새벽마다 직접 끓여요");
      }
    const checks = reviewDraft({ kind: "blog", title: "겨울 대방어", body: "방어를 매일 아침 노량진에서 사 와요.", keywords: [], length: "short", request: notes });
    const lost = checks.find((check) => check.key === "facts");
    expect(lost?.text).toContain("육수는 새벽마다 직접 끓여요");
    expect(lost?.text).not.toContain("노량진");
  });
});

describe("topics that ask a favour", () => {
  it("are told apart from what to write about", () => {
    expect(isRequestTopic("우리 가게 홍보 좀 해주세요")).toBe(true);
    expect(isRequestTopic("성수동 소금빵, 새벽 6시에 굽는 이유")).toBe(false);
    expect(plainTopic("우리 가게 홍보 좀 해주세요")).toBeNull();
    expect(plainTopic("망원동 순대국밥 홍보 부탁드려요")).toBe("망원동 순대국밥");
    expect(plainTopic("겨울 한정 굴 크림 파스타 소개")).toBe("겨울 한정 굴 크림 파스타");
  });
});

describe("a draft written from a request", () => {
  it("says what the client already said and does not ask for it again", () => {
    const draft = writeTemplateDraft(brief({ notes: pasta }));
    for (const fact of ["18,000원", "통영 굴", "1월 말까지"]) expect(draft.body).toContain(fact);
    expect(draft.body).not.toContain("최고");
    expect(draft.body).not.toMatch(/소개를|소개에/);
    expect(countOpenChecks(draft.body)).toBeLessThan(countOpenChecks(writeTemplateDraft(brief({})).body));
    const checks = reviewDraft({ ...draft, kind: "blog", keywords: ["연남동 파스타", "굴 크림 파스타"], length: "medium" });
    expect(checks.some((check) => check.key === "stuffing")).toBe(false);
  });

  it("never turns a favour into the subject or a hashtag", () => {
    const { title, body } = writeTemplateDraft(
      brief({ topic: "우리 가게 홍보 좀 해주세요", notes: gukbap, keywords: [], clientName: "할머니순대국", industry: "생활/리빙" }),
    );
    for (const fact of ["30년", "순대국밥", "아침 6시", "주차장", "할머니순대국"]) expect(`${title}\n${body}`).toContain(fact);
    expect(`${title}\n${body}`).not.toMatch(/해주세요|평일 상담 시간/);
  });

  it("puts the facts into every kind of copy", () => {
    for (const kind of ["blog", "product", "ad"] as const) {
      expect(writeTemplateDraft(brief({ kind, notes: pasta })).body).toContain("18,000원");
    }
  });

  it("asks nothing about a price the client wants left out", () => {
    expect(writeTemplateDraft(brief({ length: "long", notes: "가격은 쓰지 말아 주세요." })).body).not.toContain("비용은");
  });
});

describe("what a client sees", () => {
  it("holds no work marks, no empty headings and no unanswered questions", () => {
    for (const kind of ["blog", "product", "ad"] as const) {
      const { body } = writeTemplateDraft(brief({ kind, length: "long", notes: pasta }));
      const clean = withoutWorkMarks(body);
      expect(clean).not.toContain("[확인 필요");
      expect(clean).toContain("18,000원");
      expect(clean).not.toMatch(/## [^\n]+\n\n(?:##|$)/);
      expect((clean.match(/^Q\./gm) ?? []).length).toBe((clean.match(/^A\./gm) ?? []).length);
    }
    expect(withoutWorkMarks("- 위치: [확인 필요: 주소]\n- 주차: 가능")).toBe("- 주차: 가능");
    expect(withoutWorkMarks("## 이용 안내\n\n- 위치: [확인 필요: 주소]\n\n또 만나요!")).toBe("또 만나요!");
    expect(withoutWorkMarks("그대로 둡니다.")).toBe("그대로 둡니다.");
  });
});

describe("the desk check on repeated words", () => {
  it("warns when a keyword is stuffed in, and stays quiet otherwise", () => {
    const check = (times: number) =>
      reviewDraft({
        kind: "blog",
        title: "굴 파스타",
        body: `${"굴 파스타 이야기를 이어서 적어 봅니다. ".repeat(times)}${"가".repeat(400)}`,
        keywords: ["굴 파스타"],
        length: "medium",
      }).find((c) => c.key === "stuffing");
    expect(check(14)?.text).toContain("굴 파스타 15번");
    expect(check(3)).toBeUndefined();
  });
});
