import { describe, expect, it } from "vitest";
import { csvResponse, toCsv } from "./csv";

describe("toCsv", () => {
  it("starts with a BOM, separates with CRLF and quotes only where needed", () => {
    expect(
      toCsv([
        ["이름", "금액"],
        ["김, 미영", 15000],
        ['그"녀', null],
      ]),
    ).toBe('\uFEFF이름,금액\r\n"김, 미영",15000\r\n"그""녀",\r\n');
  });

  it("keeps a spreadsheet from running typed text as a formula, but leaves numbers alone", () => {
    expect(toCsv([["=1+1", "@cmd", "-5", -5]])).toBe("\uFEFF'=1+1,'@cmd,'-5,-5\r\n");
  });

  it("answers as an attachment with an encoded Korean file name", () => {
    const response = csvResponse([["a"]], { ascii: "list.csv", korean: "목록.csv" });
    expect(response.headers.get("Content-Disposition")).toBe(
      `attachment; filename="list.csv"; filename*=UTF-8''${encodeURIComponent("목록.csv")}`,
    );
  });
});
