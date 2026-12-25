"use client";

import { PenLine, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { formatDate } from "@/core/format";
import { Headline } from "../components/dashboard/Headline";
import { MonthLedger } from "../components/dashboard/MonthLedger";
import { RecentDrafts } from "../components/dashboard/RecentDrafts";
import { Stand } from "../components/dashboard/Stand";
import { Throughput } from "../components/dashboard/Throughput";
import { TierFlow } from "../components/dashboard/TierFlow";
import dashboardStyles from "../components/dashboard/dashboard.module.css";
import { Generator } from "../components/drafts/Generator";
import { DraftList, LibraryFilters } from "../components/drafts/Library";
import { Board } from "../components/orders/Board";
import { BoardFilters } from "../components/orders/BoardFilters";
import { FixRequests } from "../components/orders/FixRequests";
import { OrderSheet } from "../components/orders/OrderSheet";
import { ReceiptSheet } from "../components/orders/ReceiptSheet";
import { RequestPage } from "../components/orders/RequestPage";
import { CaseBoard, CaseFilters } from "../components/portfolio/CaseBoard";
import { InquiryForm } from "../components/pricing/InquiryForm";
import { PlanPoles } from "../components/pricing/PlanPoles";
import { WithdrawInquiry } from "../components/pricing/WithdrawInquiry";
import pricingStyles from "../components/pricing/pricing.module.css";
import { ClientShell } from "../components/shell/ClientShell";
import { ConsoleShell } from "../components/shell/ConsoleShell";
import { BackLink } from "../components/ui/BackLink";
import { buttonClass } from "../components/ui/buttons";
import { Empty, PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import ui from "../components/ui/ui.module.css";
import { PLANS } from "../domain/plans";
import { ClientsPage } from "../components/clients/ClientsPage";
import { DraftSheet } from "../components/drafts/DraftSheet";
import { DeliverySheet } from "../components/orders/DeliverySheet";
import { NewOrderSheet } from "../components/orders/NewOrderSheet";
import { ReportPage } from "../components/report/ReportPage";
import { DemoProvider, type GeulpumActions } from "./context";

/**
 * The browser-only 글품: the original pages' components, fed by the same stores running on a
 * PGlite database in this browser (./queries, ./actions). Nothing here reaches the server's database.
 */

const BASE = "/ai-content-agency";
/** Fired by ./database after every browser mutation (kept in sync with DEMO_CHANGE_EVENT there). */
const DEMO_CHANGE_EVENT = "geulpum-demo-change";

type Queries = typeof import("./queries");
type SearchParams = Record<string, string | string[] | undefined>;

/** The logical page under /ai-content-agency, matched on the server from the URL segments. */
export type DemoRoute =
  | { name: "home" | "orders" | "newOrder" | "request" | "write" | "drafts" | "portfolio" | "pricing" | "clients" | "report" }
  | { name: "order" | "receipt" | "delivery" | "draft"; id: string };

// The browser modules load only in the browser, on first use: no database code runs during SSR.
const loadQueries = (): Promise<Queries> => import("./queries");
let actionsModule: Promise<GeulpumActions> | undefined;
/** Typed as the server action set, so a renamed or reshaped browser action fails the typecheck here. */
const loadActions = (): Promise<GeulpumActions> => (actionsModule ??= import("./actions"));

function lazy<K extends keyof GeulpumActions>(name: K): GeulpumActions[K] {
  const run = async (...args: unknown[]) => {
    const actions = await loadActions();
    return (actions[name] as (...input: unknown[]) => Promise<unknown>)(...args);
  };
  return run as unknown as GeulpumActions[K];
}

/** The browser stand-ins for every server action, same names and signatures. */
const demoActions: GeulpumActions = {
  createOrderAction: lazy("createOrderAction"),
  updateOrderAction: lazy("updateOrderAction"),
  setContactAction: lazy("setContactAction"),
  moveOrderAction: lazy("moveOrderAction"),
  deleteOrderAction: lazy("deleteOrderAction"),
  draftFromOrderAction: lazy("draftFromOrderAction"),
  generateDraftAction: lazy("generateDraftAction"),
  regenerateDraftAction: lazy("regenerateDraftAction"),
  editDraftAction: lazy("editDraftAction"),
  restoreVersionAction: lazy("restoreVersionAction"),
  linkDraftAction: lazy("linkDraftAction"),
  deleteDraftAction: lazy("deleteDraftAction"),
  publishCaseAction: lazy("publishCaseAction"),
  deleteCaseAction: lazy("deleteCaseAction"),
  updateCaseAction: lazy("updateCaseAction"),
  selectPlanAction: lazy("selectPlanAction"),
  inquiryAction: lazy("inquiryAction"),
  deleteInquiryAction: lazy("deleteInquiryAction"),
  resetDemoAction: lazy("resetDemoAction"),
};

/** The console frame (masthead, footer, reset) running on the browser actions. */
export function DemoConsoleFrame({ children }: { children: React.ReactNode }) {
  return (
    <DemoProvider actions={demoActions}>
      <ConsoleShell aiMode="template" browserDemo>
        {children}
      </ConsoleShell>
    </DemoProvider>
  );
}

export function DemoRenderer({ route }: { route: DemoRoute }) {
  // Filters, versions and months live in the address, and all data is in this browser: reading the
  // query here lets a link that only changes it work without a new page from the server.
  const search: SearchParams = Object.fromEntries(useSearchParams());
  if (route.name === "delivery") {
    return (
      <ClientShell role="콘텐츠 대행 · 납품서">
        <DeliveryView key={route.id} id={route.id} />
      </ClientShell>
    );
  }
  if (route.name === "receipt") {
    return (
      <DemoProvider actions={demoActions}>
      <ClientShell role="콘텐츠 대행 · 접수 안내">
        <ReceiptView key={route.id} id={route.id} />
      </ClientShell>
      </DemoProvider>
    );
  }
  if (route.name === "request") {
    return (
      <DemoProvider actions={demoActions}>
        <ClientShell role="콘텐츠 대행 · 글 맡기기">
          <RequestView />
        </ClientShell>
      </DemoProvider>
    );
  }
  return (
    <DemoConsoleFrame>
      <ConsoleView route={route} search={search} />
    </DemoConsoleFrame>
  );
}

function ConsoleView({ route, search }: { route: DemoRoute; search: SearchParams }) {
  switch (route.name) {
    case "home":
      return <DashboardView />;
    case "orders":
      return <OrdersView search={search} />;
    case "newOrder":
      return <NewOrderView search={search} />;
    case "order":
      return <OrderView key={route.id} id={route.id} justReceived={search.new === "1"} />;
    case "write":
      return <WriteView search={search} />;
    case "drafts":
      return <DraftsView search={search} />;
    case "draft":
      return <DraftView key={route.id} id={route.id} search={search} />;
    case "portfolio":
      return <PortfolioView search={search} />;
    case "pricing":
      return <PricingView />;
    case "clients":
      return <ClientsView search={search} />;
    case "report":
      return <ReportView search={search} />;
    // Client pages have their own frame.
    case "request":
    case "receipt":
    case "delivery":
      return null;
  }
}

// ------------------------------------------------------------------ data

type Load<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; error: Error };

/**
 * Runs a browser query for the current page and runs it again after every demo change.
 * A refresh keeps the page on screen (forms keep their state); only the first load shows the skeleton.
 * `key` names what is being read; a new key reads again.
 */
function useDemoQuery<T>(key: string, read: (queries: Queries) => Promise<T>): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // `read` is rebuilt every render; `key` carries everything it depends on.
  const run = useEffectEvent(read);

  useEffect(() => {
    let active = true;
    const load = () =>
      loadQueries()
        .then((queries) => run(queries))
        .then(
          (data) => active && setState({ status: "ready", data }),
          (error: unknown) =>
            active && setState({ status: "error", error: error instanceof Error ? error : new Error(String(error)) }),
        );
    void load();
    window.addEventListener(DEMO_CHANGE_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DEMO_CHANGE_EVENT, load);
    };
  }, [key, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };
  return [state, retry];
}

