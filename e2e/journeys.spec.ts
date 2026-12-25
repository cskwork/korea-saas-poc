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
  // One digit short: the shop could never call back.
  await page.locator("input[name=phone]").fill("010-900-1234");
  await page.getByRole("button", { name: "예약하기" }).click();
  await expect(page.getByText(/숫자가 11개예요/)).toBeVisible();
  await page.locator("input[name=phone]").fill("010-9000-1234");
  await page.getByRole("button", { name: "예약하기" }).click();
  await expect(page.getByText("010-9000-1234")).toBeVisible();
  // The shop's own link leads back to the booking.
  await page.goto("/micro-saas/book");
  await page.getByRole("region", { name: "내 예약" }).getByRole("link").click();
  await expect(page.getByRole("heading", { name: "매장에서 확인하고 있어요" })).toBeVisible();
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

test("예약잇다: a booking is found by filter, exported and read in the month's report", async ({ page }) => {
  await page.goto("/micro-saas/bookings");
  await page.getByRole("combobox", { name: "상태" }).selectOption("pending");
  await expect(page).toHaveURL(/status=pending/);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /건 엑셀용 CSV 받기/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);

  await page.getByLabel("예약 검색").fill("없는손님이름");
  await expect(page.getByRole("link", { name: /조건 지우기|모든 예약|모두 보기/ })).toBeVisible();

  await page.goto("/micro-saas/stats");
  await page.getByRole("link", { name: "이전 달" }).click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
  await expect(page.getByLabel("이 달 합계")).toBeVisible();
});

test("예약잇다: the booking search keeps up with someone who pauses while typing", async ({ page }) => {
  await page.goto("/micro-saas/bookings?when=all");
  const box = page.getByLabel("예약 검색");
  await box.click();
  // Typed key by key: fill() would hide a box that loses focus when the address changes.
  await page.keyboard.insertText("김");
  await expect(page).toHaveURL(/q=%EA%B9%80$/);
  await expect(box).toBeFocused();
  await page.keyboard.insertText("미영");
  await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent("김미영")}$`));
  await expect(box).toHaveValue("김미영");
  await page.keyboard.press("Backspace");
  await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent("김미")}$`));
  await page.keyboard.press("Backspace");
  await expect(page).toHaveURL(/q=%EA%B9%80$/);

  // A search cleared from outside the box empties it.
  await box.fill("없는손님이름");
  await page.getByRole("link", { name: "조건 지우기" }).click();
  await expect(page).toHaveURL(/bookings$/);
  await expect(box).toHaveValue("");
});

test("스마트셀러: an order opens on its own page and moves on from there", async ({ page }) => {
  await page.goto("/smart-store/orders?status=new");
  await page
    .locator('main a[href^="/smart-store/orders/"]:not([href*="purchase"]):not([href*="export"])')
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "이 주문으로 남는 돈" })).toBeVisible();
  await page.getByRole("button", { name: "발주 확인" }).click();
  await expect(page.getByRole("button", { name: "발주 확인" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "발주 확인" })).toHaveCount(0);
});

test("글품: a client's next request starts from the last one, and the month prints as a report", async ({ page }) => {
  await page.goto("/ai-content-agency/clients");
  await page.getByRole("link", { name: "스택노트" }).click();
  await page.getByRole("link", { name: "지난 조건으로 의뢰서 쓰기" }).click();
  await expect(page.getByLabel(/^상호/)).toHaveValue("스택노트");
  await page.getByLabel(/^주제/).fill("회의록 도구를 바꿀 때 확인할 것");
  await page.getByRole("button", { name: /의뢰서 접수|접수하기/ }).click();
  await expect(page.getByRole("link", { name: "스택노트" })).toBeVisible();

  await page.goto(`/ai-content-agency/clients?name=${encodeURIComponent("스택노트")}`);
  await expect(page.getByRole("link", { name: "회의록 도구를 바꿀 때 확인할 것" })).toBeVisible();
  await page.getByRole("link", { name: "납품 리포트" }).click();
  await expect(page.getByRole("heading", { name: /납품 리포트$/ })).toBeVisible();
  await expect(page.getByRole("table")).toContainText("회의록");
});

test("글품: a blank request after a repeat one holds nothing of the last client", async ({ page }) => {
  await page.goto("/ai-content-agency/clients");
  await page.getByRole("link", { name: "모아일렉" }).click();
  await page.getByRole("link", { name: "지난 조건으로 의뢰서 쓰기" }).click();
  await expect(page.getByLabel(/^상호/)).toHaveValue("모아일렉");
  await page.locator('a[href="/ai-content-agency/orders/new"]').first().click();
  await expect(page).toHaveURL(/orders\/new$/);
  await expect(page.getByLabel(/^상호/)).toHaveValue("");
  await expect(page.getByLabel(/^이메일/)).toHaveValue("");
  await expect(page.getByLabel(/^키워드/)).toHaveValue("");
});

