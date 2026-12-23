import { expect, test } from "@playwright/test";

/** One full journey per flagship feature, each in the visitor's own fresh workspace. */

test("예약잇다: a customer books, moves and cancels without calling the shop", async ({ page }) => {
  await page.goto("/micro-saas/book");
  await page.locator("#slip li a").first().click();
  await expect(page.getByRole("heading", { name: "날짜 및 시간 선택" })).toBeVisible();
  // A day well past the shop's change deadline, whatever time the test runs.
  await page
    .getByRole("list", { name: "날짜" })
    .getByRole("link", { name: /예약 가능/ })
    .last()
    .click();
  await page.waitForURL(/date=/);
  await page.getByRole("list", { name: "예약 가능 시간" }).getByRole("link").first().click();
  await page.locator("input[name=name]").fill("테스트 손님");
  await page.locator("input[name=phone]").fill("010-9000-1234");
  await page.getByRole("button", { name: "예약하기" }).click();
  await page.getByRole("link", { name: "예약 확인·변경·취소" }).click();
  await expect(page.getByRole("heading", { name: "매장에서 확인하고 있어요" })).toBeVisible();

  const calendar = await page.request.get(`${new URL(page.url()).pathname}/calendar`);
  expect(calendar.headers()["content-type"]).toContain("text/calendar");

  await page.getByRole("link", { name: "시간 바꾸기" }).click();
  // The picker opens on the first free day, which in the evening is already past the change deadline.
  await page
    .getByRole("list", { name: "날짜" })
    .getByRole("link", { name: /예약 가능/ })
    .last()
    .click();
  await page.waitForURL(/change=1&date=/);
  await page.getByRole("list", { name: "예약 가능 시간" }).getByRole("link").last().click();
  await page.getByRole("button", { name: "이 시간으로 바꾸기" }).click();
  await expect(page.getByText("시간을 바꿨어요.")).toBeVisible();

  await page.getByRole("button", { name: "예약 취소" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "예약 취소" }).click();
  await expect(page.getByRole("heading", { name: "취소된 예약이에요" })).toBeVisible();
});

test("스마트셀러: new orders go out per wholesaler and ship from one pasted list", async ({ page }) => {
  await page.goto("/smart-store/orders/purchase");
  await page
    .getByRole("button", { name: /건 발주 확인$/ })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /발주했어요/ })
    .click();
  await page.getByRole("button", { name: "샘플 송장 채우기" }).click();

  // A phone column pasted along must not become the tracking number.
  const sheet = page.getByLabel("송장 목록");
  const [orderNo] = (await sheet.inputValue()).split("\t");
  await sheet.fill(`${orderNo}\tCJ대한통운\t\t010-9000-1234`);
  await expect(page.getByText(/송장번호를 찾지 못했어요/)).toBeVisible();
  await expect(page.getByRole("button", { name: "발송 처리" })).toBeDisabled();
  await sheet.fill(`${orderNo}\tCJ대한통운\t648453657947\t010-9000-1234`);
  await expect(page.getByText("CJ대한통운 6484-5365-7947")).toBeVisible();

  // A blank first heading must reach the server too, or the columns shift.
  await sheet.fill(`\t주문번호\t택배사\t송장번호\t공급사코드\n1\t${orderNo}\tCJ대한통운\t648453657947\t1234567890`);
  await expect(page.getByText("CJ대한통운 6484-5365-7947")).toBeVisible();

  await page.getByRole("button", { name: /건 발송 처리$/ }).click();
  await expect(page.getByText(/송장 \d+건을 등록했어요/)).toBeVisible();
});

test("글품: a backup file restores the workspace, and a wrong file changes nothing", async ({ page }) => {
  await page.goto("/ai-content-agency");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "백업 받기" }).click();
  const path = await (await download).path();

  await page
    .getByLabel("글품 백업 파일")
    .setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await page.getByRole("button", { name: "바꾸기" }).click();
  await expect(page.getByText(/글품 백업 파일이 아니거나/)).toBeVisible();

  await page.getByLabel("글품 백업 파일").setInputFiles(path);
  await page.getByRole("button", { name: "바꾸기" }).click();
  await expect(page.getByText("백업한 내용으로 되돌렸어요.")).toBeVisible();
});