type SkeletonShape = Parameters<typeof Skeleton>[0]["shape"];

/** Loading and failure states shared by every page; renders the page once the data is in. */
function Loaded<T>({
  load,
  retry,
  shape,
  label,
  children,
}: {
  load: Load<T>;
  retry: () => void;
  shape: SkeletonShape;
  label: string;
  children: (data: T) => React.ReactNode;
}) {
  if (load.status === "loading") return <Skeleton shape={shape} label={label} />;
  if (load.status === "error") {
    return (
      <div role="alert">
        <Empty title="샘플 작업실을 열지 못했어요.">
          <p>{load.error.message || "브라우저에 저장된 예시 데이터를 읽지 못했어요."}</p>
          <div className={ui.pageActions}>
            <button type="button" className={buttonClass("primary")} onClick={retry}>
              <RotateCcw size={16} aria-hidden="true" />
              다시 시도
            </button>
          </div>
        </Empty>
      </div>
    );
  }
  return <>{children(load.data)}</>;
}

// ------------------------------------------------------------------ pages

function DashboardView() {
  const [load, retry] = useDemoQuery("home", (q) => q.getDashboard());
  return (
    <Loaded load={load} retry={retry} shape="dashboard" label="현황을 불러오는 중">
      {(dashboard) => (
        <>
          <Headline today={dashboard.today} counts={dashboard.headline} plan={dashboard.usage.plan} fixes={dashboard.fixes} />
          <Stand timeline={dashboard.timeline} today={dashboard.today} />
          <div className={dashboardStyles.lower}>
            <div className={dashboardStyles.section}>
              <TierFlow counts={dashboard.pipeline} />
              <MonthLedger usage={dashboard.usage} output={dashboard.output} performance={dashboard.performance} />
            </div>
            <div className={dashboardStyles.section}>
              <Throughput weeks={dashboard.throughput} />
              <RecentDrafts drafts={dashboard.recentDrafts} />
            </div>
          </div>
        </>
      )}
    </Loaded>
  );
}

