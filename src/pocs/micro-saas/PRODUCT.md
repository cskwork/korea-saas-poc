# Product

<!-- impeccable:product-schema 1 -->

> Source note: written without a live interview. The owner approved the "Signed Ledger" revamp
> "as recommended" (2026-09-24), so every fact below is inferred from the legacy POC
> (`pocs/03-micro-saas/`: README, copy, app code) and the platform brief that moved it into the
> shared Next.js app. This port ran unattended (no question tool, no user present); items marked
> (assumption) were not confirmed by the owner.

## Platform

web

## Users

- **Primary: the shop owner (사장님)** of a reservation-based Korean small business: hair salon,
  nail shop, clinic, or café. The demo shop is a hair salon ("뷰티헤어살롱"). They check and change
  today's bookings between customers, mostly on a phone at the counter, sometimes on a tablet or
  desktop at reception (assumption, based on the mobile-first README and the counter workflow).
- **Secondary: the shop's customer**, who books through the shop's public booking page on a phone.
- **Tertiary: a prospective buyer** comparing plans on the pricing page.

## Product Purpose

예약잇다 moves a shop from a handwritten 예약장 (paper appointment book) to a digital one, so the owner
spends less time on the phone, sees no-shows coming, and keeps a customer record without extra work.
Success for the owner: in one glance they know who comes next today and what still needs a decision.

## Positioning

One small tool that joins the owner's book, the customer's booking page, and KakaoTalk 알림톡
notices, sized and priced for a one-chair or few-chair Korean shop rather than for chains.

## Operating Context

- Owner flow: dashboard (today's counts, today's day-book, bookings still waiting for a decision,
  this week's volume) → confirm or cancel pending bookings with one stamp (undoable) → calendar by
  month → add a booking by hand, or into a free slot → look up a customer and their history →
  adjust shop hours, seats and services in settings.
- Customer flow: pick a service → pick a date and a free 30-minute slot → leave name and phone → a
  stamped receipt; the booking lands as 대기 (pending) for the owner. The same browser finds it again under 내 예약 at the
  top of `/micro-saas/book` (a cookie holds the last five booking ids). A 010 number needs all 11 digits.
- Finding a booking: 예약 관리 has a list next to the calendar (`/micro-saas/bookings`) with search, period and status in
  the address, 예약장 CSV export of the filtered rows, and pages.
- 월 결산 (`/micro-saas/stats?month=YYYY-MM`) reads the book for one month: bookings, confirmed sales, services, busy
  hours and days. 다시 부를 손님 (`/micro-saas/customers?due=1`) are those past 1.5 times their usual interval, with at
  least three visits and no next booking.
- After booking, the customer's own page (`/micro-saas/book/<booking id>`) shows the current stamp, adds the
  visit to their calendar (.ics), and moves or cancels it. A moved booking returns to 대기.
- Notices go out as KakaoTalk 알림톡 (confirm, reminder, missed visit, cancel); the app sends nothing. 안내 문구 lists who is due a
  reminder or a cancellation notice and gives the finished text to copy.
- Business hours, closed weekdays, seats (bookings the shop can serve at once) and the service list
  come from the shop's settings; bookable slots are derived from them.

## Capabilities and Constraints

- A module of the shared Next.js app (`src/pocs/micro-saas`, routes under `/micro-saas`), deployed
  with the other nine products as one Vercel project.
- The customer page shows no owner controls. The owner opens it with `?preview=1`, which adds a bar back to the book.
- Data is scoped per workspace; a visitor's changes travel in their browser (docs/adr/0004). A workspace is today an
  anonymous visitor (cookie); every visitor gets their own sample shop on first visit and can
  restore it with "데모 데이터 초기화".
- Bookings occupy their service's duration in 30-minute slots. The public booking page refuses a
  slot that is full, past, outside hours, or on a closed day (checked on the server inside a
  locked transaction), or more than 60 days ahead. Customers may move or cancel until the deadline written in
  the shop's own 취소 규정 ("24시간 이전", "이틀 전", "전날 18시", "전날 낮 12시", "당일 취소 불가"); without one, until the
  visit starts. The settings form shows the deadline it read, or says that it found none. The owner may
  knowingly book over a full slot.
- No real 알림톡 sending, no payments, no staff accounts or login.
- Statuses: 확정 (confirmed), 대기 (pending), 취소 (cancelled), 안 오심 (no_show). All of them stay in the book. 안 오심 is
  offered only once the visit time has passed, takes one tap and can be undone; it counts neither as a visit nor as sales.
  Moving such a booking to a time still ahead makes it 확정 again, with the usual check for a free seat.
- Services in the demo: 커트 ₩15,000/30분, 펌 ₩50,000/120분, 염색 ₩40,000/90분, 클리닉 ₩30,000/60분,
  드라이 ₩10,000/20분; the owner can add, edit, pause and delete services.
- Plans shown: Free ₩0, Pro ₩30,000/월, Business ₩80,000/월, with the feature table as written.
  These are POC plan ideas, not live prices; switching plans in the demo takes no payment and does
  not enforce limits (assumption: limits are shown against real usage, not enforced).

## Brand Commitments

- Name: 예약잇다 (YeyakItda). Korean UI throughout.
- KakaoTalk 알림톡 preview keeps Kakao's own chat look (yellow bubble buttons, blue-grey chat ground),
  because it previews a real third-party surface.
- Status colours carry meaning: 확정 = green, 대기 = amber/yellow, 취소 = red (from the README).

## Evidence on Hand

- Demo shop, address, phone, customers, and bookings are synthetic sample data generated by
  `db/seed.ts`, relative to today's date in Asia/Seoul.
- Illustrations and the OG image are generated artwork of a fictional shop (`docs/asset-register.md`).
- There are no real customers, testimonials, usage numbers, or reviews. Do not invent any.

## Product Principles

1. Today first: the next customer and the open decisions outrank every chart.
2. One tap at the counter: common actions (confirm, cancel, add) take one tap and work one-handed.
3. The paper book's clarity, not its limits: time reads down the page, names read across.
4. Honest demo: synthetic data stays labelled as sample; prices stay labelled as plans.

## Accessibility & Inclusion

- Readable at arm's length at the counter: large time labels, strong contrast (WCAG AA minimum).
- Status must never rely on colour alone (label text always present).
- Keyboard and screen-reader use for the owner console and the booking flow (assumption: standard AA).
