/**
 * Workspace cookie contract, shared by the proxy (edge of the request) and the
 * server data layer. Kept dependency-free so it can run in any runtime.
 */
export const WORKSPACE_COOKIE = "ksp_ws";

/** One year: a visitor keeps their demo workspace across visits. */
export const WORKSPACE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Used when a request carries no workspace cookie at all (cookies disabled,
 * crawlers). Everyone without a cookie shares this read-mostly sandbox.
 */
export const FALLBACK_WORKSPACE_ID = "00000000-0000-4000-8000-000000000000";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isWorkspaceId(value: string | undefined | null): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/**
 * When this visitor's sample data was laid out (`<hour since epoch>`), so every server instance builds
 * the same rows. A trailing `.db` marks a workspace that may have rows in the shared database.
 */
export const SAMPLE_COOKIE = "ksp_at";

const HOUR = 3_600_000;
const SEOUL_OFFSET = 9 * HOUR;

export interface SampleTime {
  /** The hour, in ms. */
  at: number;
  inDatabase: boolean;
}

export function parseSampleTime(value: string | undefined): SampleTime | null {
  const match = /^(\d{5,7})(\.db)?$/.exec(value ?? "");
  return match ? { at: Number(match[1]) * HOUR, inDatabase: Boolean(match[2]) } : null;
}

export const formatSampleTime = ({ at, inDatabase }: SampleTime) =>
  `${Math.floor(at / HOUR)}${inDatabase ? ".db" : ""}`;

const seoulDay = (ms: number) => Math.floor((ms + SEOUL_OFFSET) / (24 * HOUR));

/** Midnight in Seoul: shared by everyone without a cookie, so their links last the day. */
export const startOfSeoulDay = (now: number) => seoulDay(now) * 24 * HOUR - SEOUL_OFFSET;

/**
 * The sample time a page load should have, or null when the current one still fits. Sample data is
 * "today's", so it moves on with the calendar; anything the visitor changed keeps its own moment.
 */
export function nextSampleTime(current: string | undefined, knownVisitor: boolean, now: number): SampleTime | null {
  const parsed = parseSampleTime(current);
  if (!parsed) return { at: now - (now % HOUR), inDatabase: knownVisitor };
  return seoulDay(parsed.at) === seoulDay(now) ? null : { at: now - (now % HOUR), inDatabase: parsed.inDatabase };
}
