import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_FILTERS, periodStart, type Filters } from "../filters";
import { all, get, resetDb, run } from "./client";
import { listCompanies } from "./companies";
import { exportContacts, getContact, listContacts } from "./contacts";
import { deleteField, listFields } from "./custom-fields";
import { dashboardStats } from "./dashboard";
import { importBatch, startImport } from "./import";
import { listLists } from "./lists";
import { saveTask } from "./records";

beforeEach(() => resetDb());

const f = (over: Partial<Filters> = {}): Filters => ({ ...EMPTY_FILTERS, ...over });

function importContacts(rows: string[][], listName = "Clay test", fileName = "clay.csv") {
  const mapping = [
    "core:fullName", "core:email", "core:linkedinUrl", "core:title", "core:companyName",
    "core:companyDomain", "new:Funding Stage", "core:tags",
  ];
  const started = startImport({ fileName, entity: "contact", listName, mapping });
  return {
    ...started,
    result: importBatch({ importId: started.importId, entity: "contact", mapping: started.mapping, rows, firstRow: 2 }),
  };
}

describe("contact import", () => {
  it("creates contacts, companies, a list and custom fields", () => {
    const { result } = importContacts([
      ["Priya Sharma", "priya@acme.com", "linkedin.com/in/priya", "Head of Sales", "Acme", "acme.com", "Series A", "vip, saas"],
      ["Sam Lee", "sam@acme.com", "", "CTO", "Acme Inc", "https://www.acme.com", "", ""],
    ]);
    expect(result).toEqual({ created: 2, updated: 0, skipped: [] });

    const contacts = listContacts({ filters: f() }).rows;
    expect(contacts).toHaveLength(2);
    expect(new Set(contacts.map((c) => c.companyId)).size).toBe(1); // both linked to one Acme
    const priya = contacts.find((c) => c.fullName === "Priya Sharma")!;
    expect(priya.linkedinUrl).toBe("https://www.linkedin.com/in/priya");
    expect(priya.extra).toEqual({ funding_stage: "Series A" });
    expect(priya.tags).toEqual(["saas", "vip"]);
    expect(priya.lists).toEqual(["Clay test"]);
    expect(listFields("contact").map((x) => x.label)).toEqual(["Funding Stage"]);
    expect(listLists()[0]).toMatchObject({ name: "Clay test", contactCount: 2 });
  });

  it("updates instead of duplicating, and empty cells never erase data", () => {
    importContacts([["Priya Sharma", "priya@acme.com", "", "Head of Sales", "Acme", "acme.com", "Series A", ""]]);
    const second = importContacts(
      [["Priya S.", "PRIYA@acme.com", "linkedin.com/in/priya", "", "", "", "Series B", ""]],
      "Second list",
      "second.csv",
    ).result;
    expect(second).toEqual({ created: 0, updated: 1, skipped: [] });

    const [priya] = listContacts({ filters: f() }).rows;
    expect(priya.fullName).toBe("Priya S."); // newer non-empty value wins
    expect(priya.title).toBe("Head of Sales"); // empty cell kept the old value
    expect(priya.companyName).toBe("Acme");
    expect(priya.linkedinUrl).toBe("https://www.linkedin.com/in/priya");
    expect(priya.extra.funding_stage).toBe("Series B");
    expect(priya.lists).toEqual(["Clay test", "Second list"]);
    // The second import reused the existing "Funding Stage" field instead of making another.
    expect(listFields("contact")).toHaveLength(1);
  });

  it("matches by LinkedIn URL when there is no email, then by name and company", () => {
    importContacts([
      ["Ana Ruiz", "", "https://www.linkedin.com/in/ana-ruiz/", "", "Beta", "beta.io", "", ""],
      ["Tom Hill", "", "", "PM", "Beta", "beta.io", "", ""],
    ]);
    const { result } = importContacts([
      ["Ana Ruiz", "ana@beta.io", "http://linkedin.com/in/ANA-RUIZ?trk=1", "VP", "", "", "", ""],
      ["tom hill", "", "", "Senior PM", "Beta", "beta.io", "", ""],
    ]);
    expect(result).toEqual({ created: 0, updated: 2, skipped: [] });
    const ana = listContacts({ filters: f({ q: "ana" }) }).rows[0];
    expect(ana.email).toBe("ana@beta.io");
  });

  it("skips rows with no name, email or LinkedIn URL and reports the row", () => {
    const { result } = importContacts([
      ["", "", "", "CEO", "Acme", "acme.com", "", ""],
      ["Real Person", "", "", "", "", "", "", ""],
    ]);
    expect(result.created).toBe(1);
    expect(result.skipped).toEqual([{ row: 2, reason: "No name, email or LinkedIn URL" }]);
  });

  it("creates a company from a work email but not from gmail", () => {
    importContacts([
      ["A Person", "a@zeta.dev", "", "", "", "", "", ""],
      ["B Person", "b@gmail.com", "", "", "", "", "", ""],
    ]);
    const companies = listCompanies({ filters: f() }).rows;
    expect(companies.map((c) => c.domain)).toEqual(["zeta.dev"]);
    expect(companies[0].contactCount).toBe(1);
  });

  it("deleting a custom field removes its values", () => {
    importContacts([["Priya", "priya@acme.com", "", "", "", "", "Series A", ""]]);
    deleteField(listFields("contact")[0].id);
    expect(getContact(listContacts({ filters: f() }).rows[0].id)!.extra).toEqual({});
  });
});

