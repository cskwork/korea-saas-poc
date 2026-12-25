import { describe, expect, it } from "vitest";
import { buildPurchaseSheets, purchaseCsv, purchaseSheetText, type PurchaseOrder } from "./purchase";
import { parseTrackingSheet } from "./tracking-sheet";

const order = (n: number, overrides: Partial<PurchaseOrder> = {}): PurchaseOrder => ({
  id: `order-${n}`,
  orderNo: `20261223${String(n).padStart(8, "0")}`,
  status: "new",
  itemName: "접이식 우산",
  itemCode: "DMM-1",
  supplier: "domeme",
  quantity: 1,
  unitCost: 4_000,
  shippingCost: 2_500,
  customerName: "김구매",
  region: "서울 마포구",
  ...overrides,
});

describe("buildPurchaseSheets", () => {
  it("adds up quantities per item and charges shipping per parcel", () => {
    const [sheet] = buildPurchaseSheets([order(1, { quantity: 2 }), order(2), order(3, { itemCode: "DMM-2", itemName: "양말", unitCost: 900 })]);
    expect(sheet.lines).toMatchObject([
      { itemCode: "DMM-1", quantity: 3, orderCount: 2, cost: 12_000 },
      { itemCode: "DMM-2", quantity: 1, orderCount: 1, cost: 900 },
    ]);
    expect(sheet).toMatchObject({ label: "도매매", quantity: 4, goodsCost: 12_900, shippingCost: 7_500, total: 20_400 });
  });

  it("separates wholesalers, puts unknown ones last and keeps two prices on two lines", () => {
    const sheets = buildPurchaseSheets([
      order(1, { supplier: null, itemCode: null, unitCost: 90_000 }),
      order(2, { supplier: "domeggook" }),
      order(3),
      order(4, { unitCost: 4_200 }),
    ]);
    expect(sheets.map((sheet) => sheet.label)).toEqual(["도매매", "도매꾹", "도매처 미지정"]);
    expect(sheets[0].lines).toHaveLength(2);
    expect(buildPurchaseSheets([])).toEqual([]);
  });
});

describe("purchase files", () => {
  it("writes a message with items, total and recipients", () => {
    const text = purchaseSheetText(buildPurchaseSheets([order(1, { quantity: 2 })])[0], "12월 23일");
    expect(text).toContain("1. DMM-1 접이식 우산 × 2개 (4,000원) = 8,000원");
    expect(text).toContain("합계 10,500원");
    expect(text).toContain("20261223-00000001 김구매 (서울 마포구)");
  });

  it("quotes cells and defuses formulas", () => {
    const csv = purchaseCsv([order(1, { itemName: '우산, "대형"', customerName: "=HYPERLINK(1)" })]);
    expect(csv.startsWith("\uFEFF주문번호,")).toBe(true);
    expect(csv).toContain('"우산, ""대형"""');
    expect(csv).toContain("'=HYPERLINK(1)");
  });

  it("reads its own file back once the wholesaler filled in the last two columns", () => {
    const orders = [order(1), order(2, { itemName: '우산, "대형"' })];
    const filled = purchaseCsv(orders)
      .split("\r\n")
      .map((line, index) => (index > 0 && line ? `${line.slice(0, -1)}한진,6123-4567-890${index}` : line))
      .join("\r\n");
    expect(parseTrackingSheet(filled, orders)).toEqual([
      { line: 2, ok: true, id: "order-1", orderNo: orders[0].orderNo, courier: "한진택배", trackingNumber: "612345678901" },
      { line: 3, ok: true, id: "order-2", orderNo: orders[1].orderNo, courier: "한진택배", trackingNumber: "612345678902" },
    ]);
  });
});

