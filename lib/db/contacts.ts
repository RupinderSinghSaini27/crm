import "server-only";
import type { Filters } from "../filters";
import type { Contact, Extra } from "../types";
import { all, get, newId, nowIso, orNull, parseExtra, run, str, type Param } from "./client";
import { listFields } from "./custom-fields";
import { contactWhere } from "./filters";
import { orderBy } from "./sort";

export interface ContactValues {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  title: string;
  location: string;
  companyId: string;
  extra: Extra;
}

const SEP = String.fromCharCode(31);

const SELECT = `
  SELECT c.*, co.name AS company_name, co.domain AS company_domain,
    (SELECT group_concat(l.name, char(31)) FROM contact_lists cl JOIN lists l ON l.id = cl.list_id
       WHERE cl.contact_id = c.id) AS list_names,
    (SELECT group_concat(ct.tag, char(31)) FROM contact_tags ct WHERE ct.contact_id = c.id) AS tag_names
  FROM contacts c LEFT JOIN companies co ON co.id = c.company_id`;

const split = (v: unknown) => (v ? str(v).split(SEP).sort((a, b) => a.localeCompare(b)) : []);

function toContact(r: Record<string, unknown>): Contact {
  return {
    id: str(r.id),
    firstName: str(r.first_name),
    lastName: str(r.last_name),
    fullName: str(r.full_name),
    email: str(r.email),
    phone: str(r.phone),
    linkedinUrl: str(r.linkedin_url),
    title: str(r.title),
    location: str(r.location),
    companyId: str(r.company_id),
    companyName: str(r.company_name),
    companyDomain: str(r.company_domain),
    extra: parseExtra(r.extra),
    lists: split(r.list_names),
    tags: split(r.tag_names),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  };
}

const SORTS: Record<string, string> = {
  fullName: "c.full_name COLLATE NOCASE",
  firstName: "c.first_name COLLATE NOCASE",
  lastName: "c.last_name COLLATE NOCASE",
  title: "c.title COLLATE NOCASE",
  company: "co.name COLLATE NOCASE",
  email: "c.email",
  phone: "c.phone",
  linkedinUrl: "c.linkedin_url",
  location: "c.location COLLATE NOCASE",
  createdAt: "c.created_at",
  updatedAt: "c.updated_at",
};