describe("filters", () => {
  beforeEach(() => {
    importContacts(
      [
        ["Priya Sharma", "priya@acme.com", "", "Head of Sales", "Acme", "acme.com", "Series A", "vip"],
        ["Sam Lee", "sam@beta.io", "", "CTO", "Beta", "beta.io", "Seed", ""],
      ],
      "Founders",
    );
    importContacts([["Zed Zero", "zed@gamma.ai", "", "Engineer", "Gamma", "gamma.ai", "", ""]], "Engineers");
  });

  const names = (filters: Filters) => listContacts({ filters }).rows.map((c) => c.fullName).sort();

  it("searches names, companies and custom field values", () => {
    expect(names(f({ q: "priya" }))).toEqual(["Priya Sharma"]);
    expect(names(f({ q: "beta" }))).toEqual(["Sam Lee"]);
    expect(names(f({ q: "seed" }))).toEqual(["Sam Lee"]);
    expect(names(f({ q: "sam beta" }))).toEqual(["Sam Lee"]);
    // A custom field key is not a value, so it must not match every row.
    expect(names(f({ q: "funding_stage" }))).toEqual([]);
  });

  it("filters by list, tag, title and combinations", () => {
    const founders = listLists().find((l) => l.name === "Founders")!.id;
    expect(names(f({ list: founders }))).toEqual(["Priya Sharma", "Sam Lee"]);
    expect(names(f({ tag: "VIP" }))).toEqual(["Priya Sharma"]);
    expect(names(f({ title: "cto" }))).toEqual(["Sam Lee"]);
    expect(names(f({ list: founders, title: "head" }))).toEqual(["Priya Sharma"]);
  });

  it("treats SQL and wildcard characters as plain text", () => {
    expect(names(f({ q: "' OR 1=1 --" }))).toEqual([]);
    expect(names(f({ q: "%" }))).toEqual([]);
    expect(names(f({ q: "_" }))).toEqual([]);
    expect(get<{ n: number }>("SELECT COUNT(*) AS n FROM contacts")!.n).toBe(3);
  });

  it("filters companies through their contacts", () => {
    const founders = listLists().find((l) => l.name === "Founders")!.id;
    const companies = listCompanies({ filters: f({ list: founders }) }).rows.map((c) => c.name).sort();
    expect(companies).toEqual(["Acme", "Beta"]);
    expect(listCompanies({ filters: f({ q: "gamma" }) }).rows.map((c) => c.name)).toEqual(["Gamma"]);
  });

  it("sorts by custom fields with empty values last", () => {
    const rows = listContacts({ filters: f(), sort: "x:funding_stage", dir: "asc" }).rows;
    expect(rows.map((c) => c.extra.funding_stage ?? "")).toEqual(["Seed", "Series A", ""]);
  });

  it("falls back to the default sort for unknown sort keys", () => {
    const rows = listContacts({ filters: f(), sort: "full_name; DROP TABLE contacts", dir: "asc" }).rows;
    expect(rows).toHaveLength(3);
  });

  it("exports exactly the filtered set", () => {
    expect(exportContacts({ filters: f({ q: "acme" }) }).map((c) => c.fullName)).toEqual(["Priya Sharma"]);
  });

  it("'added this week' starts on Monday", () => {
    const monday = new Date(periodStart("week", new Date(2026, 11, 3, 15))); // Thu 3 Dec 2026
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(30); // Mon 30 Nov
    const id = all<{ id: string }>("SELECT id FROM contacts WHERE full_name = 'Zed Zero'")[0].id;
    run("UPDATE contacts SET created_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", id);
    expect(names(f({ added: "week" }))).toEqual(["Priya Sharma", "Sam Lee"]);
  });
});

describe("dashboard", () => {
  it("counts totals, lists and due follow-ups", () => {
    importContacts([
      ["Priya Sharma", "priya@acme.com", "", "", "Acme", "acme.com", "", ""],
      ["Sam Lee", "sam@beta.io", "", "", "Beta", "beta.io", "", ""],
    ]);
    const priya = listContacts({ filters: f({ q: "priya" }) }).rows[0];
    saveTask(null, { title: "Follow up", dueDate: "2000-01-01", priority: "High", contactId: priya.id, dealId: "" });
    saveTask(null, { title: "Later", dueDate: "2999-01-01", priority: "Low", contactId: priya.id, dealId: "" });

    const s = dashboardStats(f());
    expect(s.totalContacts).toBe(2);
    expect(s.totalCompanies).toBe(2);
    expect(s.contactsThisWeek).toBe(2);
    expect(s.followUpsDue).toBe(1);
    expect(s.biggestLists).toEqual([{ id: expect.any(String), name: "Clay test", count: 2 }]);
    expect(s.upcoming.map((t) => t.title)).toEqual(["Follow up"]);
    expect(s.imports[0]).toMatchObject({ fileName: "clay.csv", created: 2 });

    expect(dashboardStats(f({ q: "sam" })).followUpsDue).toBe(0);
  });
});