function OrdersView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery(`orders?${JSON.stringify([search.q, search.kind])}`, async (queries) => {
    const q = queries.parseQuery(search.q);
    const kind = queries.parseKind(search.kind);
    return { q, kind, ...(await queries.getOrderBoard({ q, kind })) };
  });
  return (
    <>
      <PageHeader
        title="의뢰 게시대"
        lead="의뢰는 단계마다 한 줄씩 걸려요. 마감일이 가까운 순서로 왼쪽부터 걸리고, 버튼 하나로 다음 단계로 옮겨요. 납품은 의뢰에서 보낼 원고를 골라서 해요."
      />
      <Loaded load={load} retry={retry} shape="board" label="게시대를 불러오는 중">
        {({ q, kind, orders, today }) => (
          <>
            <BoardFilters q={q} kind={kind} total={orders.length} />
            <Board orders={orders} today={today} showAllDelivered={search.all === "1"} filtered={Boolean(q || kind)} />
          </>
        )}
      </Loaded>
    </>
  );
}

function NewOrderView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery(`orders/new?${search.from ?? ""}`, (q) => q.getNewOrderContext(search.from));
  return (
    <>
      <BackLink href={`${BASE}/orders`}>의뢰 게시대</BackLink>
      <PageHeader
        title="의뢰서 쓰기"
        lead="고객이 원하는 것을 적어 두면, 접수 단계에 걸리고 마감일까지 게시대에서 챙길 수 있어요."
      />
      <Loaded load={load} retry={retry} shape="form" label="의뢰서를 불러오는 중">
        {(context) => <NewOrderSheet action={demoActions.createOrderAction} {...context} />}
      </Loaded>
    </>
  );
}

function OrderMissing() {
  return (
    <Empty title="이 의뢰를 찾을 수 없어요.">
      <p>삭제됐거나, 데모 데이터를 초기화해서 번호가 바뀌었을 수 있어요.</p>
      <Link href={`${BASE}/orders`} className={buttonClass("primary")}>
        의뢰 게시대로
      </Link>
    </Empty>
  );
}

function OrderView({ id, justReceived }: { id: string; justReceived: boolean }) {
  const [load, retry] = useDemoQuery(`orders/${id}`, (q) => q.getOrder(id));
  return (
    <Loaded load={load} retry={retry} shape="document" label="의뢰를 불러오는 중">
      {(detail) => (detail ? <OrderSheet detail={detail} aiMode="template" justReceived={justReceived} /> : <OrderMissing />)}
    </Loaded>
  );
}