describe("parseTrackingSheet", () => {
  const waiting = [order(1), order(2)];

  it("accepts pasted spreadsheet rows in any column order", () => {
    const rows = parseTrackingSheet(`주문번호\t택배사\t송장번호\nCJ 대한통운\t612345678901\t${waiting[0].orderNo}\n\n`, waiting);
    expect(rows).toEqual([
      { line: 2, ok: true, id: "order-1", orderNo: waiting[0].orderNo, courier: "CJ대한통운", trackingNumber: "612345678901" },
    ]);
  });

  it("explains each row it cannot use", () => {
    const [a, b] = waiting.map((o) => o.orderNo);
    const rows = parseTrackingSheet(
      [`${a},한진,612345678901`, `${a},한진,612345678902`, "2026122399999999,한진,612345678901", `${b},모름택배,612345678901`, `${b},한진,6.12E+11`, `${b},한진,12`, "안녕하세요"].join("\n"),
      waiting,
    );
    expect(rows.map((row) => (row.ok ? "ok" : row.problem.slice(0, 7)))).toEqual([
      "ok", "같은 주문이 ", "송장을 기다리", "택배사 이름을", "엑셀이 송장번", "송장번호를 찾", "주문번호 16",
    ]);
  });

  const no = waiting[0].orderNo;
  const read = (text: string) => {
    const [row] = parseTrackingSheet(text, waiting);
    return row.ok ? row.trackingNumber : row.problem;
  };

  it("reads a line typed with spaces, as a seller writes it in a message", () => {
    const spaced = `${no.slice(0, 8)}-${no.slice(8)}`;
    for (const line of [
      `${spaced} CJ 648453657947`,
      `${no} CJ대한통운 6484-5365-7947`,
      `${spaced}  CJ 대한통운  6484 5365 7947`,
      `${no.slice(0, 8)} ${no.slice(8)} 우체국 택배 648453657947`,
      `CJ ${spaced} 648453657947 010-9000-1234`,
      `${spaced} CJ, 648453657947`,
    ]) {
      expect(read(line), line).toBe("648453657947");
    }
    expect(read(`주문번호 택배사 송장번호\n${spaced} CJ 648453657947`)).toBe("648453657947");
  });

  it("says what is wrong with the order number", () => {
    expect(read(`${no.slice(0, 15)} CJ 648453657947`)).toContain("15자리");
    expect(read(`${no.slice(0, 13)} CJ 648453657947`)).toContain("13자리");
    expect(read("CJ 648453657947")).toContain("이 줄에 없어요");
  });

  it("never takes a phone number for the tracking number", () => {
    for (const phone of ["010-9000-1234", "01090001234", "02-900-1234", "0502-9000-1234", "82-10-9000-1234", "1090001234"]) {
      expect(read(`${no}\tCJ대한통운\t648453657947\t${phone}`), phone).toBe("648453657947");
      expect(read(`${phone}\t${no}\t648453657947\tCJ대한통운`), phone).toBe("648453657947");
      expect(read(`${no}\tCJ대한통운\t12\t${phone}`), phone).toContain("송장번호를 찾지 못했어요");
      expect(read(`${no}\tCJ대한통운\t\t${phone}`), phone).toContain("송장번호를 찾지 못했어요");
    }
  });

  it("does not take another number for the tracking number when that cell is empty", () => {
    for (const other of ["123-45-67890", "20261223143000", "82-2-900-1234", "50290001234", "7090001234"]) {
      expect(read(`${no}\tCJ대한통운\t\t${other}`), other).toContain("송장번호를 찾지 못했어요");
      expect(read(`${no}\tCJ대한통운\t6484-5365-7947\t${other}`), other).toBe("648453657947");
    }
  });

  it("refuses to choose between two possible tracking numbers or couriers", () => {
    expect(read(`${no}\tCJ대한통운\t648453657947\t612345678901`)).toContain("두 개 이상");
    expect(read(`${no}\tCJ대한통운\t한진택배\t648453657947`)).toContain("두 개 이상");
    expect(read(`${no}\tCJ대한통운\t648453657947\t6484-5365-7947`)).toBe("648453657947");
  });

  it("follows the header row when there is one", () => {
    const header = "운송장 번호(필수)\t주문번호\t택배사\t사업자번호\t연락처\n";
    const rest = `${no}\tCJ대한통운\t123-45-67890\t010-9000-1234`;
    expect(read(`${header}648453657947\t${rest}`)).toBe("648453657947");
    expect(read(`${header}\t${rest}`)).toContain("송장번호 칸이 비어");
    expect(read(`${header}010-9000-1234\t${rest}`)).toContain("전화번호");
    expect(read(`${header}12\t${rest}`)).toContain("10~14자리");
    // A blank first heading keeps its place.
    expect(read(`\t주문번호\t택배사\t송장번호\t공급사코드\n1\t${no}\tCJ대한통운\t648453657947\t1234567890`)).toBe("648453657947");
  });
});
