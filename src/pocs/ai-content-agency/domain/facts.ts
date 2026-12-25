import { josa } from "./korean";

/**
 * What a client already told us, read out of the request so a draft can say it instead
 * of asking again. Only words the client wrote are used; nothing is filled in or guessed.
 */

export const BRIEF_QUESTIONS = [
  { key: "menu", label: "대표 메뉴·상품", question: "대표 메뉴나 상품은 무엇인가요?", example: "예: 순대국밥 9,000원" },
  { key: "pride", label: "자랑할 점", question: "가게 자랑을 한 가지만 꼽는다면요?", example: "예: 30년째 새벽마다 육수를 끓여요" },
  { key: "visit", label: "위치·영업시간", question: "어디에 있고, 언제 여나요?", example: "예: 망원역 1번 출구 앞, 아침 6시부터" },
  { key: "audience", label: "와 주었으면 하는 손님", question: "누가 와 주면 좋겠나요?", example: "예: 근처 직장인, 젊은 손님" },
  { key: "avoid", label: "쓰지 말 것", question: "쓰지 말아야 할 말이 있나요?", example: "예: ‘최고’, 할인 이야기" },
] as const;

export type BriefQuestionKey = (typeof BRIEF_QUESTIONS)[number]["key"];
export type BriefAnswers = Partial<Record<BriefQuestionKey, string>>;

/** Short answers and the free text, joined into the one request the order keeps. */
export function composeBrief(answers: BriefAnswers, free: string): string {
  const lines = BRIEF_QUESTIONS.flatMap(({ key, label }) => {
    const answer = answers[key]?.replace(/\s+/g, " ").trim();
    return answer ? [`${label}: ${answer}`] : [];
  });
  return [...lines, free.trim()].filter(Boolean).join("\n");
}

const FACT_LABEL = {
  phone: "전화",
  price: "가격",
  hours: "운영 시간",
  place: "위치",
  parking: "주차",
  period: "기간",
} as const;
export type FactKey = keyof typeof FACT_LABEL;

export interface BriefFacts {
  /** Facts with a fixed place in the copy, in the client's words. */
  known: Partial<Record<FactKey, string>>;
  /** Everything else worth telling a reader, one line each. */
  points: string[];
  menu: string | null;
  audience: string | null;
  /** Facts the client asked to leave out. */
  leaveOut: ReadonlySet<FactKey>;
  /** What the client wrote about the writing itself (favours, bans, questions): never copy, always shown to the editor. */
  asides: string[];
}

const PATTERN: Record<FactKey, RegExp> = {
  phone: /(?<!\d)0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)|(?<!\d)1\d{3}-\d{4}(?!\d)/,
  price: /\d[\d,]*\s*(?:천|만|만\s*\d+천)?\s*원|(?:가격|요금|이용|입장|수강|참가|체험)\S*\s*무료/,
  hours: /(?<!\d)\d{1,2}\s*(?:시(?!간)|:\d{2})|24시간\s*(?:영업|운영|오픈|열|무인|$)|연중무휴|휴무|쉬는 날|쉬어요|쉽니다|(?:요일|휴일|명절)\S*\s*쉼(?![가-힣])|(?:매일|평일|주말|요일)\S*\s*(?:영업|운영|오픈|열어)/,
  place:
    /주소|위치|번 출구|[가-힣]{2,}역(?:\s|에서|$)|[가-힣]{2,}(?:로|길)\s?\d+|[가-힣]+[동리]\s?(?:\d가\s?)?\d+-\d+|[가-힣]+구 [가-힣]+동(?:\s|$)|(?:시장|건물|골목|상가|[동읍면리])\s?(?:안|앞|옆|입구|근처)?에 (?:있|위치)|(?:시장|건물|골목|상가)\s?안(?:쪽)?$|(?:\s|^)(?:근처|앞|옆|맞은편|건너편|사거리)(?:에\s?있\S*)?$/,
  parking: /주차/,
  period: /\d{1,2}월\s*(?:\d{1,2}일|초|중순|말)?\s*(?:까지|부터)|\d{1,2}일\s*(?:까지|부터)|이번 (?:주|달)까지|한정 판매|기간 한정/,
};
/** Money that is not what the thing costs. */
const NOT_PRICE = /할인|세일|적립|쿠폰|이벤트|(?:배달|배송|택배)\s?(?:비|료)|이상\s*(?:구매|주문)/;
/** The first one that fits names the clause: "주차 무료" is about parking, not the price. */
const KEYS: FactKey[] = ["phone", "parking", "price", "hours", "place", "period"];

