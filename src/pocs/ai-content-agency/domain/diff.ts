/** Word-level comparison of two versions of a text, so an editor's changes can be read in place. */
export interface DiffPart {
  type: "same" | "added" | "removed";
  text: string;
}

/** Above this many cells the table costs too much; the texts then count as fully rewritten. */
const MAX_CELLS = 4_000_000;

const words = (text: string) => text.split(/(\s+)/).filter(Boolean);

export function diffWords(before: string, after: string): DiffPart[] {
  const a = words(before);
  const b = words(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;

  return groupChanges([
    { type: "same", text: a.slice(0, head).join("") },
    ...compareMiddle(a.slice(head, a.length - tail), b.slice(head, b.length - tail)),
    { type: "same", text: a.slice(a.length - tail).join("") },
  ]);
}

/** A match this short between two changes is chance, not a kept phrase. */
const SHORT_MATCH = 5;

/** Joins neighbouring changes into one removal and one addition, so a rewritten sentence reads as a sentence. */
function groupChanges(parts: readonly DiffPart[]): DiffPart[] {
  const joined: DiffPart[] = [];
  for (const part of parts) {
    if (!part.text) continue;
    const last = joined.at(-1);
    if (last?.type === part.type) last.text += part.text;
    else joined.push({ ...part });
  }

  const grouped: DiffPart[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed) grouped.push({ type: "removed", text: removed });
    if (added) grouped.push({ type: "added", text: added });
    removed = "";
    added = "";
  };
  joined.forEach((part, i) => {
    if (part.type === "removed") removed += part.text;
    else if (part.type === "added") added += part.text;
    else {
      const between = i > 0 && i < joined.length - 1;
      const short = !part.text.includes("\n") && part.text.trim().length <= SHORT_MATCH;
      if (between && short) {
        removed += part.text;
        added += part.text;
      } else {
        flush();
        grouped.push(part);
      }
    }
  });
  flush();
  return grouped;
}

function compareMiddle(a: string[], b: string[]): DiffPart[] {
  if (a.length * b.length > MAX_CELLS) {
    return [
      { type: "removed", text: a.join("") },
      { type: "added", text: b.join("") },
    ];
  }
  // Longest common subsequence, filled from the end so the walk below runs forward.
  const width = b.length + 1;
  const lengths = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i * width + j] =
        a[i] === b[j] ? lengths[(i + 1) * width + j + 1] + 1 : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
    }
  }
  const parts: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      parts.push({ type: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (j >= b.length || (i < a.length && lengths[(i + 1) * width + j] >= lengths[i * width + j + 1])) {
      parts.push({ type: "removed", text: a[i] });
      i += 1;
    } else {
      parts.push({ type: "added", text: b[j] });
      j += 1;
    }
  }
  return parts;
}

/** Characters added and removed, spaces left out. */
export function diffSize(parts: readonly DiffPart[]): { added: number; removed: number } {
  const size = (type: DiffPart["type"]) =>
    parts.filter((p) => p.type === type).reduce((sum, p) => sum + Array.from(p.text.replace(/\s/g, "")).length, 0);
  return { added: size("added"), removed: size("removed") };
}