export function listContacts(opts: {
  filters: Filters;
  sort?: string;
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}) {
  const w = contactWhere(opts.filters);
  const fields = listFields("contact");
  const order = orderBy(
    opts.sort ?? "", opts.dir ?? "desc", SORTS, fields, "c.extra",
    { key: "createdAt", dir: "desc" }, "c.id",
  );
  const total = Number(
    get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM contacts c LEFT JOIN companies co ON co.id = c.company_id WHERE ${w.sql}`,
      ...w.params,
    )?.n ?? 0,
  );
  const size = opts.pageSize ?? 50;
  const page = opts.page ?? 1;
  const rows = all(
    `${SELECT} WHERE ${w.sql} ${order.sql} LIMIT ? OFFSET ?`,
    ...w.params, ...order.params, size, (page - 1) * size,
  ).map(toContact);
  return { rows, total, order };
}

/** Matching contacts without paging (for export), or exactly the given ids. */
export function exportContacts(sel: { filters: Filters } | { ids: string[] }): Contact[] {
  if ("ids" in sel) {
    if (!sel.ids.length) return [];
    const marks = sel.ids.map(() => "?").join(", ");
    return all(`${SELECT} WHERE c.id IN (${marks}) ORDER BY c.full_name COLLATE NOCASE`, ...(sel.ids as Param[]))
      .map(toContact);
  }
  const w = contactWhere(sel.filters);
  return all(`${SELECT} WHERE ${w.sql} ORDER BY c.full_name COLLATE NOCASE`, ...w.params).map(toContact);
}

export function getContact(id: string): Contact | undefined {
  const r = get(`${SELECT} WHERE c.id = ?`, id);
  return r ? toContact(r) : undefined;
}

export function contactsOfCompany(companyId: string): Contact[] {
  return all(`${SELECT} WHERE c.company_id = ? ORDER BY c.full_name COLLATE NOCASE`, companyId).map(toContact);
}

/** Name search for pickers. */
export function findContacts(q: string, limit = 10) {
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  return all<{ id: string; full_name: string; company_name: string | null }>(
    `SELECT c.id, c.full_name, co.name AS company_name
     FROM contacts c LEFT JOIN companies co ON co.id = c.company_id
     WHERE c.full_name LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\'
     ORDER BY c.full_name COLLATE NOCASE LIMIT ?`,
    like, like, limit,
  ).map((r) => ({ id: r.id, name: r.full_name, companyName: str(r.company_name) }));
}

export const contactIdByEmail = (email: string) =>
  email ? get<{ id: string }>("SELECT id FROM contacts WHERE email = ?", email)?.id : undefined;

export const contactIdByLinkedin = (url: string) =>
  url ? get<{ id: string }>("SELECT id FROM contacts WHERE linkedin_url = ?", url)?.id : undefined;

export function contactIdByNameAndCompany(fullName: string, companyId: string): string | undefined {
  if (!fullName || !companyId) return undefined;
  return get<{ id: string }>(
    "SELECT id FROM contacts WHERE full_name = ? COLLATE NOCASE AND company_id = ? ORDER BY created_at LIMIT 1",
    fullName, companyId,
  )?.id;
}

const cleanExtra = (extra: Extra): Extra =>
  Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== ""));

export function insertContact(v: ContactValues): string {
  const id = newId();
  const now = nowIso();
  run(
    `INSERT INTO contacts (id, first_name, last_name, full_name, email, phone, linkedin_url, title,
       location, company_id, extra, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, orNull(v.firstName), orNull(v.lastName), v.fullName, orNull(v.email), orNull(v.phone),
    orNull(v.linkedinUrl), orNull(v.title), orNull(v.location), orNull(v.companyId),
    JSON.stringify(cleanExtra(v.extra)), now, now,
  );
  return id;
}

/** Overwrite every core field and replace custom values (used by the edit form). */
export function replaceContact(id: string, v: ContactValues): void {
  run(
    `UPDATE contacts SET first_name = ?, last_name = ?, full_name = ?, email = ?, phone = ?,
       linkedin_url = ?, title = ?, location = ?, company_id = ?, extra = ?, updated_at = ?
     WHERE id = ?`,
    orNull(v.firstName), orNull(v.lastName), v.fullName, orNull(v.email), orNull(v.phone),
    orNull(v.linkedinUrl), orNull(v.title), orNull(v.location), orNull(v.companyId),
    JSON.stringify(cleanExtra(v.extra)), nowIso(), id,
  );
}

/**
 * Merge new values into a contact: non-empty values overwrite, empty values never erase.
 * Email and LinkedIn URL only change when no other contact already uses them.
 */
export function mergeContact(id: string, v: Partial<ContactValues>): void {
  const cur = getContact(id);
  if (!cur) return;
  const pick = (next: string | undefined, old: string) => (next ? next : old);
  let email = pick(v.email, cur.email);
  if (email !== cur.email && contactIdByEmail(email)) email = cur.email;
  let linkedinUrl = pick(v.linkedinUrl, cur.linkedinUrl);
  if (linkedinUrl !== cur.linkedinUrl && contactIdByLinkedin(linkedinUrl)) linkedinUrl = cur.linkedinUrl;
  replaceContact(id, {
    firstName: pick(v.firstName, cur.firstName),
    lastName: pick(v.lastName, cur.lastName),
    fullName: pick(v.fullName, cur.fullName),
    email,
    phone: pick(v.phone, cur.phone),
    linkedinUrl,
    title: pick(v.title, cur.title),
    location: pick(v.location, cur.location),
    companyId: pick(v.companyId, cur.companyId),
    extra: { ...cur.extra, ...cleanExtra(v.extra ?? {}) },
  });
}

export function deleteContacts(ids: string[]): number {
  if (!ids.length) return 0;
  const marks = ids.map(() => "?").join(", ");
  return Number(run(`DELETE FROM contacts WHERE id IN (${marks})`, ...(ids as Param[])).changes);
}

export function countContacts(): number {
  return Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM contacts")?.n ?? 0);
}
