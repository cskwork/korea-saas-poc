import { constants, deflateRawSync, inflateRawSync } from "node:zlib";
import type { ModuleTable, Row, Sample } from "./sample";

/**
 * What a visitor changed in a module's sample data, small enough for a cookie: only the differences
 * from the sample, with sample rows named by position, compressed against the sample itself.
 */

type Encoded = unknown;
/** [table, changed columns by row position, new rows, deleted row positions] */
type TableChange = [number, Record<string, Record<string, Encoded>>, Encoded[][], number[]];

/** Sample ids are written as `~table.row`; other text starting with `~` gets one more. */
const REF = /^~(\d+)\.(\d+)$/;

export function encodeChanges(
  tables: ModuleTable[],
  base: Row[][],
  current: Row[][],
  sample: Sample,
  at: number,
): string {
  const refs = new Map(
    base.flatMap((list, t) => list.flatMap((row, i) => (row.id ? [[row.id, `~${t}.${i}`] as const] : []))),
  );
  const encode = (value: unknown, isDate = false): Encoded => {
    if (isDate) return value instanceof Date ? value.getTime() - at : value;
    if (typeof value === "string") return refs.get(value) ?? (value.startsWith("~") ? `~${value}` : value);
    if (Array.isArray(value)) return value.map((item) => encode(item));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, encode(inner)]));
    }
    return value ?? null;
  };

  const changes: TableChange[] = [];
  tables.forEach(({ columns, identity }, t) => {
    const keyOf = (row: Row) => identity.map((key) => row[key]).join("|");
    const line = (row: Row) => columns.map(({ key, isDate }) => encode(row[key], isDate));
    const left = new Map(base[t].map((row, i) => [keyOf(row), i]));
    const updates: TableChange[1] = {};
    const added: Encoded[][] = [];
    for (const row of current[t]) {
      const i = left.get(keyOf(row));
      const now = line(row);
      if (i === undefined) {
        added.push(now);
        continue;
      }
      left.delete(keyOf(row));
      line(base[t][i]).forEach((before, c) => {
        if (JSON.stringify(before) !== JSON.stringify(now[c])) (updates[i] ??= {})[c] = now[c];
      });
    }
    const removed = [...left.values()];
    if (Object.keys(updates).length + added.length + removed.length > 0) changes.push([t, updates, added, removed]);
  });
  if (changes.length === 0) return "";
  return deflateRawSync(JSON.stringify(changes), {
    level: constants.Z_BEST_COMPRESSION,
    memLevel: 9,
    dictionary: dictionaryOf(sample),
  }).toString("base64url");
}

/** The visitor's rows: the sample with the stored changes applied. Throws on a damaged value. */
export function applyChanges(
  tables: ModuleTable[],
  base: Row[][],
  payload: string,
  sample: Sample,
  at: number,
): Row[][] {
  if (!payload) return base;
  const changes = JSON.parse(
    inflateRawSync(Buffer.from(payload, "base64url"), {
      dictionary: dictionaryOf(sample),
      maxOutputLength: 4_000_000,
    }).toString(),
  ) as TableChange[];
  const workspaceId = base.flat()[0]?.workspaceId;
  const decode = (value: Encoded, isDate = false): unknown => {
    if (isDate) return typeof value === "number" ? new Date(value + at) : value;
    if (typeof value === "string") {
      const ref = REF.exec(value);
      return ref ? base[Number(ref[1])][Number(ref[2])].id : value.startsWith("~~") ? value.slice(1) : value;
    }
    if (Array.isArray(value)) return value.map((item) => decode(item));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, decode(inner)]));
    }
    return value;
  };

  const result = [...base];
  for (const [t, updates, added, removed] of changes) {
    const { columns } = tables[t];
    const gone = new Set(removed);
    const kept = base[t].flatMap((row, i) => {
      if (gone.has(i)) return [];
      const patch = Object.entries(updates[i] ?? {}).map(([c, value]) => {
        const column = columns[Number(c)];
        return [column.key, decode(value, column.isDate)];
      });
      return [{ ...row, ...Object.fromEntries(patch) }];
    });
    const fresh = added.map((line): Row => ({
      ...Object.fromEntries(columns.map(({ key, isDate }, c) => [key, decode(line[c], isDate)])),
      workspaceId,
    }));
    result[t] = [...kept, ...fresh];
  }
  return result;
}

/** Deflate looks back 32 KB at most, so the tail of the sample is enough. */
const dictionaries = new WeakMap<Sample, Buffer>();
function dictionaryOf(sample: Sample): Buffer {
  let dictionary = dictionaries.get(sample);
  if (!dictionary) {
    dictionary = Buffer.from(
      JSON.stringify(sample.rows.map((list) => list.slice(-60).map((row) => Object.values(row)))),
    ).subarray(-32_000);
    dictionaries.set(sample, dictionary);
  }
  return dictionary;
}