function WriteView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery("write", (q) => q.getOpenOrders());
  return (
    <>
      <PageHeader
        title="시안 쓰기"
        lead="조건을 적으면 기본 양식에 맞춰 첫 시안을 써요. 쓴 시안은 원고함에 v1로 저장되고, 에디터가 고치거나 다시 쓸 때마다 버전이 쌓여요."
      />
      <Loaded load={load} retry={retry} shape="form" label="시안 쓰기를 불러오는 중">
        {(orders) => (
          <Generator
            key={String(search.order ?? "blank")}
            orders={orders.map(({ id, number, clientName, kind, topic, keywords, tone, length }) => ({
              id,
              number,
              clientName,
              kind,
              topic,
              keywords,
              tone,
              length,
            }))}
            initialOrderId={typeof search.order === "string" ? search.order : null}
            aiMode="template"
          />
        )}
      </Loaded>
    </>
  );
}

function DraftsView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery(`drafts?${JSON.stringify([search.q, search.kind, search.sort])}`, async (queries) => {
    const q = queries.parseQuery(search.q);
    const kind = queries.parseKind(search.kind);
    const sort = queries.parseSort(search.sort);
    return { q, kind, sort, drafts: await queries.getDraftLibrary({ q, kind, sort }), fixes: await queries.getFixRequests() };
  });
  return (
    <Loaded load={load} retry={retry} shape="list" label="원고함을 불러오는 중">
      {({ q, kind, sort, drafts, fixes }) => (
        <>
          <PageHeader
            title="원고함"
            lead={`${q || kind ? "찾은 원고" : "원고"} ${drafts.length}편. 노란 표시는 아직 채우지 않은 [확인 필요] 자리예요.`}
            actions={
              <Link href={`${BASE}/write`} className={buttonClass("primary")}>
                <PenLine size={18} aria-hidden="true" />
                시안 쓰기
              </Link>
            }
          />
          <FixRequests fixes={fixes} />
          <LibraryFilters q={q} kind={kind} sort={sort} />
          <DraftList drafts={drafts} filtered={Boolean(q || kind)} />
        </>
      )}
    </Loaded>
  );
}

function DraftMissing() {
  return (
    <Empty title="이 원고를 찾을 수 없어요.">
      <p>삭제됐거나, 데모 데이터를 초기화해서 사라졌을 수 있어요.</p>
      <Link href={`${BASE}/drafts`} className={buttonClass("primary")}>
        원고함으로
      </Link>
    </Empty>
  );
}

function DraftView({ id, search }: { id: string; search: SearchParams }) {
  const [load, retry] = useDemoQuery(`drafts/${id}`, (q) => q.getDraft(id));
  return (
    <Loaded load={load} retry={retry} shape="document" label="원고를 불러오는 중">
      {(detail) => (detail ? <DraftSheet detail={detail} query={search} /> : <DraftMissing />)}
    </Loaded>
  );
}

function ClientsView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery("clients", (q) => q.getClients());
  return (
    <Loaded load={load} retry={retry} shape="list" label="고객 장부를 불러오는 중">
      {(data) => <ClientsPage {...data} selected={typeof search.name === "string" ? search.name : null} />}
    </Loaded>
  );
}

function ReportView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery(`report?${JSON.stringify([search.month, search.client])}`, (q) =>
    q.getMonthlyReport({ month: search.month, client: search.client }),
  );
  return (
    <Loaded load={load} retry={retry} shape="list" label="월간 리포트를 불러오는 중">
      {(data) => <ReportPage {...data} />}
    </Loaded>
  );
}

function PortfolioView({ search }: { search: SearchParams }) {
  const [load, retry] = useDemoQuery(`portfolio?${JSON.stringify([search.industry, search.kind])}`, async (queries) => {
    const industry = queries.parseIndustry(search.industry);
    const kind = queries.parseKind(search.kind);
    return { industry, kind, ...(await queries.getCases({ industry, kind })) };
  });
  return (
    <>
      <PageHeader
        title="사례 게시판"
        lead="샘플 표시가 붙은 사례는 예시로 만든 작업이에요. 납품을 마친 의뢰를 올리면 실제 원고와 함께 여기에 걸려요."
      />
      <Loaded load={load} retry={retry} shape="wall" label="사례를 불러오는 중">
        {({ industry, kind, items, industryCounts, total }) => (
          <>
            <CaseFilters industry={industry} kind={kind} counts={industryCounts} total={total} />
            <CaseBoard items={items} filtered={Boolean(industry || kind)} />
          </>
        )}
      </Loaded>
    </>
  );
}

