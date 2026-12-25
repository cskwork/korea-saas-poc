/** The customer list's address: ?q=&sort=&due=. Defaults stay out of it. */

export type CustomerSort = "visits" | "recent" | "name";

export interface CustomerListParams {
  query: string;
  sort: CustomerSort;
  /** Only regulars who are overdue (see ./revisit). */
  due: boolean;
}

export function parseCustomerList(raw: { q?: string; sort?: string; due?: string }): CustomerListParams {
  return {
    // Postgres text cannot hold a NUL, which a hand-edited address can.
    query: (raw.q ?? "").replaceAll("\0", "").slice(0, 40),
    sort: raw.sort === "recent" || raw.sort === "name" ? raw.sort : "visits",
    due: raw.due === "1",
  };
}

export function customerListQuery({ query, sort, due }: CustomerListParams): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (sort !== "visits") params.set("sort", sort);
  if (due) params.set("due", "1");
  const search = params.toString();
  return search ? `?${search}` : "";
}
