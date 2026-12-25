import { LENGTH_TARGET, countCharacters, lengthFit, type ContentKind, type Length } from "./content";
import { charLength, josa } from "./korean";
import { countOpenChecks } from "./templates";

/**
 * The editor's desk check before a draft goes to the client. It points at places to
 * look; what is true or good is still the editor's call.
 */
export interface ReviewCheck {
  key: "blanks" | "claims" | "adLength" | "keywords" | "titleKeyword" | "repeats" | "length";
  /** fix = must not reach the client like this, look = worth another look, ok = nothing to do. */
  state: "fix" | "look" | "ok";
  text: string;
}

export interface ReviewInput {
  kind: ContentKind;
  title: string;
  body: string;
  keywords: readonly string[];
  length: Length;
}

/** Wording a business has to be able to prove, or that promises too much. */
const CLAIMS = [
  /최고(?!령|기온)/g,
  /최저가/g,
  /최초/g,
  /업계 ?1위|(?<!\d)1위/g,
  /유일(?:한|하게)/g,
  /100 ?%/g,
  /무조건/g,
  /완벽(?:한|하게|히)/g,
  /부작용 ?(?:없|이 없)[가-힣]*/g,
  /완치|즉효|특효/g,
];

const AD_LIMITS = [
  { label: "검색광고 제목", pattern: /제목 \(15자 이내\):\s*(.+)/, max: 15 },
  { label: "검색광고 설명", pattern: /설명 \(45자 이내\):\s*(.+)/, max: 45 },
];

function countOf(text: string, word: string): number {
  return word ? text.split(word).length - 1 : 0;
}

/** Sentences that appear more than once, word for word. */
function repeatedSentences(body: string): string[] {
  const seen = new Map<string, number>();
  for (const part of body.split(/[.!?\n]+/)) {
    const sentence = part.replace(/^[-•#\s]+/, "").trim();
    if (charLength(sentence) >= 12) seen.set(sentence, (seen.get(sentence) ?? 0) + 1);
  }
  return [...seen].filter(([, times]) => times > 1).map(([sentence]) => sentence);
}

export function reviewDraft({ kind, title, body, keywords, length }: ReviewInput): ReviewCheck[] {
  const text = `${title}\n${body}`;
  const checks: ReviewCheck[] = [];

  const blanks = countOpenChecks(text);
  checks.push(
    blanks > 0
      ? { key: "blanks", state: "fix", text: `[확인 필요] 표시가 ${blanks}곳 남았어요. 고객에게 물어 사실로 채워 주세요.` }
      : { key: "blanks", state: "ok", text: "채우지 않은 [확인 필요] 표시가 없어요." },
  );

  for (const { label, pattern, max } of AD_LIMITS) {
    const line = kind === "ad" ? body.match(pattern)?.[1].trim() : undefined;
    if (!line) continue;
    const size = charLength(line);
    checks.push(
      size > max
        ? { key: "adLength", state: "fix", text: `${label} ${josa(`${size}자`, "이에요/예요")}. ${max}자 안으로 줄여 주세요.` }
        : { key: "adLength", state: "ok", text: `${label} 글자 수가 맞아요(${size}/${max}자).` },
    );
  }

  const claims = [...new Set(CLAIMS.flatMap((pattern) => text.match(pattern) ?? []))];
  checks.push(
    claims.length > 0
      ? { key: "claims", state: "look", text: `사실임을 보여 줄 자료가 있어야 하는 표현이에요: ${claims.join(", ")}` }
      : { key: "claims", state: "ok", text: "근거가 따로 필요한 과장 표현이 없어요." },
  );

  if (keywords.length > 0) {
    const missing = keywords.filter((keyword) => countOf(text, keyword) === 0);
    const counts = keywords.filter((k) => !missing.includes(k)).map((k) => `${k} ${countOf(text, k)}번`);
    checks.push(
      missing.length > 0
        ? { key: "keywords", state: "look", text: `원고에 아직 없는 키워드예요: ${missing.join(", ")}` }
        : { key: "keywords", state: "ok", text: `키워드가 모두 들어 있어요(${counts.join(", ")}).` },
    );
    if (kind !== "ad" && !missing.includes(keywords[0]) && !title.includes(keywords[0])) {
      checks.push({ key: "titleKeyword", state: "look", text: `제목에 첫 키워드 ‘${keywords[0]}’ 표현이 없어요. 검색에서 보일 말인지 확인해 주세요.` });
    }
  }

  // An ad set reuses its headline across channels on purpose.
  const repeats = kind === "ad" ? [] : repeatedSentences(body);
  if (repeats.length > 0) {
    checks.push({ key: "repeats", state: "look", text: `똑같은 문장이 두 번 이상 나와요: “${repeats[0]}”${repeats.length > 1 ? ` 외 ${repeats.length - 1}개` : ""}` });
  }

  const { fit, difference } = lengthFit(countCharacters(body).withSpaces, LENGTH_TARGET[kind][length]);
  if (fit !== "fit") {
    checks.push({ key: "length", state: "look", text: `목표 분량보다 ${Math.abs(difference).toLocaleString("ko-KR")}자 ${fit === "short" ? "짧아요" : "길어요"}.` });
  }

  const order = { fix: 0, look: 1, ok: 2 };
  return checks.sort((a, b) => order[a.state] - order[b.state]);
}
