// End-to-end import of a realistic Clay export: 300 rows x 45 columns, parsed with the same
// CSV parser and auto-mapping the import wizard uses, imported in wizard-sized batches.
// Set E2E_DB_PATH to also leave the result in a database file (used for manual checks).
import Papa from "papaparse";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contactsCsv } from "../csv";
import { EMPTY_FILTERS } from "../filters";
import { autoMap } from "../import/normalize";
import { get, resetDb } from "./client";
import { listCompanies } from "./companies";
import { exportContacts, listContacts } from "./contacts";
import { listFields } from "./custom-fields";
import { importBatch, startImport } from "./import";
import { listLists } from "./lists";

const CORE_HEADERS = [
  "First Name", "Last Name", "Full Name", "Work Email", "LinkedIn Profile", "Job Title",
  "Company Name", "Company Domain", "Company Website", "Industry", "Employee Count", "Location", "Phone",
];
const CUSTOM_HEADERS = Array.from({ length: 32 }, (_, i) =>
  [
    "Funding Stage", "Tech Stack", "Claygent Summary", "Last Funding Amount", "Seniority", "Department",
    "Twitter", "Personal Email", "Company Founded", "Revenue Range", "HQ Country", "Hiring Signal",
  ][i] ?? `Enrichment ${i + 1}`,
);
const HEADERS = [...CORE_HEADERS, ...CUSTOM_HEADERS];

const COMPANIES = Array.from({ length: 60 }, (_, i) => ({ name: `Company ${i}`, domain: `company${i}.com` }));

function person(i: number): string[] {
  const co = COMPANIES[i % COMPANIES.length];
  const first = `First${i}`;
  const last = `Last${i}`;
  const core = [
    first, last, `${first} ${last}`, `${first}.${last}@${co.domain}`.toLowerCase(),
    `https://www.linkedin.com/in/person-${i}/`, i % 3 ? "Head of Sales" : "Founder & CEO",
    co.name, co.domain, `https://www.${co.domain}`, "B2B SaaS", "51-200", "London, UK", `+44 20 7946 ${1000 + i}`,
  ];
  const custom = CUSTOM_HEADERS.map((h, j) => {
    if (h === "Funding Stage") return i % 4 === 0 ? "" : ["Seed", "Series A", "Series B"][i % 3];
    if (h === "Claygent Summary") return `Sells to "mid-market", based in London, UK.\nUses HubSpot, Clay`;
    if (h === "Last Funding Amount") return String(1_000_000 * (i % 7));
    return j % 5 === 0 ? "" : `${h} value ${i}`;
  });
  return [...core, ...custom];
}

const blank = () => HEADERS.map(() => "");

function buildRows(): string[][] {
  const rows: string[][] = [];
  for (let i = 0; i < 250; i++) rows.push(person(i)); // 250 new people
  for (let i = 0; i < 20; i++) {
    const r = person(i); // 20 duplicates: same email (different case), new title
    r[3] = r[3].toUpperCase();
    r[5] = "Chief Revenue Officer";
    rows.push(r);
  }
  for (let i = 0; i < 15; i++) {
    const r = blank(); // 15 LinkedIn-only people
    r[2] = `Linked Only ${i}`;
    r[4] = `linkedin.com/in/linked-only-${i}`;
    rows.push(r);
  }
  for (let i = 0; i < 5; i++) {
    const r = blank(); // 5 duplicates of those, matched by a differently written URL
    r[4] = `http://uk.linkedin.com/in/LINKED-ONLY-${i}/?trk=clay`;
    r[5] = "Advisor";
    rows.push(r);
  }
  for (let i = 0; i < 5; i++) {
    const r = blank(); // 5 rows with no name, email or LinkedIn
    r[5] = "CEO";
    r[6] = "Ghost Co";
    rows.push(r);
  }
  for (let i = 0; i < 5; i++) {
    const r = blank(); // 5 people with personal email only
    r[2] = `Gmail Person ${i}`;
    r[3] = `gmail.person.${i}@gmail.com`;
    rows.push(r);
  }
  return rows;
}

function runImport(csvText: string, fileName: string, listName: string) {
  const parsed = Papa.parse<string[]>(csvText, { skipEmptyLines: "greedy" });
  const [headers, ...rows] = parsed.data;
  const mapping = autoMap(headers, "contact", listFields());
  const started = startImport({ fileName, entity: "contact", listName, mapping });
  const total = { created: 0, updated: 0, skipped: 0 };
  for (let i = 0; i < rows.length; i += 250) {
    const r = importBatch({
      importId: started.importId,
      entity: "contact",
      mapping: started.mapping,
      rows: rows.slice(i, i + 250),
      firstRow: i + 2,
    });
    total.created += r.created;
    total.updated += r.updated;
    total.skipped += r.skipped.length;
  }
  return { total, headers, mapping };
}

