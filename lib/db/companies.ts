import "server-only";
import type { Filters } from "../filters";
import type { Company, Extra } from "../types";
import { all, get, newId, nowIso, orNull, parseExtra, run, str, tx, type Param } from "./client";
import { listFields } from "./custom-fields";
import { companyWhere } from "./filters";
import { orderBy } from "./sort";

export interface CompanyValues {
  name: string;
  domain: string;
  website: string;
  linkedinUrl: string;
  industry: string;
  employees: string;
  location: string;
  description: string;
  extra: Extra;
}

export const EMPTY_COMPANY: CompanyValues = {
  name: "", domain: "", website: "", linkedinUrl: "", industry: "", employees: "",
  location: "", description: "", extra: {},
};

const SELECT = `SELECT k.*, (SELECT COUNT(*) FROM contacts c2 WHERE c2.company_id = k.id) AS contact_count
                FROM companies k`;

function toCompany(r: Record<string, unknown>): Company {
  return {
    id: str(r.id),
    name: str(r.name),
    domain: str(r.domain),
    website: str(r.website),
    linkedinUrl: str(r.linkedin_url),
    industry: str(r.industry),
    employees: str(r.employees),
    location: str(r.location),
    description: str(r.description),
    extra: parseExtra(r.extra),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    contactCount: Number(r.contact_count ?? 0),
  };
}

const SORTS: Record<string, string> = {
  name: "k.name COLLATE NOCASE",
  domain: "k.domain",
  industry: "k.industry COLLATE NOCASE",
  employees: "k.employees",
  location: "k.location COLLATE NOCASE",
  website: "k.website",
  linkedinUrl: "k.linkedin_url",
  contactCount: "contact_count",
  createdAt: "k.created_at",
  updatedAt: "k.updated_at",
};

export function listCompanies(opts: {
  filters: Filters;
  sort?: string;
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}) {
  const w = companyWhere(opts.filters);
  const fields = listFields("company");
  const order = orderBy(
    opts.sort ?? "", opts.dir ?? "desc", SORTS, fields, "k.extra",
    { key: "createdAt", dir: "desc" }, "k.id",
  );
  const total = Number(get<{ n: number }>(`SELECT COUNT(*) AS n FROM companies k WHERE ${w.sql}`, ...w.params)?.n ?? 0);
  const size = opts.pageSize ?? 50;
  const page = opts.page ?? 1;
  const rows = all(
    `${SELECT} WHERE ${w.sql} ${order.sql} LIMIT ? OFFSET ?`,
    ...w.params, ...order.params, size, (page - 1) * size,
  ).map(toCompany);
  return { rows, total, order };
}

/** Every matching company (no paging), for CSV export. */
export function exportCompanies(filters: Filters): Company[] {
  const w = companyWhere(filters);
  return all(`${SELECT} WHERE ${w.sql} ORDER BY k.name COLLATE NOCASE`, ...w.params).map(toCompany);
}

export function companiesByIds(ids: string[]): Company[] {
  if (!ids.length) return [];
  const marks = ids.map(() => "?").join(", ");
  return all(`${SELECT} WHERE k.id IN (${marks}) ORDER BY k.name COLLATE NOCASE`, ...(ids as Param[])).map(toCompany);
}

export function getCompany(id: string): Company | undefined {
  const r = get(`${SELECT} WHERE k.id = ?`, id);
  return r ? toCompany(r) : undefined;
}

/** Name search for pickers. */
export function findCompanies(q: string, limit = 10): { id: string; name: string; domain: string }[] {
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  return all<{ id: string; name: string; domain: string | null }>(
    `SELECT id, name, domain FROM companies
     WHERE name LIKE ? ESCAPE '\\' OR domain LIKE ? ESCAPE '\\'
     ORDER BY name COLLATE NOCASE LIMIT ?`,
    like, like, limit,
  ).map((r) => ({ id: r.id, name: r.name, domain: str(r.domain) }));
}

