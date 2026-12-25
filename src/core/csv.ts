/**
 * CSV for spreadsheet apps: starts with a BOM so Excel opens Korean text correctly, and
 * defuses text a spreadsheet would run as a formula (visitors type names and memos).
 */
export type CsvCell = string | number | null | undefined;

export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A download response; the Korean file name needs the RFC 5987 form next to an ASCII one. */
export function csvResponse(
  rows: readonly (readonly CsvCell[])[],
  filename: { ascii: string; korean: string },
): Response {
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.ascii}"; filename*=UTF-8''${encodeURIComponent(filename.korean)}`,
      "Cache-Control": "no-store",
    },
  });
}
