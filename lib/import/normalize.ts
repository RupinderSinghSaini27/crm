// Pure helpers for cleaning imported values. No database access, safe on client and server.
import type { CustomField, Entity } from "../types";

/** Trim a cell and tidy spaces (line breaks are kept). Returns "" for empty or placeholder values. */
export function clean(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return /^(null|undefined|n\/a|none|-)$/i.test(s) ? "" : s;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lowercased email, or "" when the value is not a usable email. */
export function normEmail(value: unknown): string {
  const s = clean(value).toLowerCase().replace(/^mailto:/, "");
  return EMAIL_RE.test(s) ? s : "";
}

/**
 * Canonical LinkedIn URL so the same profile always matches:
 * "http://in.linkedin.com/in/Priya-S/?trk=x" -> "https://www.linkedin.com/in/priya-s".
 * Returns "" when the value is not a LinkedIn URL.
 */
export function normLinkedin(value: unknown): string {
  let s = clean(value).toLowerCase();
  if (!s) return "";
  s = s.replace(/^https?:\/\//, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  s = s.replace(/^([a-z]{2,3}\.|www\.|m\.)?linkedin\.com/, "linkedin.com");
  if (!/^linkedin\.com\/(in|company|pub|school|showcase)\/[^/\s]+/.test(s)) return "";
  // Keep only the profile part ("/in/slug"), dropping sub-pages like "/details/experience".
  const [, kind, slug] = s.split("/");
  return `https://www.linkedin.com/${kind}/${slug}`;
}

const DOMAIN_RE = /^([a-z0-9-]+\.)+[a-z]{2,}$/;

export const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "yahoo.co.uk", "hotmail.com",
  "outlook.com", "live.com", "msn.com", "icloud.com", "me.com", "aol.com", "proton.me",
  "protonmail.com", "gmx.com", "zoho.com", "yandex.com", "mail.com", "rediffmail.com",
]);

/** Bare domain from a domain, website URL or email address. "" when none can be found. */
export function domainFrom(value: unknown): string {
  let s = clean(value).toLowerCase();
  if (!s) return "";
  if (s.includes("@") && !s.includes("/")) s = s.split("@").pop() ?? "";
  s = s.replace(/^[a-z]+:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "").replace(/^www\./, "");
  return DOMAIN_RE.test(s) ? s : "";
}

/** Company domain from a work email; "" for free mail providers like gmail.com. */
export function companyDomainFromEmail(email: string): string {
  const d = domainFrom(email);
  return d && !FREE_EMAIL_DOMAINS.has(d) ? d : "";
}

/** Fill in whichever of full / first / last name is missing. */
export function completeName(full: string, first: string, last: string) {
  let fullName = clean(full);
  let firstName = clean(first);
  let lastName = clean(last);
  if (!fullName) fullName = [firstName, lastName].filter(Boolean).join(" ");
  if (fullName && !firstName && !lastName) {
    const [head, ...rest] = fullName.split(" ");
    firstName = head;
    lastName = rest.join(" ");
  }
  return { fullName, firstName, lastName };
}

/** A safe custom field key from a column label: "Funding Stage (USD)" -> "funding_stage_usd". */
export function fieldKeyFrom(label: string): string {
  let key = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  if (!key) key = "field";
  if (!/^[a-z]/.test(key)) key = `f_${key}`;
  return key;
}

export const normHeader = (h: string) =>
  h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Common Clay / Apollo / LinkedIn export headers for each import target.
const SYNONYMS: Record<Entity, Record<string, string[]>> = {
  contact: {
    fullName: ["full name", "name", "fullname", "person name", "contact name", "person full name"],
    firstName: ["first name", "firstname", "first", "given name"],
    lastName: ["last name", "lastname", "last", "surname", "family name"],
    email: [
      "email", "work email", "email address", "business email", "work email address",
      "final email", "validated email", "verified email", "person email",
    ],
    phone: ["phone", "phone number", "mobile", "mobile phone", "mobile number", "direct phone", "work phone"],
    linkedinUrl: [
      "linkedin", "linkedin url", "linkedin profile", "linkedin profile url", "person linkedin url",
      "person linkedin", "profile url", "linkedin link",
    ],
    title: ["title", "job title", "position", "role", "current title", "job"],
    location: ["location", "person location", "city", "contact location"],
    tags: ["tags", "tag"],
    companyName: [
      "company", "company name", "organization", "organization name", "employer", "current company",
      "account name",
    ],
    companyDomain: ["company domain", "domain", "website domain", "organization domain"],
    companyWebsite: ["company website", "website", "company url", "organization website", "website url"],
    companyLinkedinUrl: ["company linkedin", "company linkedin url", "organization linkedin url"],
    companyIndustry: ["industry", "company industry"],
    companyEmployees: [
      "employees", "employee count", "company size", "size", "headcount", "number of employees",
      "company employee count",
    ],
    companyLocation: ["company location", "hq", "headquarters", "company hq", "hq location"],
  },
  company: {
    name: ["company", "company name", "name", "organization", "organization name", "account name"],
    domain: ["domain", "company domain", "website domain"],
    website: ["website", "company website", "url", "website url", "company url"],
    linkedinUrl: ["linkedin", "linkedin url", "company linkedin", "company linkedin url"],
    industry: ["industry", "company industry"],
    employees: ["employees", "employee count", "company size", "size", "headcount", "number of employees"],
    location: ["location", "hq", "headquarters", "hq location", "company location"],
    description: ["description", "about", "company description", "summary", "overview"],
  },
};

const LOOKUP: Record<Entity, Map<string, string>> = {
  contact: new Map(),
  company: new Map(),
};
for (const entity of ["contact", "company"] as const) {
  for (const [target, names] of Object.entries(SYNONYMS[entity])) {
    for (const n of names) LOOKUP[entity].set(normHeader(n), target);
  }
}

/**
 * Suggested mapping for a CSV header:
 * "core:<target>", "custom:<existing field key>" or "new:<header>".
 * Each core target is used once; later duplicates become new custom fields.
 */
export function autoMap(headers: string[], entity: Entity, fields: CustomField[]): string[] {
  const used = new Set<string>();
  const byLabel = new Map(
    fields.filter((f) => f.entity === entity).map((f) => [normHeader(f.label), f.key]),
  );
  return headers.map((header) => {
    const h = normHeader(header);
    const target = LOOKUP[entity].get(h);
    if (target && !used.has(target)) {
      used.add(target);
      return `core:${target}`;
    }
    const existing = byLabel.get(h);
    if (existing) return `custom:${existing}`;
    return h ? `new:${header.trim()}` : "skip";
  });
}
