import Papa from "papaparse";
import type { Company, Contact, CustomField } from "./types";

/**
 * Stop spreadsheet apps from running a cell as a formula (CSV injection), while leaving
 * normal values like "+44 20 7946 0958" or "-5" untouched.
 */
export function safeCell(v: string): string {
  return /^(=|@|[+-][^\d\s(.]|[\t\r])/.test(v) ? `'${v}` : v;
}

function toCsv(header: string[], rows: string[][]): string {
  // A BOM so Excel opens UTF-8 names (accents, emoji) correctly.
  return `﻿${Papa.unparse({ fields: header, data: rows.map((r) => r.map(safeCell)) }, { newline: "\r\n" })}`;
}

export function contactsCsv(contacts: Contact[], fields: CustomField[]): string {
  const header = [
    "Full name", "First name", "Last name", "Email", "Phone", "LinkedIn URL", "Job title",
    "Location", "Company", "Company domain", "Lists", "Tags", "Added", "Updated",
    ...fields.map((f) => f.label),
  ];
  const rows = contacts.map((c) => [
    c.fullName, c.firstName, c.lastName, c.email, c.phone, c.linkedinUrl, c.title, c.location,
    c.companyName, c.companyDomain, c.lists.join(", "), c.tags.join(", "),
    c.createdAt.slice(0, 10), c.updatedAt.slice(0, 10),
    ...fields.map((f) => c.extra[f.key] ?? ""),
  ]);
  return toCsv(header, rows);
}

export function companiesCsv(companies: Company[], fields: CustomField[]): string {
  const header = [
    "Company", "Domain", "Website", "LinkedIn URL", "Industry", "Employees", "Location",
    "Description", "Contacts", "Added", "Updated", ...fields.map((f) => f.label),
  ];
  const rows = companies.map((k) => [
    k.name, k.domain, k.website, k.linkedinUrl, k.industry, k.employees, k.location, k.description,
    String(k.contactCount), k.createdAt.slice(0, 10), k.updatedAt.slice(0, 10),
    ...fields.map((f) => k.extra[f.key] ?? ""),
  ]);
  return toCsv(header, rows);
}
