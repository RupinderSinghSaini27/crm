import { z } from "zod";

// The global filter. It lives in the URL (?q=...&list=...) so every tab, export and
// bookmark sees the same set. Parsed here; turned into SQL only in lib/db/filters.ts.
const text = (max: number) => z.string().trim().max(max).catch("");

export const filtersSchema = z.object({
  q: text(200),
  list: text(64),
  tag: text(100),
  company: text(64),
  title: text(200),
  location: text(200),
  added: z.enum(["", "week", "month"]).catch(""),
});

export type Filters = z.infer<typeof filtersSchema>;
export const FILTER_KEYS = Object.keys(filtersSchema.shape) as (keyof Filters)[];

export const EMPTY_FILTERS: Filters = {
  q: "",
  list: "",
  tag: "",
  company: "",
  title: "",
  location: "",
  added: "",
};

export type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseFilters(sp: SearchParams): Filters {
  const raw: Record<string, string> = {};
  for (const k of FILTER_KEYS) raw[k] = first(sp[k]);
  return filtersSchema.parse(raw);
}

export const hasFilters = (f: Filters) => FILTER_KEYS.some((k) => f[k] !== "");

/** Query string holding only the active filters, e.g. "?list=abc&q=founder" or "". */
export function filterQuery(f: Filters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) p.set(k, f[k]);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Page, sort and direction for table views. */
export function parseTableParams(sp: SearchParams) {
  const page = Math.max(1, Math.min(100000, Number.parseInt(first(sp.page), 10) || 1));
  const sort = first(sp.sort).slice(0, 80);
  const dir: "asc" | "desc" = first(sp.dir) === "asc" ? "asc" : "desc";
  return { page, sort, dir };
}

/** Start of the current week (Monday 00:00 local) and month, as ISO timestamps. */
export function periodStart(period: "week" | "month", now = new Date()): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  else d.setDate(1);
  return d.toISOString();
}
