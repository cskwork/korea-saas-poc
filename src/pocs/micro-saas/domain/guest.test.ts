import { describe, expect, it } from "vitest";
import { changeDeadline, deadlineLabel } from "./cancel-policy";
import { changeCutoffMinutes, guestAccess } from "./guest";
import { visitCalendar } from "./ics";

const DAY = 1_440;
/** Cutoff for a 10:00 visit. */
const cutoff = (policy: string) => changeCutoffMinutes(policy, 600);

describe("changeCutoffMinutes", () => {
  it("reads the deadline from the shop's own sentence", () => {
    expect(cutoff("변경·취소는 방문 1시간 전까지 가능합니다.")).toBe(60);
    expect(cutoff("30분전까지 연락 주세요")).toBe(30);
    expect(cutoff("취소는 2일 전까지")).toBe(2_880);
    expect(cutoff("하루 전까지 취소해 주세요")).toBe(1_440);
    expect(cutoff("")).toBe(0);
    expect(cutoff("노쇼는 다음 예약이 어려워요")).toBe(0);
  });

  it.each([
    ["변경·취소는 방문 24시간 이전까지 가능합니다.", DAY],
    ["1시간 30분 전까지", 90],
    ["취소는 한 시간 반 전까지", 90],
    ["1.5시간 전까지 취소 가능", 90],
    ["이틀 전", 2 * DAY],
    ["1주일 전", 7 * DAY],
    ["일주일 전까지 취소", 7 * DAY],
    ["취소는 1일(24시간) 전까지", DAY],
    ["취소는 24시간 이상 전에 알려 주세요", DAY],
    ["방문 3시간 이내에는 취소할 수 없어요", 180],
    ["1시간 전부터는 변경이 안 돼요", 60],
  ])("understands %s", (policy, minutes) => expect(cutoff(policy)).toBe(minutes));

  it("prefers the part about changing or cancelling, and the stricter of two", () => {
    expect(cutoff("예약 10분 전에 도착해 주세요. 취소는 2일 전까지")).toBe(2 * DAY);
    expect(cutoff("취소는 2시간 전까지, 하루 전에 안내 문자를 보내요")).toBe(120);
    expect(cutoff("10분 전에 도착해 주시고 취소는 1시간 전까지")).toBe(60);
    expect(cutoff("변경은 1시간 전까지, 취소는 하루 전까지")).toBe(DAY);
    expect(cutoff("예약 10분 전에 도착해 주세요")).toBe(0);
  });

  it("closes at the end of the day before for 전날·전일·당일 불가, or at the hour written", () => {
    // 00:00 on the visit day is ten hours before a 10:00 visit.
    for (const policy of ["전일까지", "취소는 전날까지", "당일 취소는 안 돼요", "당일 변경·취소 불가"]) {
      expect(cutoff(policy), policy).toBe(601);
    }
    expect(cutoff("취소는 전날 오후 6시까지")).toBe(960);
    expect(cutoff("취소는 2일 전 18시 30분까지")).toBe(DAY + 930);
    expect(cutoff("당일 취소도 가능해요")).toBe(0);
  });

  // Minutes before a 10:00 visit: noon of the day before is 1,320, midnight between the days 601.
  it.each([
    ["변경·취소는 방문 전날 낮 12시까지 가능합니다.", 1_320],
    ["변경·취소는 방문 전날 밤 12시까지 가능합니다.", 601],
    ["전날 정오까지", 1_320],
    ["전날 12시까지", 1_320],
    ["전날 낮 12시(정오)까지", 1_320],
    ["전날 오후 12시 30분까지", 1_290],
    ["전날 낮 1시까지", 1_260],
    ["전날 열두 시까지", 1_320],
    ["전날 자정까지", 601],
    ["전날 24시까지", 601],
    ["전날 밤 1시까지", 601],
    ["전날 오전 12시까지", 2_040],
    ["전날(저녁 8시)까지", 840],
    ["전날 6시까지", 960],
    ["전날 06:00까지", 1_680],
    ["전날 오후 6시 30분 전까지", 930],
    ["취소는 방문일 3일 전 자정까지", 2 * DAY + 601],
    ["당일 자정까지", 601],
    ["당일 취소는 오전 9시까지", 60],
    ["전날 안내 문자를 보내며 취소는 2시간 전까지", 120],
  ])("puts the clock time of %s on the right half of the day", (policy, minutes) => expect(cutoff(policy)).toBe(minutes));

  it("reports no deadline when the time of day cannot be read, instead of dropping it", () => {
    for (const policy of ["전날 저녁까지", "취소는 전날 영업시간까지", "2일 전 저녁까지", "전날 9:00 PM까지", "전날 저녁 6~8시까지", "전날 12시(자정)까지", "전날 영업 종료 1시간 전까지"]) {
      expect(changeDeadline(policy), policy).toBeNull();
    }
  });

  it("does not see deadlines that are not there", () => {
    for (const policy of ["취소는 2일 전화로 받아요", "12월 25일 전까지 취소", "예약 후 1시간 이내 취소 가능", "방문 전까지 취소 가능", "취소는 스물네 시간 전까지", "당일 취소·노쇼 시 다음 예약이 어려워요"]) {
      expect(cutoff(policy), policy).toBe(0);
    }
  });
});

