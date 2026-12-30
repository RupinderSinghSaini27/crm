import { describe, expect, it } from "vitest";
import {
  autoMap,
  clean,
  companyDomainFromEmail,
  completeName,
  domainFrom,
  fieldKeyFrom,
  normEmail,
  normLinkedin,
} from "./normalize";
import type { CustomField } from "../types";

describe("clean", () => {
  it("trims, collapses spaces and drops placeholders", () => {
    expect(clean("  Head   of Sales ")).toBe("Head of Sales");
    expect(clean("N/A")).toBe("");
    expect(clean("null")).toBe("");
    expect(clean(undefined)).toBe("");
  });
});

describe("normEmail", () => {
  it("lowercases valid emails", () => {
    expect(normEmail(" Priya.S@Acme.COM ")).toBe("priya.s@acme.com");
    expect(normEmail("mailto:a@b.io")).toBe("a@b.io");
  });
  it("rejects values that are not emails", () => {
    expect(normEmail("not an email")).toBe("");
    expect(normEmail("a@b")).toBe("");
  });
});

describe("normLinkedin", () => {
  it("gives one canonical form for the same profile", () => {
    const expected = "https://www.linkedin.com/in/priya-s";
    expect(normLinkedin("http://in.linkedin.com/in/Priya-S/?trk=abc")).toBe(expected);
    expect(normLinkedin("linkedin.com/in/priya-s")).toBe(expected);
    expect(normLinkedin("https://www.linkedin.com/in/priya-s/details/experience/")).toBe(expected);
    expect(normLinkedin("https://linkedin.com/company/acme")).toBe("https://www.linkedin.com/company/acme");
  });
  it("rejects non-LinkedIn URLs", () => {
    expect(normLinkedin("https://twitter.com/priya")).toBe("");
    expect(normLinkedin("https://www.linkedin.com/feed/")).toBe("");
  });
});

describe("domainFrom", () => {
  it("extracts a bare domain from URLs, domains and emails", () => {
    expect(domainFrom("https://www.Acme.com/about?x=1")).toBe("acme.com");
    expect(domainFrom("acme.co.uk")).toBe("acme.co.uk");
    expect(domainFrom("sam@sub.acme.io")).toBe("sub.acme.io");
    expect(domainFrom("http://localhost:3000")).toBe("");
    expect(domainFrom("Acme Inc")).toBe("");
  });
  it("ignores free email providers for company domains", () => {
    expect(companyDomainFromEmail("sam@gmail.com")).toBe("");
    expect(companyDomainFromEmail("sam@acme.com")).toBe("acme.com");
  });
});

describe("completeName", () => {
  it("builds the full name from parts", () => {
    expect(completeName("", "Priya", "Sharma").fullName).toBe("Priya Sharma");
  });
  it("splits a full name when parts are missing", () => {
    expect(completeName("Mary Ann Smith", "", "")).toEqual({
      fullName: "Mary Ann Smith",
      firstName: "Mary",
      lastName: "Ann Smith",
    });
  });
});

describe("fieldKeyFrom", () => {
  it("makes safe keys", () => {
    expect(fieldKeyFrom("Funding Stage (USD)")).toBe("funding_stage_usd");
    expect(fieldKeyFrom("2024 Revenue")).toBe("f_2024_revenue");
    expect(fieldKeyFrom("$$$")).toBe("field");
    expect(fieldKeyFrom(`x"); DROP TABLE contacts;--`)).toBe("x_drop_table_contacts");
  });
});

describe("autoMap", () => {
  const fields: CustomField[] = [
    { id: "1", entity: "contact", key: "funding_stage", label: "Funding Stage", type: "text", position: 0 },
  ];
  it("maps common Clay headers to core fields", () => {
    expect(
      autoMap(["First Name", "Last Name", "Work Email", "LinkedIn Profile", "Company Domain", "Job Title"], "contact", []),
    ).toEqual([
      "core:firstName",
      "core:lastName",
      "core:email",
      "core:linkedinUrl",
      "core:companyDomain",
      "core:title",
    ]);
  });
  it("reuses existing custom fields and proposes new ones", () => {
    expect(autoMap(["funding stage", "Tech Stack"], "contact", fields)).toEqual([
      "custom:funding_stage",
      "new:Tech Stack",
    ]);
  });
  it("uses each core field once", () => {
    expect(autoMap(["Email", "Personal Email", "email address"], "contact", [])).toEqual([
      "core:email",
      "new:Personal Email",
      "new:email address",
    ]);
  });
});

describe("clean keeps line breaks", () => {
  it("tidies spaces but keeps paragraphs", () => {
    expect(clean("  Line one  \r\n  line   two\n\n\n\nthree ")).toBe("Line one\nline two\n\nthree");
  });
});