const FORBID =
  /(?:쓰|넣|말하|적|언급하|단정하|강조하|올리|보이|하)지\s*(?:말|마|않(?:게|도록|았으면|으면))|말아\s?(?:주|줘)|빼\s?(?:주|줘|달)|(?:빼고|제외(?:하고)?)(?:$|.*(?:주세요|줘요?|부탁))|금지$|피해\s?(?:주|줘)|비워\s?(?:두|주)|없이\s*(?:써|적어|부탁)/;
/** "넉넉히 줘요" is what the shop gives, not a favour. */
const REQUEST = /(?:주세요|주십시오|주시면|(?<!(?:히|씩|많이|듬뿍|가득)\s?)줘요|줘|부탁\S*|바랍니다|바라요|달라고\S*|주시길\S*)$/;
const WISH = /(?:왔으면|오셨으면|찾아왔으면|(?:오면|찾아 ?주면)(?=\s*(?:정말\s*)?(?:좋겠|해요|합니다|$)))|좋겠(?:어요|습니다|네요)?$|싶(?:어요|습니다)$/;
/** A clause that already says something by itself, so it does not belong to the favour after it. */
const STATEMENT = /(?:요|니다|죠|있음|없음|유명함|사용|판매|제공|가능|완비|포장|배달|만듦|운영)$/;
/** Notes about how to write, not about the business. */
const DIRECTION = new RegExp(
  [
    "(?:광고|상세\\s?페이지|포스팅|콘텐츠|메시지|게시물|표기|언급|글|문구|카피|제목|문장|문단|마무리|표현|결론|키워드|소개|설명|안내|톤|말투|느낌|위주|중심|강조|방법|이유|가이드|대상|방식)(?:으로|로)?$",
    "(?:블로그|인스타\\S*|SNS|피드|홍보|광고|게시|마케팅|상세페이지)용$",
    "(?:분위기|스타일)로$",
    "(?<!(?:식|음료|세금|부가세|비|세트|반찬|디저트|재료)\\s?)포함$",
    "(?:\\d+|한|두|세)\\s*(?:자|줄|문장|문단|개)\\s*(?:이내|정도|내외|안팎)(?:로)?$",
    "(?:짧|길|밝|쉽|재미있|재밌|간단하|간결하|담백하|친근하|친절하|정중하|따뜻하|차분하|발랄하|경쾌하|솔직하|진솔하|유쾌하|세련되|산뜻하|깔끔하|자세하|자세히|심플하|편안하|부드럽|자연스럽|고급스럽)게?$",
    "^(?:더|좀 더|조금 더|다시)\\s(?!.*(?:이에요|예요|입니다)$)",
    "^과장 없이$",
    "https?:|www\\.",
  ].join("|"),
);
/** Small talk and "nothing to say": no fact, no request. */
const COURTESY =
  /^(?:안녕하세요|안녕하십니까|반갑습니다|감사(?:합니다|해요|드려요|드립니다)|고맙습니다|고마워요|수고하세요|수고 ?많으세요|잘 부탁\S*|부탁\S*|없음|없어요|없습니다|모름|몰라요|(?:잘 )?모르겠\S*|(?:딱히|특별히|아직) 없\S*|글쎄\S*|.*말은? 없\S*|네|예|-+)$/;