describe("guestAccess", () => {
  const policy = "방문 1시간 전까지";
  const booking = { date: "2026-12-24", startMinute: 600, status: "confirmed" as const };

  it("stays open up to the deadline, across midnight", () => {
    expect(guestAccess(booking, policy, { date: "2026-12-23", minute: 1_439 }).ok).toBe(true);
    expect(guestAccess(booking, policy, { date: "2026-12-24", minute: 540 }).ok).toBe(true);
    expect(guestAccess(booking, policy, { date: "2026-12-24", minute: 541 })).toMatchObject({ message: expect.stringContaining("전화") });
    expect(guestAccess(booking, "", { date: "2026-12-24", minute: 599 }).ok).toBe(true);
    expect(guestAccess(booking, "당일 취소 불가", { date: "2026-12-23", minute: 1_439 }).ok).toBe(true);
    expect(guestAccess(booking, "당일 취소 불가", { date: "2026-12-24", minute: 0 }).ok).toBe(false);
  });

  it("closes for past and cancelled bookings", () => {
    expect(guestAccess(booking, "", { date: "2026-12-24", minute: 600 }).ok).toBe(false);
    expect(guestAccess({ ...booking, status: "cancelled" }, "", { date: "2026-12-01", minute: 0 }).ok).toBe(false);
  });
});

describe("visitCalendar", () => {
  const visit = {
    id: "b1",
    date: "2026-12-24",
    startMinute: 8 * 60 + 30,
    durationMinutes: 120,
    confirmed: false,
    summary: "펌, 뷰티헤어살롱",
    location: "서울; 강남",
    description: "첫 줄\n둘째 줄",
    createdAt: new Date("2026-12-22T00:00:00Z"),
    updatedAt: new Date("2026-12-22T01:00:00Z"),
  };

  it("converts Seoul time to UTC and escapes text", () => {
    const ics = visitCalendar(visit, new Date("2026-12-23T00:00:00Z"));
    expect(ics).toContain("DTSTART:20261223T233000Z\r\nDTEND:20261224T013000Z");
    expect(ics).toContain("SUMMARY:펌\\, 뷰티헤어살롱");
    expect(ics).toContain("LOCATION:서울\\; 강남");
    expect(ics).toContain("DESCRIPTION:첫 줄\\n둘째 줄");
    expect(ics).toContain("STATUS:TENTATIVE");
    // A later revision of the same UID replaces the event already in the calendar.
    expect(ics).toContain("LAST-MODIFIED:20261222T010000Z\r\nSEQUENCE:3600");
  });

  it("folds long Korean lines at 75 octets without splitting a character", () => {
    const description = "가나다라마바사".repeat(20);
    const ics = visitCalendar({ ...visit, description }, new Date());
    expect(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(ics.replaceAll("\r\n ", "")).toContain(description);
  });
});

describe("deadlineLabel", () => {
  it.each([
    ["변경·취소는 방문 24시간 이전까지 가능합니다.", "방문 24시간 전"],
    ["1시간 30분 전까지", "방문 1시간 30분 전"],
    ["이틀 전", "방문 2일(48시간) 전"],
    ["당일 취소 불가", "방문 전날 밤 12시"],
    ["2일 전 18시까지", "방문 2일 전 18:00"],
  ])("explains %s as %s", (policy, label) => expect(deadlineLabel(changeDeadline(policy)!)).toBe(label));

  it("is understood when the owner copies it into the policy", () => {
    const clock = [0, 1, 2, 7].flatMap((daysBefore) =>
      [0, 60, 360, 390, 720, 750, 1_080, 1_410, 1_439].map((minute) => ({ kind: "clock" as const, daysBefore, minute })),
    );
    const before = [10, 60, 90, DAY, 2 * DAY, 7 * DAY].map((minutes) => ({ kind: "before" as const, minutes }));
    for (const deadline of [...clock, ...before]) {
      const label = deadlineLabel(deadline);
      expect(changeDeadline(`변경·취소는 ${label}까지 가능합니다.`), label).toEqual(deadline);
    }
  });

  it("reports a sentence without a deadline", () => {
    expect(changeDeadline("노쇼는 다음 예약이 어려워요")).toBeNull();
  });
});
