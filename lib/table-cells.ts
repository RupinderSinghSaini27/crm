import type { ColumnDef } from "./fields";
import { formatDate } from "./format";
import type { Company, Contact, CustomField } from "./types";

// Turns records into plain table cells on the server, so the client table stays generic.

export interface Cell {
  text: string;
  href?: string;
  external?: boolean;
  list?: string[];
  strong?: boolean;
}

export interface TableRow {
  id: string;
  cells: Record<string, Cell>;
}

const prettyUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

function typedCell(value: string, type: ColumnDef["type"]): Cell {
  if (!value) return { text: "" };
  if (type === "url") return { text: prettyUrl(value), href: safeUrl(value), external: true };
  if (type === "email") return { text: value, href: `mailto:${value}`, external: true };
  if (type === "date" && /^\d{4}-\d{2}-\d{2}/.test(value)) return { text: formatDate(value) };
  return { text: value };
}

export function contactRow(c: Contact, fields: CustomField[]): TableRow {
  const cells: Record<string, Cell> = {
    fullName: { text: c.fullName, href: `/contacts/${c.id}`, strong: true },
    title: { text: c.title },
    company: c.companyId ? { text: c.companyName, href: `/companies/${c.companyId}` } : { text: "" },
    email: typedCell(c.email, "email"),
    phone: { text: c.phone },
    linkedinUrl: typedCell(c.linkedinUrl, "url"),
    location: { text: c.location },
    firstName: { text: c.firstName },
    lastName: { text: c.lastName },
    lists: { text: c.lists.join(", "), list: c.lists },
    tags: { text: c.tags.join(", "), list: c.tags },
    createdAt: { text: formatDate(c.createdAt) },
    updatedAt: { text: formatDate(c.updatedAt) },
  };
  for (const f of fields) cells[`x:${f.key}`] = typedCell(c.extra[f.key] ?? "", f.type);
  return { id: c.id, cells };
}

export function companyRow(k: Company, fields: CustomField[]): TableRow {
  const cells: Record<string, Cell> = {
    name: { text: k.name, href: `/companies/${k.id}`, strong: true },
    domain: k.domain ? { text: k.domain, href: `https://${k.domain}`, external: true } : { text: "" },
    industry: { text: k.industry },
    employees: { text: k.employees },
    location: { text: k.location },
    website: typedCell(k.website, "url"),
    linkedinUrl: typedCell(k.linkedinUrl, "url"),
    description: { text: k.description },
    contactCount: {
      text: k.contactCount.toLocaleString("en-US"),
      href: k.contactCount ? `/contacts?company=${k.id}` : undefined,
    },
    createdAt: { text: formatDate(k.createdAt) },
    updatedAt: { text: formatDate(k.updatedAt) },
  };
  for (const f of fields) cells[`x:${f.key}`] = typedCell(k.extra[f.key] ?? "", f.type);
  return { id: k.id, cells };
}