/** Said to the agency, not to its readers. */
const TO_THE_DESK = /게요$|\?$|(?:있|없|하|되|주시)나요$|까요$|[은는인한]가요$/;

const strip = (text: string) =>
  text
    .replace(/^(?:그리고|또|또한|그래서|그런데|참고로)\s+/, "")
    .replace(/^[-•·*\s]+/, "")
    .replace(/[\s.!~^ㅎㅋㅠㅜ]+$/, "")
    .trim();

/** "…라는 점을 꼭 넣어 주세요" → the part that is a fact. */
function withoutRequest(clause: string): string {
  return clause
    .replace(
      /\s*(?:(?:이?라|다|한다|된다|있다)는\s*)?(?:(?:내용|점|이야기|얘기|사실|말|걸|것|문구)?(?:을|를|도|은|는)?)?\s*(?:꼭\s*|함께\s*|같이\s*)?(?:넣어|강조해|소개해|알려|써|적어|언급해|포함해|살려|홍보해)\s*(?:주세요|주십시오|주시면\S*|줘요|줘)$/,
      "",
    )
    .trim();
}

const ENDINGS: [RegExp, string][] = [
  [/열고$/, "열어요"],
  [/닫고$/, "닫아요"],
  [/있고$/, "있어요"],
  [/없고$/, "없어요"],
  [/하고$/, "해요"],
  [/이고$/, "이에요"],
  [/쉬고$/, "쉬어요"],
  [/팔고$/, "팔아요"],
  [/끓이고$/, "끓여요"],
  [/만들고$/, "만들어요"],
  [/담그고$/, "담가요"],
  [/굽고$/, "구워요"],
  [/쓰고$/, "써요"],
];
const finish = (clause: string) => {
  const ending = ENDINGS.findLast(([pattern]) => pattern.test(clause));
  return ending ? clause.replace(ending[0], ending[1]) : clause;
};

const typeOf = (clause: string) =>
  KEYS.find((key) => PATTERN[key].test(clause) && !(key === "price" && NOT_PRICE.test(clause)));

/** What stands in brackets belongs to the words before it, so no line is cut inside them. */
const OUTSIDE = String.raw`(?![^()[\]]*[)\]])`;
const SENTENCE_END = new RegExp(String.raw`(?<=[.!?~]|[아어여해워와봐려돼춰가셔]요|이에요|예요|네요|거든요|니다)\s+${OUTSIDE}`);
const CLAUSE_END = new RegExp(String.raw`(?:(?<!(?:^|[\s,([])[월화수목금토일]),(?!\d{3})\s*|\s+/\s+|(?<=말고)\s+)${OUTSIDE}`);
const JOINT = new RegExp(String.raw`^(.+(?:열|닫|있|없|하|이|쉬|팔)고)\s+${OUTSIDE}(.+)$`);

/** Sentences of a line; a missing full stop after "…어요" still ends one. */
const sentencesOf = (line: string) => line.split(SENTENCE_END);

/** The parts of a sentence that say separate things. */
function clausesOf(sentence: string): string[] {
  const parts = sentence.split(CLAUSE_END).filter((part) => part.trim());
  return parts.flatMap((part) => {
    const joint = part.match(JOINT);
    const [first, second] = joint ? [typeOf(joint[1]), typeOf(joint[2])] : [];
    return joint && first && second && first !== second ? [finish(joint[1]), joint[2]] : [part];
  });
}

interface Piece {
  /** Null for something worth telling that has no fixed place. */
  key: FactKey | null;
  text: string;
}

const CLOCK = /^[~\-–]?(?:새벽|아침|오전|낮|점심|오후|저녁|밤|[ap]m)?(?:\d{1,2}[~\-–])?\d{1,2}(?:시(?!간)|:\d{2})|^24시간|^연중무휴|^휴무/i;
const TIME_WORD =
  /^[~\-–]?(?:매일|매주|매달|매월|격주|(?:첫|둘|셋|넷)째|마지막|주|평일|주말|휴일|공휴일|명절|[월화수목금토일](?:[~\-–·/]?[월화수목금토일])*(?:요일)?|새벽|아침|오전|낮|점심|오후|저녁|밤|자정|정오|[ap]m|(?:영업|운영)(?:시간)?|시간|빼고|제외(?:하고)?|\d{1,2}분\S*|반|~|-|–)?(?:은|는|에|엔|에는|만|과|와|부터|까지|:)?$/i;