const contactCount = () => Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM contacts")!.n);

describe("realistic Clay import (300 rows x 45 columns)", () => {
  const csv = Papa.unparse({ fields: HEADERS, data: buildRows() });

  beforeAll(() => {
    if (process.env.E2E_DB_PATH) process.env.CRM_DB_PATH = process.env.E2E_DB_PATH;
    resetDb();
  });
  afterAll(() => resetDb());

  it("maps core headers automatically and keeps every other column as a custom field", () => {
    const mapping = autoMap(HEADERS, "contact", []);
    expect(HEADERS).toHaveLength(45);
    expect(mapping.slice(0, 13)).toEqual([
      "core:firstName", "core:lastName", "core:fullName", "core:email", "core:linkedinUrl", "core:title",
      "core:companyName", "core:companyDomain", "core:companyWebsite", "core:companyIndustry",
      "core:companyEmployees", "core:location", "core:phone",
    ]);
    expect(mapping.slice(13).every((m) => m.startsWith("new:"))).toBe(true);
  });

  it("imports with the expected created / updated / skipped counts", () => {
    const { total } = runImport(csv, "clay-saas-founders.csv", "SaaS founders");
    expect(total).toEqual({ created: 270, updated: 25, skipped: 5 });
    expect(contactCount()).toBe(270);
    expect(listFields("contact")).toHaveLength(32);
    expect(listCompanies({ filters: EMPTY_FILTERS }).total).toBe(60);
    expect(listLists()).toEqual([expect.objectContaining({ name: "SaaS founders", contactCount: 270 })]);
  });

  it("applied the duplicate rows as updates", () => {
    const p0 = listContacts({ filters: { ...EMPTY_FILTERS, q: "first0.last0@company0.com" } }).rows[0];
    expect(p0.title).toBe("Chief Revenue Officer");
    expect(p0.companyName).toBe("Company 0");
    const linked = listContacts({ filters: { ...EMPTY_FILTERS, q: "linked-only-3" } }).rows.find((c) => c.fullName === "Linked Only 3")!;
    expect(linked.title).toBe("Advisor");
    expect(linked.linkedinUrl).toBe("https://www.linkedin.com/in/linked-only-3");
  });

  it("keeps commas, quotes and line breaks inside cells through import and export", () => {
    const [p] = listContacts({ filters: { ...EMPTY_FILTERS, q: "first1.last1@company1.com" } }).rows;
    const summaryKey = listFields("contact").find((f) => f.label === "Claygent Summary")!.key;
    expect(p.extra[summaryKey]).toBe(`Sells to "mid-market", based in London, UK.\nUses HubSpot, Clay`);

    const exported = Papa.parse<Record<string, string>>(
      contactsCsv(exportContacts({ filters: { ...EMPTY_FILTERS, q: "first1.last1@company1.com" } }), listFields("contact")).replace(/^﻿/, ""),
      { header: true, skipEmptyLines: true },
    ).data;
    expect(exported).toHaveLength(1);
    expect(exported[0]["Claygent Summary"]).toBe(p.extra[summaryKey]);
    expect(exported[0]["Phone"]).toBe("+44 20 7946 1001");
    expect(Object.keys(exported[0])).toHaveLength(14 + 32);
  });

  it("re-importing an edited copy updates people and never erases with empty cells", () => {
    const edited = buildRows()
      .slice(0, 250)
      .map((r, i) => {
        const copy = [...r];
        if (i < 10) copy[5] = "VP Sales"; // changed title
        copy[13] = ""; // Funding Stage emptied in the new file
        return copy;
      });
    const { total } = runImport(Papa.unparse({ fields: HEADERS, data: edited }), "clay-refresh.csv", "Refresh");
    expect(total).toEqual({ created: 0, updated: 250, skipped: 0 });
    expect(contactCount()).toBe(270);

    const fundingKey = listFields("contact").find((f) => f.label === "Funding Stage")!.key;
    const [p1] = listContacts({ filters: { ...EMPTY_FILTERS, q: "first1.last1@company1.com" } }).rows;
    expect(p1.title).toBe("VP Sales");
    expect(p1.extra[fundingKey]).toBe("Series A"); // the empty cell did not erase it
    expect(p1.lists).toEqual(["Refresh", "SaaS founders"]);
    expect(listFields("contact")).toHaveLength(32); // existing fields reused
  });
});