export const companyIdByDomain = (domain: string) =>
  domain ? get<{ id: string }>("SELECT id FROM companies WHERE domain = ?", domain)?.id : undefined;

export function companyIdByName(name: string, preferNoDomain = false): string | undefined {
  if (!name) return undefined;
  const sql = preferNoDomain
    ? "SELECT id FROM companies WHERE name = ? COLLATE NOCASE AND domain IS NULL ORDER BY created_at LIMIT 1"
    : "SELECT id FROM companies WHERE name = ? COLLATE NOCASE ORDER BY created_at LIMIT 1";
  return get<{ id: string }>(sql, name)?.id;
}

const cleanExtra = (extra: Extra): Extra =>
  Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== ""));

export function insertCompany(v: CompanyValues): string {
  const id = newId();
  const now = nowIso();
  run(
    `INSERT INTO companies (id, name, domain, website, linkedin_url, industry, employees, location,
       description, extra, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, v.name, orNull(v.domain), orNull(v.website), orNull(v.linkedinUrl), orNull(v.industry),
    orNull(v.employees), orNull(v.location), orNull(v.description),
    JSON.stringify(cleanExtra(v.extra)), now, now,
  );
  return id;
}

/** Overwrite every core field and replace custom values (used by the edit form). */
export function replaceCompany(id: string, v: CompanyValues): void {
  run(
    `UPDATE companies SET name = ?, domain = ?, website = ?, linkedin_url = ?, industry = ?,
       employees = ?, location = ?, description = ?, extra = ?, updated_at = ? WHERE id = ?`,
    v.name, orNull(v.domain), orNull(v.website), orNull(v.linkedinUrl), orNull(v.industry),
    orNull(v.employees), orNull(v.location), orNull(v.description),
    JSON.stringify(cleanExtra(v.extra)), nowIso(), id,
  );
}

/**
 * Merge new values into a company: non-empty values overwrite, empty values never erase.
 * The domain only changes when no other company already uses it.
 */
export function mergeCompany(id: string, v: Partial<CompanyValues>): void {
  const cur = getCompany(id);
  if (!cur) return;
  const pick = (next: string | undefined, old: string) => (next ? next : old);
  let domain = pick(v.domain, cur.domain);
  if (domain !== cur.domain && companyIdByDomain(domain)) domain = cur.domain;
  replaceCompany(id, {
    name: pick(v.name, cur.name),
    domain,
    website: pick(v.website, cur.website),
    linkedinUrl: pick(v.linkedinUrl, cur.linkedinUrl),
    industry: pick(v.industry, cur.industry),
    employees: pick(v.employees, cur.employees),
    location: pick(v.location, cur.location),
    description: pick(v.description, cur.description),
    extra: { ...cur.extra, ...cleanExtra(v.extra ?? {}) },
  });
}

/**
 * Find the company these values describe (by domain, then by name) and merge into it,
 * or create it. Returns undefined when there is neither a name nor a domain.
 */
export function upsertCompany(v: Partial<CompanyValues>): { id: string; created: boolean } | undefined {
  const domain = v.domain ?? "";
  const name = v.name || domain;
  if (!name) return undefined;
  return tx(() => {
    const existing = domain
      ? (companyIdByDomain(domain) ?? companyIdByName(name, true))
      : companyIdByName(name);
    if (existing) {
      mergeCompany(existing, { ...v, name: v.name || undefined });
      return { id: existing, created: false };
    }
    return { id: insertCompany({ ...EMPTY_COMPANY, ...v, name, domain, extra: v.extra ?? {} }), created: true };
  });
}

export function deleteCompanies(ids: string[]): number {
  if (!ids.length) return 0;
  const marks = ids.map(() => "?").join(", ");
  return Number(run(`DELETE FROM companies WHERE id IN (${marks})`, ...(ids as Param[])).changes);
}
