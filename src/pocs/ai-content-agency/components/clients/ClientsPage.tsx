import { FileText, PenLine, Printer } from "lucide-react";
import Link from "next/link";
import { formatNumber } from "@/core/format";
import { clientKey, type ClientRecord } from "../../domain/clients";
import { LENGTH_LABEL, TONE_LABEL, industryLabel } from "../../domain/content";
import { longDate, monthKey, shortDate } from "../../domain/dates";
import { orderCode } from "../../domain/pipeline";
import { BackLink } from "../ui/BackLink";
import { buttonClass } from "../ui/buttons";
import { DueSticker } from "../ui/DueSticker";
import { Empty, PageHeader } from "../ui/PageHeader";
import { KindTag, StageTag } from "../ui/Tags";
import ui from "../ui/ui.module.css";
import styles from "./clients.module.css";

const BASE = "/ai-content-agency";
const clientHref = (name: string) => `${BASE}/clients?name=${encodeURIComponent(name)}`;

/** The client book, or one client's page when a name is chosen. */
export function ClientsPage({
  clients,
  today,
  selected,
}: {
  clients: ClientRecord[];
  today: string;
  selected: string | null;
}) {
  if (!selected) return <ClientBook clients={clients} />;
  const client = clients.find((c) => c.name === clientKey(selected));
  if (client) return <ClientSheet client={client} today={today} />;
  return (
    <Empty title="이 고객의 의뢰가 없어요.">
      <p>의뢰를 지웠거나 상호를 고쳤을 수 있어요. 고객 목록은 의뢰서의 상호로 만들어져요.</p>
      <Link href={`${BASE}/clients`} className={buttonClass("primary")}>
        고객 목록으로
      </Link>
    </Empty>
  );
}

function ClientBook({ clients }: { clients: ClientRecord[] }) {
  return (
    <>
      <PageHeader
        title="고객"
        lead="의뢰서의 상호로 고객을 모았어요. 진행 중인 의뢰가 있는 고객이 위에 와요. 모두 예시 고객이에요."
        actions={
          <Link href={`${BASE}/report`} className={buttonClass("secondary")}>
            <Printer size={16} aria-hidden="true" />
            월간 납품 리포트
          </Link>
        }
      />
      {clients.length === 0 ? (
        <Empty title="아직 고객이 없어요.">
          <p>의뢰서를 접수하면 고객이 여기에 저절로 생겨요.</p>
          <Link href={`${BASE}/orders/new`} className={buttonClass("primary")}>
            의뢰서 쓰기
          </Link>
        </Empty>
      ) : (
        <ul className={styles.book} role="list">
          {clients.map((client) => (
            <li key={client.name}>
              <div className={styles.who}>
                <Link href={clientHref(client.name)}>{client.name}</Link>
                <span>
                  {industryLabel(client.industry)}
                  {client.contactName ? ` · ${client.contactName}` : ""}
                </span>
              </div>
              <p className={styles.keywords}>{client.keywords.slice(0, 4).join(", ") || "키워드 없음"}</p>
              <dl className={styles.counts}>
                <div data-active={client.open > 0}>
                  <dt>진행 중</dt>
                  <dd>{client.open}건</dd>
                </div>
                <div>
                  <dt>납품</dt>
                  <dd>{client.performance.delivered}건</dd>
                </div>
                <div>
                  <dt>{client.nextDue ? "다음 마감" : "마지막 의뢰"}</dt>
                  <dd>{shortDate(client.nextDue ?? client.orders[0].createdOn)}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ClientSheet({ client, today }: { client: ClientRecord; today: string }) {
  const last = client.orders[0];
  const lastDelivery = client.orders.map((order) => order.deliveredOn).filter((day) => day !== null).sort().at(-1);
  const { performance } = client;
  return (
    <>
      <BackLink href={`${BASE}/clients`}>고객</BackLink>
      <PageHeader
        title={client.name}
        lead={
          <>
            {industryLabel(client.industry)}
            {client.contactName ? ` · ${client.contactName}` : ""}
            {client.contactEmail ? ` · ${client.contactEmail}` : ""}
          </>
        }
        actions={
          <>
            <Link href={`${BASE}/orders/new?from=${last.id}`} className={buttonClass("primary")}>
              <PenLine size={16} aria-hidden="true" />
              지난 조건으로 의뢰서 쓰기
            </Link>
            {lastDelivery ? (
              <Link
                href={`${BASE}/report?month=${monthKey(lastDelivery)}&client=${encodeURIComponent(client.name)}`}
                className={buttonClass("secondary")}
              >
                <FileText size={16} aria-hidden="true" />
                납품 리포트
              </Link>
            ) : null}
          </>
        }
      />
      <div className={styles.sheet}>
        <section className={styles.panel} aria-labelledby="client-orders">
          <h2 id="client-orders">의뢰 {client.orders.length}건</h2>
          <ul className={styles.orders} role="list">
            {client.orders.map((order) => (
              <li key={order.id}>
                <span className={styles.code}>{orderCode(order.number)}</span>
                <div>
                  <Link href={`${BASE}/orders/${order.id}`}>{order.topic}</Link>
                  <p>
                    <KindTag kind={order.kind} short />
                    <StageTag status={order.status} />
                    <span>
                      {order.deliveredOn
                        ? `${shortDate(order.deliveredOn)} 납품 · ${formatNumber(order.delivered?.characters ?? 0)}자`
                        : `${shortDate(order.createdOn)} 접수`}
                    </span>
                  </p>
                </div>
                <DueSticker dueDate={order.dueDate} today={today} status={order.status} deliveredOn={order.deliveredOn} />
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.panel} aria-labelledby="client-habits">
          <h2 id="client-habits">이 고객의 기록</h2>
          <dl className={styles.facts}>
            <div>
              <dt>진행 중</dt>
              <dd>{client.nextDue ? `${client.open}건, 다음 마감 ${longDate(client.nextDue)}` : "없음"}</dd>
            </div>
            <div>
              <dt>납품</dt>
              <dd>
                {performance.delivered}건 · {formatNumber(client.characters)}자
              </dd>
            </div>
            <div>
              <dt>마감 준수</dt>
              <dd>{performance.onTimeRate === null
                  ? "납품 기록 없음"
                  : `${performance.delivered}건 중 ${performance.onTime}건`}</dd>
            </div>
            <div>
              <dt>평균 소요</dt>
              <dd>
                {performance.averageTurnaroundDays === null
                  ? "납품 기록 없음"
                  : `${formatNumber(performance.averageTurnaroundDays, 1)}일`}
              </dd>
            </div>
            <div>
              <dt>지난 말투</dt>
              <dd>
                {TONE_LABEL[last.tone]} · {LENGTH_LABEL[last.length]}
              </dd>
            </div>
          </dl>
          <h3 className={ui.subTitle}>자주 쓰는 키워드</h3>
          {client.keywords.length > 0 ? (
            <ul className={styles.chips} role="list">
              {client.keywords.map((keyword) => (
                <li key={keyword}>{keyword}</li>
              ))}
            </ul>
          ) : (
            <p>의뢰서에 적은 키워드가 없어요.</p>
          )}
        </section>
      </div>
    </>
  );
}
