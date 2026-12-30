import "server-only";
import { hasFilters, periodStart, type Filters } from "../filters";
import { likeParam, type Param } from "./client";

// The only place filters become SQL. Every tab, the dashboard and CSV export use these.

export interface Where {
  sql: string;
  params: Param[];
}

const tokens = (q: string) => q.split(/\s+/).filter(Boolean).slice(0, 8);

/** Matches a JSON object column whose values (not keys) contain the pattern. */
const extraLike = (col: string) => `EXISTS (SELECT 1 FROM json_each(${col}) WHERE value LIKE ? ESCAPE '\\')`;

/**
 * Conditions on contacts. The query must read
 * `FROM contacts c LEFT JOIN companies co ON co.id = c.company_id`.
 */
export function contactWhere(f: Filters, now = new Date()): Where {
  const parts: string[] = [];
  const params: Param[] = [];

  for (const t of tokens(f.q)) {
    const cols = [
      "c.full_name", "c.email", "c.title", "c.location", "c.phone", "c.linkedin_url",
      "co.name", "co.domain",
    ];
    parts.push(
      `(${cols.map((col) => `${col} LIKE ? ESCAPE '\\'`).join(" OR ")} OR ${extraLike("c.extra")})`,
    );
    for (let i = 0; i < cols.length + 1; i++) params.push(likeParam(t));
  }
  if (f.list) {
    parts.push("EXISTS (SELECT 1 FROM contact_lists cl WHERE cl.contact_id = c.id AND cl.list_id = ?)");
    params.push(f.list);
  }
  if (f.tag) {
    parts.push("EXISTS (SELECT 1 FROM contact_tags ct WHERE ct.contact_id = c.id AND ct.tag = ?)");
    params.push(f.tag);
  }
  if (f.company) {
    parts.push("c.company_id = ?");
    params.push(f.company);
  }
  if (f.title) {
    parts.push("c.title LIKE ? ESCAPE '\\'");
    params.push(likeParam(f.title));
  }
  if (f.location) {
    parts.push("(c.location LIKE ? ESCAPE '\\' OR co.location LIKE ? ESCAPE '\\')");
    params.push(likeParam(f.location), likeParam(f.location));
  }
  if (f.added) {
    parts.push("c.created_at >= ?");
    params.push(periodStart(f.added, now));
  }
  return { sql: parts.length ? parts.join(" AND ") : "1=1", params };
}

/** Subquery: ids of contacts matching the filter. */
export function matchingContactIds(f: Filters, now = new Date()): Where {
  const w = contactWhere(f, now);
  return {
    sql: `SELECT c.id FROM contacts c LEFT JOIN companies co ON co.id = c.company_id WHERE ${w.sql}`,
    params: w.params,
  };
}

/**
 * Conditions on companies, aliased `k`. A company matches when its own fields match
 * (for filters that make sense on a company) or when any of its contacts match.
 */
export function companyWhere(f: Filters, now = new Date()): Where {
  if (!hasFilters(f)) return { sql: "1=1", params: [] };

  const viaContacts = contactWhere(f, now);
  const contactPart = `EXISTS (SELECT 1 FROM contacts c LEFT JOIN companies co ON co.id = c.company_id WHERE c.company_id = k.id AND ${viaContacts.sql})`;

  // List, tag and title only describe people, so they can only match through contacts.
  if (f.list || f.tag || f.title) return { sql: contactPart, params: viaContacts.params };

  const parts: string[] = [];
  const params: Param[] = [];
  for (const t of tokens(f.q)) {
    const cols = ["k.name", "k.domain", "k.industry", "k.location", "k.website", "k.description"];
    parts.push(
      `(${cols.map((col) => `${col} LIKE ? ESCAPE '\\'`).join(" OR ")} OR ${extraLike("k.extra")})`,
    );
    for (let i = 0; i < cols.length + 1; i++) params.push(likeParam(t));
  }
  if (f.company) {
    parts.push("k.id = ?");
    params.push(f.company);
  }
  if (f.location) {
    parts.push("k.location LIKE ? ESCAPE '\\'");
    params.push(likeParam(f.location));
  }
  if (f.added) {
    parts.push("k.created_at >= ?");
    params.push(periodStart(f.added, now));
  }
  return {
    sql: `((${parts.join(" AND ")}) OR ${contactPart})`,
    params: [...params, ...viaContacts.params],
  };
}

/** Conditions on deals, aliased `d`: linked to a matching contact or company. */
export function dealWhere(f: Filters, now = new Date()): Where {
  if (!hasFilters(f)) return { sql: "1=1", params: [] };
  const ids = matchingContactIds(f, now);
  const cw = companyWhere(f, now);
  return {
    sql: `(d.contact_id IN (${ids.sql}) OR d.company_id IN (SELECT k.id FROM companies k WHERE ${cw.sql}))`,
    params: [...ids.params, ...cw.params],
  };
}

/** Conditions on tasks, aliased `t`: about a matching contact or a matching deal. */
export function taskWhere(f: Filters, now = new Date()): Where {
  if (!hasFilters(f)) return { sql: "1=1", params: [] };
  const ids = matchingContactIds(f, now);
  const dw = dealWhere(f, now);
  return {
    sql: `(t.contact_id IN (${ids.sql}) OR t.deal_id IN (SELECT d.id FROM deals d WHERE ${dw.sql}))`,
    params: [...ids.params, ...dw.params],
  };
}