function PricingView() {
  const [load, retry] = useDemoQuery("pricing", (q) => q.getPricing());
  return (
    <>
      <PageHeader
        title="요금제"
        lead="한 달에 맡길 의뢰 수와 콘텐츠 유형으로 골라요. 요금제는 언제든 바꿀 수 있고, 바꾼 기록은 아래에 남아요."
      />
      <Loaded load={load} retry={retry} shape="plans" label="요금제를 불러오는 중">
        {(pricing) => <PricingSheet {...pricing} />}
      </Loaded>
    </>
  );
}

function PricingSheet({ plan, used, history, inquiries, openKinds }: Awaited<ReturnType<Queries["getPricing"]>>) {
  const current = PLANS[plan];
  return (
    <>
      <p className={pricingStyles.usage}>
        <strong>{current.name}</strong>
        <span>
          이번 달 의뢰 {used}건{current.monthlyQuota === null ? " · 건수 제한 없음" : ` / ${current.monthlyQuota}건`}
        </span>
      </p>
      <PlanPoles current={plan} used={used} openKinds={openKinds} />
      <p className={pricingStyles.demoNote}>데모 요금제예요. 요금제를 바꾸면 선택만 기록되고 결제는 이뤄지지 않아요.</p>

      <div className={pricingStyles.lower}>
        <section className={pricingStyles.panel} aria-labelledby="inquiry-title">
          <h2 id="inquiry-title" className={pricingStyles.panelTitle}>
            엔터프라이즈 견적 문의
          </h2>
          <p>여러 브랜드나 채널을 한꺼번에 맡기려면 규모를 알려 주세요. 문의 내용은 이 브라우저에만 저장돼요.</p>
          <InquiryForm />
          {inquiries.length > 0 ? (
            <ul className={pricingStyles.history} role="list" aria-label="남긴 문의">
              {inquiries.map((inquiry) => (
                <li key={inquiry.id}>
                  <span>
                    {inquiry.companyName} · 월 {inquiry.monthlyVolume}건
                  </span>
                  <time dateTime={inquiry.createdAt.toISOString()}>
                    {formatDate(inquiry.createdAt, { month: "long", day: "numeric" })}
                  </time>
                  <WithdrawInquiry inquiryId={inquiry.id} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <section className={pricingStyles.panel} aria-labelledby="history-title">
          <h2 id="history-title" className={pricingStyles.panelTitle}>
            요금제 변경 기록
          </h2>
          <ul className={pricingStyles.history} role="list">
            {history.map((change) => (
              <li key={change.id}>
                <span>{PLANS[change.plan].name}</span>
                <time dateTime={change.createdAt.toISOString()}>
                  {formatDate(change.createdAt, { dateStyle: "medium" })}
                </time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ client pages

function RequestView() {
  const [load, retry] = useDemoQuery("request", (q) => q.getNewOrderContext());
  return (
    <Loaded load={load} retry={retry} shape="form" label="글 맡기기 화면을 불러오는 중">
      {({ plan, used, today, requests }) => (
        <RequestPage action={demoActions.createOrderAction} plan={plan} used={used} today={today} requests={requests} />
      )}
    </Loaded>
  );
}

function ReceiptView({ id }: { id: string }) {
  const [load, retry] = useDemoQuery(`orders/${id}/receipt`, (q) => q.getOrder(id));
  return (
    <Loaded load={load} retry={retry} shape="document" label="접수 안내를 불러오는 중">
      {(detail) =>
        detail ? (
          <ReceiptSheet detail={detail} />
        ) : (
          <Empty title="이 접수 안내를 찾을 수 없어요.">
            <p>의뢰를 보낸 브라우저에서만 볼 수 있어요. 다른 기기라면 처음 보낸 기기에서 열어 주세요.</p>
          </Empty>
        )
      }
    </Loaded>
  );
}

function DeliveryView({ id }: { id: string }) {
  const [load, retry] = useDemoQuery(`orders/${id}/delivery`, (q) => q.getOrder(id));
  return (
    <Loaded load={load} retry={retry} shape="document" label="납품서를 불러오는 중">
      {(detail) =>
        detail ? (
          <DeliverySheet detail={detail} />
        ) : (
          <Empty title="이 납품서를 찾을 수 없어요.">
            <p>주소가 바뀌었거나 납품이 취소됐을 수 있어요. 보내 준 담당자에게 새 주소를 받아 주세요.</p>
          </Empty>
        )
      }
    </Loaded>
  );
}