const OPENING = /^(?:문|열\S*|닫\S*|영업\S*|운영\S*|오픈\S*|마감\S*|쉬\S*|쉽\S*|쉼|휴무\S*|해요|합니다|이에요|예요|입니다)$/;
const ABOUT_OPENING = /열|닫|영업|운영|오픈|마감|휴무|쉬|쉽|쉼|소진|떨어[질지]|진료|수업|상담|라스트|브레이크/;
/** Words an address or a way there is made of. Wider than PATTERN.place: only asked of the where-and-when answer. */
const SPOT =
  /(?<!이|자|운|활|행)동(?:\s|에|$)|\d가(?:\s|$)|[가-힣]{2,}[구군] [가-힣]|\d\s?층|지하|출구|도보|시장|골목|상가|건물|빌딩|백화점|마트|아파트|공원|정류장|사거리|(?:근처|앞|옆|맞은편|건너편|입구)(?:에|에서)?$/;

const THE_SHOP = /^(?:문|가게|매장|저희|우리)[은는이가]?$/;

/** Words with the space before them; a bracketed part is one word, closed or not. */
const wordsOf = (clause: string) => clause.match(/\s*[([][^()[\]]*(?:[)\]]|$)|\s*[^\s([]+/g) ?? [clause];
const inBrackets = (word: string) => word.trim().match(/^[([]([^()[\]]*)[)\]]?$/)?.[1].trim() ?? null;
const looksLikePlace = (text: string) => !ABOUT_OPENING.test(text) && (PATTERN.place.test(text) || SPOT.test(text));
const tellsTime = (text: string) =>
  ABOUT_OPENING.test(text) || wordsOf(text).every((word) => TIME_WORD.test(word.trim())) || wordsOf(text).some((word) => CLOCK.test(word.trim()));

/**
 * One clause can hold a place and the hours, with no comma between them. In the where-and-when
 * answer (`visit`), words that fit no pattern still are one or the other.
 */
function piecesOf(clause: string, visit = false): Piece[] {
  const whole = (key: FactKey | null): Piece[] => [{ key, text: inBrackets(clause) ?? clause }];
  const typed = (text: string) => typeOf(text) ?? (visit && looksLikePlace(text) ? "place" : undefined);

  const phone = clause.match(PATTERN.phone);
  if (phone) {
    const before = clause.slice(0, phone.index).replace(/\s*\(?\s*(?:전화(?:번호)?|연락처|문의|예약)?\s*(?:은|는|:)?\s*$/, "").trim();
    const after = clause.slice((phone.index ?? 0) + phone[0].length).replace(/^\s*\)/, "").trim();
    if (!typed(before) && !typed(after)) return whole("phone");
    return [...(before ? piecesOf(before, visit) : []), { key: "phone", text: phone[0] }, ...(after ? piecesOf(after, visit) : [])];
  }

  const words = wordsOf(clause);
  const bare = words.map((word) => word.trim().replace(/,$/, ""));
  const join = (from: number, to?: number) => words.slice(from, to).join("").trim();
  /** "(화요일 휴무)" goes with the hours beside it; "(2층)" and "(주차 가능)" do not. */
  const bracketOfHours = (word: string) => {
    const inner = inBrackets(word);
    return inner !== null && [undefined, "hours"].includes(typed(inner));
  };
  const clock = bare.findIndex((word) => CLOCK.test(word));
  if (clock >= 0) {
    let start = clock;
    while (start > 0 && (TIME_WORD.test(bare[start - 1]) || (inBrackets(bare[start - 1]) !== null && typeOf(bare[start - 1]) === "hours"))) start--;
    let end = clock + 1;
    while (end < words.length && (CLOCK.test(bare[end]) || TIME_WORD.test(bare[end]) || OPENING.test(bare[end]) || bracketOfHours(bare[end]))) end++;
    // "아침 6시부터 재료 떨어질 때까지": the closing time can be words.
    const until = bare.findIndex((word, index) => index >= end && /까지$/.test(word));
    if (until >= 0 && !typed(join(end, until + 1))) {
      end = until + 1;
      while (end < words.length && (OPENING.test(bare[end]) || bracketOfHours(bare[end]))) end++;
    }
    const before = join(0, start);
    const after = join(end).replace(/^(?:하고|이고)\s+/, "");
    const beforeApart =
      before !== "" && (visit ? typed(before) !== undefined || !(ABOUT_OPENING.test(before) || THE_SHOP.test(before) || /[은는]$/.test(before)) : typeOf(before) !== undefined);
    const afterApart = after !== "" && typed(after) !== undefined;
    if (beforeApart || afterApart) {
      const middle = join(beforeApart ? start : 0, afterApart ? end : undefined);
      return [
        ...(beforeApart ? piecesOf(before.replace(/(?:에서|에|이고|이며)$/, ""), visit) : []),
        ...piecesOf(middle, visit),
        ...(afterApart ? piecesOf(after, visit) : []),
      ];
    }
    // "매일 아침 7시에 빵을 구워요" is about the bread, not the opening hours.
    if ((before || after) && !ABOUT_OPENING.test(clause) && !THE_SHOP.test(`${before}${after}`)) return whole(visit ? "hours" : null);
    return whole("hours");
  }

  // "망원시장 안 (매일 11시~21시)": the brackets hold another kind of fact than the words before them.
  const aside = bare.findIndex((word, index) => index > 0 && inBrackets(word) !== null && typeOf(word) === "hours");
  if (aside > 0 && typed(join(0, aside)) === "place") {
    const rest = join(aside + 1);
    return [...piecesOf(join(0, aside), visit), { key: "hours", text: inBrackets(bare[aside]) ?? "" }, ...(rest ? piecesOf(rest, visit) : [])];
  }

  const parking = bare.findIndex((word) => word.startsWith("주차"));
  const spot = join(0, Math.max(0, parking));
  if (spot && (/번 출구|역(?:\s|$)|[로길]\s?\d/.test(spot) || (visit && /시장|\d층|동$/.test(spot)))) {
    return [...piecesOf(spot, visit), { key: "parking", text: join(parking) }];
  }
  return whole(typed(clause) ?? null);
}

const LABELS: Record<FactKey, RegExp> = {
  phone: /^(?:전화(?:번호)?|연락처|문의)\s*(?:은|는|:)?\s*/,
  price: /^(?:가격|금액|값)\s*(?:은|는|이|:)?\s*/,
  hours: /^(?:영업|운영|진료|수업)\s?시간\s*(?:은|는|이|:)?\s*/,
  place: /^(?:위치|주소)\s*(?:은|는|가|:)?\s*/,
  parking: /^주차\s*:\s*/,
  period: /^(?:판매\s?)?기간\s*(?:은|는|:)?\s*/,
};
const value = (key: FactKey, clause: string) =>
  clause.replace(LABELS[key], "").replace(/(?:입니다|이에요|예요)$/, "").trim() || clause;

export function readFacts(brief: string | null | undefined): BriefFacts {
  const known: BriefFacts["known"] = {};
  const points: string[] = [];
  const asides: string[] = [];
  const leaveOut = new Set<FactKey>();
  let menu: string | null = null;
  let audience: string | null = null;

  const addPoint = (text: string) => {
    if (text.length >= 2 && !points.includes(text)) points.push(text);
  };
  const addAside = (text: string) => {
    if (!asides.includes(text)) asides.push(text);
  };
  const add = (key: FactKey, line: string) => {
    if (!known[key]) known[key] = line;
    else if (!known[key]?.includes(line)) known[key] = `${known[key]}, ${line}`;
  };
  const forbid = (text: string) => {
    if (/가격|금액|값|할인/.test(text)) leaveOut.add("price");
    if (/전화|연락처/.test(text)) leaveOut.add("phone");
    if (/주소|위치/.test(text)) leaveOut.add("place");
  };
  /** One answer of the request form; true when the line was one. */
  const readAnswer = (line: string): boolean => {
    const asked = BRIEF_QUESTIONS.find(({ label }) => line.startsWith(`${label}:`));
    if (!asked) return false;
    const answer = strip(line.slice(asked.label.length + 1));
    if (!answer || COURTESY.test(answer)) return true;
    switch (asked.key) {
      case "avoid":
        forbid(answer);
        addAside(`${asked.label}: ${answer}`);
        break;
      case "audience":
        audience = readAudience(answer);
        if (!audience) addAside(`${asked.label}: ${answer}`);
        break;
      case "menu": {
        const priced = new RegExp(PATTERN.price, "g");
        const prices = [...answer.matchAll(priced)].map(([price]) => price);
        if (prices.length > 0) add("price", prices.length > 1 ? answer : prices[0].trim());
        menu = answer.replace(priced, "").replace(/\s+(?=[,)])/g, "").replace(/\(\)/g, "").replace(/[\s,·:(]+$/, "").trim() || null;
        break;
      }
      case "pride":
        addPoint(answer);
        break;
      case "visit":
        // Where and when: a part no pattern knows is the place, unless it tells a time or follows the hours.
        for (const clause of sentencesOf(answer).flatMap(clausesOf).map(strip).filter(Boolean)) {
          for (const { key, text } of piecesOf(clause, true)) {
            const told = key ?? (tellsTime(text) || known.hours ? "hours" : "place");
            add(told, value(told, text));
          }
        }
    }
    return true;
  };

  /** Every clause ends up in the copy or among the asides; none is dropped without a word. */
  const readSentence = (sentence: string) => {
    /** Clauses with no fixed place, kept together as the client wrote them. */
    let run: string[] = [];
    const settle = () => {
      if (run.length > 0) addPoint(finish(run.join(", ")));
      run = [];
    };
    /** Bare nouns just before a favour or a ban are what it is about: "'최고', '1등'은 빼 주세요". */
    const withLeadIn = (clause: string) => {
      const from = run.findLastIndex((part) => STATEMENT.test(part)) + 1;
      return [...run.splice(from), clause].join(", ");
    };
    for (const original of clausesOf(sentence).map(strip).filter(Boolean)) {
      if (COURTESY.test(original)) continue;
      let clause = original;
      if (FORBID.test(original)) {
        const ban = withLeadIn(original);
        forbid(ban);
        addAside(ban);
        continue;
      }
      if (WISH.test(original)) {
        const wish = withLeadIn(original);
        const who = audience ? null : readAudience(wish);
        if (who) audience = who;
        else addAside(wish);
        continue;
      }
      if (REQUEST.test(original)) {
        clause = withoutRequest(original);
        const tells = typeOf(clause) || /\d+(?:년|대째)/.test(clause) || STATEMENT.test(clause) || /[다라]는\s/.test(original);
        if (!clause || REQUEST.test(clause) || DIRECTION.test(clause) || !tells) {
          addAside(withLeadIn(original));
          continue;
        }
      } else if (DIRECTION.test(original) || TO_THE_DESK.test(original)) {
        addAside(withLeadIn(original));
        continue;
      }
      for (const { key, text } of piecesOf(clause)) {
        if (!key) run.push(text);
        else {
          settle();
          add(key, value(key, text));
        }
      }
    }
    settle();
  };

  for (const rawLine of (brief ?? "").split("\n")) {
    const line = rawLine.trim();
    if (!line || readAnswer(line)) continue;
    for (const sentence of sentencesOf(line)) readSentence(sentence);
  }
  for (const key of leaveOut) delete known[key];
  const told = leaveOut.has("price") ? points.filter((point) => !PATTERN.price.test(point) && !/할인/.test(point)) : points;
  return { known, points: told, menu, audience, leaveOut, asides };
}

/** Whether the copy says this, word for word or in a sentence with nearly all of its words. */
function says(copy: string, fact: string): boolean {
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  if (flat(copy).includes(flat(fact))) return true;
  // Endings change when a sentence is reworked, so words are compared by how they start; numbers whole.
  const stems = fact.split(/[\s,·]+(?!\d)/).flatMap((word) => {
    const number = word.match(/\d[\d,:]*/)?.[0];
    return number ? [number] : word.length > 1 ? [word.slice(0, 2)] : [];
  });
  return stems.length > 1 && copy.split("\n").some((line) => stems.filter((stem) => line.includes(stem)).length >= stems.length * 0.75);
}

/** What the request holds that the copy does not: facts it leaves out, and notes about the writing. */
export function leftFromRequest(request: string | null | undefined, copy: string): { facts: string[]; asides: string[] } {
  const { known, points, menu, audience, asides } = readFacts(request);
  const told = [...(menu ? [menu] : []), ...points, ...KEYS.flatMap((key) => known[key] ?? []), ...(audience ? [audience] : [])];
  return { facts: told.filter((fact) => !says(copy, fact)), asides };
}

/** "젊은 손님도 왔으면 좋겠어요" → "젊은 손님" */
function readAudience(text: string): string | null {
  const who = text
    .replace(/[.!]+$/, "")
    .replace(
      /\s*(?:많이\s*|더\s*|자주\s*)*(?:왔으면|오셨으면|오면|찾아 ?주면|찾아왔으면)?\s*(?:정말\s*)?(?:좋겠(?:어요|습니다|네요)?|해요)?$/,
      "",
    )
    .replace(/(?:도|들이|(?<!아|린|양)이|가|께서)$/, "")
    .trim();
  // A leftover "…으면" was a wish about something other than who comes.
  return who.length >= 2 && who.length <= 60 && !WISH.test(who) && !/면$/.test(who) ? who : null;
}

/** "가격: 18,000원", ready to sit in a list. */
export function factLine(key: FactKey, text: string): string {
  return `${FACT_LABEL[key]}: ${text}`;
}

const ASKING =
  /\s*(?:에\s?대해(?:서)?|을|를|좀|도)?\s*(?:홍보|소개|광고|글|포스팅|후기)?\s*(?:글|문구)?\s*(?:을|를)?\s*(?:좀\s*|잘\s*)*(?:해|써|적어|만들어|알려|올려)\s*(?:주세요|주십시오|줘요|줘|주시면\S*|주실\S*|달라\S*)[.!~]*$|\s*(?:홍보|소개|광고|글)?\s*(?:을|를)?\s*부탁(?:드립니다|드려요|해요|합니다)?[.!~]*$/;
const GENERIC = /^(?:우리|저희|제)?\s*(?:가게|매장|식당|업체|회사|상품|제품|카페|학원|병원)?\s*(?:을|를)?$/;

/** Whether a topic is a favour ("홍보 좀 해주세요") rather than what to write about. */
export function isRequestTopic(topic: string): boolean {
  return ASKING.test(topic.trim());
}

/** What the copy is about once the favour and words like 소개 are taken off; null when nothing is left. */
export function plainTopic(topic: string): string | null {
  const plain = topic
    .trim()
    .replace(ASKING, "")
    .replace(/\s+(?:소개|홍보|안내|광고)(?:\s?(?:글|문구|포스팅))?$/, "")
    .trim();
  return GENERIC.test(plain) ? null : plain;
}

/** A sentence that welcomes the people the client hopes for. */
export function welcome(audience: string): string {
  return `${josa(audience, "이라/라")}면 더 반가워요. 편하게 들러 주세요.`;
}