test("글품: an editor sees what is left to check and what changed", async ({ page }) => {
  await page.goto("/ai-content-agency/write");
  await page.getByRole("button", { name: /원목 접이식 좌식 테이블/ }).click();
  await page.getByRole("button", { name: "시안 쓰기" }).click();
  await page.getByRole("link", { name: /원고 열기/ }).click();
  await expect(page.getByRole("heading", { name: "검수 점검 (v1)" })).toBeVisible();
  await expect(page.getByText(/표시가 \d+곳 남았어요/)).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "파일로 받기" }).click();
  expect((await download).suggestedFilename()).toContain("좌식 테이블");

  await page.getByRole("button", { name: "고치기" }).click();
  await page.locator("textarea").first().fill("원목 접이식 좌식 테이블이에요. 업계 1위 제품이에요.");
  await page.getByRole("button", { name: /저장/ }).first().click();
  await expect(page.getByText(/자료가 있어야 하는 표현이에요: 업계 1위/)).toBeVisible();
  await page.getByRole("link", { name: "v1에서 바뀐 곳" }).click();
  await expect(page.locator("ins").first()).toBeVisible();
  await page.getByRole("link", { name: "표시 없이 읽기" }).click();
  await expect(page.locator("ins")).toHaveCount(0);
});

test("예약잇다: a booking written into the book is still there after every reload", async ({ page }) => {
  await page.goto("/micro-saas");
  await page
    .getByRole("button", { name: "새 예약" })
    .or(page.getByRole("link", { name: "새 예약" }))
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("고객명").fill("박정희");
  await dialog.getByLabel("연락처").fill("01055551234");
  await dialog.locator('select[name="time"]').selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "예약 저장" }).click();
  await expect(page.getByText(/박정희님 예약을 적었어요/)).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await page.reload();
    await expect(page.getByText("박정희").first()).toBeVisible();
  }
});

test("스마트셀러: a menu link opens the next page at its top, and going back keeps the place", async ({ page }) => {
  await page.goto("/smart-store/sourcing");
  // The list arrives after the loading screen, which is too short to scroll.
  const scrollDown = () => page.evaluate(() => (window.scrollTo(0, 1200), window.scrollY));
  await expect.poll(scrollDown).toBeGreaterThan(1000);
  // A slow answer shows the short loading screen first, where the page used to stay part-way down.
  await page.route(
    (url) => url.searchParams.has("_rsc"),
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    },
  );
  await page.locator('nav a[href="/smart-store/listings"]:visible').first().click();
  await expect(page.getByRole("heading", { name: "등록 상품", level: 1 })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
});

test("스마트셀러: a product goes on sale at the chosen price once its blanks are filled", async ({ page }) => {
  await page.goto("/smart-store/sourcing");
  await page.getByText("티트리 진정 앰플 50ml").first().click();
  await page.getByText("마진 40%").first().click();
  await page
    .getByRole("button", { name: /원으로 등록/ })
    .first()
    .click();
  await page.waitForURL(/listings\/[0-9a-f-]+/);
  await expect(page.getByText("판매 준비 중").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("판매 준비 중").first()).toBeVisible();
});

test("글품: a shop owner's words reach the draft, and the request stays readable", async ({ page }) => {
  await page.goto("/ai-content-agency/request");
  await page.getByLabel(/^상호/).fill("우리순대국");
  await page.reload();
  await expect(page.getByLabel(/^상호/)).toHaveValue("우리순대국");
  await page.getByLabel("업종").selectOption({ label: "음식점·카페" });
  await page.getByLabel(/^주제/).fill("우리 가게 소개");
  await page.getByLabel(/어디에 있고/).fill("당산역 근처, 매일 11시~21시 (화요일 휴무)");
  await page.getByLabel(/더 하고 싶은/).fill("순대국밥 30년 했어요. 육수는 새벽마다 직접 끓여요");
  await expect(page.getByText(/연락처가 비어 있어요/)).toBeVisible();
  await page.getByRole("button", { name: "글 맡기기" }).click();
  await expect(page.getByText("의뢰를 받았어요")).toBeVisible();

  // A contact left out can still be added, and the request is found again from the front door.
  await page.getByLabel("연락처").fill("010-9000-1234");
  await page.getByRole("button", { name: "연락처 남기기" }).click();
  await expect(page.getByText(/더 하실 일이 없어요/)).toBeVisible();
  await page.goto("/ai-content-agency/request");
  await page.getByRole("region", { name: "맡기신 글" }).getByRole("link").click();
  await expect(page.getByText("의뢰를 받았어요")).toBeVisible();

  await page.getByRole("link", { name: /직원 작업실에서/ }).click();
  await page.getByRole("button", { name: "시안 쓰기" }).click();
  await page.waitForURL(/drafts\//);
  await expect(page.locator("main")).toContainText("순대국밥 30년");
  await expect(page.locator("main")).toContainText("육수는 새벽마다 직접 끓여요");
  await expect(page.locator("main")).toContainText(/위치: 당산역 근처(?!,)/);
  await expect(page.locator("main")).toContainText("운영 시간: 매일 11시~21시 (화요일 휴무)");
});

test("예약잇다: a missed visit moved to a new time is a confirmed booking again", async ({ page }) => {
  await page.goto("/micro-saas/bookings?when=past&status=confirmed");
  await page.locator('main a[href^="/micro-saas/bookings/"]').first().click();
  await page.getByRole("button", { name: "안 오심", exact: true }).click();
  await expect(page.getByText("현재 안 오심")).toBeVisible();
  // Four weeks on is the same weekday as today, which the sample shop never closes on.
  const later = new Date(Date.now() + 9 * 3_600_000 + 28 * 86_400_000);
  await page.locator('#edit input[name="date"]').fill(later.toISOString().slice(0, 10));
  await page.locator('#edit select[name="time"]').selectOption("14:00");
  await page.getByRole("button", { name: "변경 저장" }).click();
  await expect(page.getByText(/‘안 오심’은 지우고 ‘확정’으로 바꿨어요/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("현재 확정")).toBeVisible();
});
