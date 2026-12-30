import type { CustomField, Entity, FieldType } from "./types";

// Table columns. Core columns use their own key; custom fields use "x:<field key>".
export interface ColumnDef {
  key: string;
  label: string;
  type: FieldType | "list";
  sortable: boolean;
}

export const CONTACT_CORE_COLUMNS: ColumnDef[] = [
  { key: "fullName", label: "Name", type: "text", sortable: true },
  { key: "title", label: "Job title", type: "text", sortable: true },
  { key: "company", label: "Company", type: "text", sortable: true },
  { key: "email", label: "Email", type: "email", sortable: true },
  { key: "phone", label: "Phone", type: "text", sortable: true },
  { key: "linkedinUrl", label: "LinkedIn", type: "url", sortable: true },
  { key: "location", label: "Location", type: "text", sortable: true },
  { key: "firstName", label: "First name", type: "text", sortable: true },
  { key: "lastName", label: "Last name", type: "text", sortable: true },
  { key: "lists", label: "Lists", type: "list", sortable: false },
  { key: "tags", label: "Tags", type: "list", sortable: false },
  { key: "createdAt", label: "Added", type: "date", sortable: true },
  { key: "updatedAt", label: "Updated", type: "date", sortable: true },
];

export const COMPANY_CORE_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Company", type: "text", sortable: true },
  { key: "domain", label: "Domain", type: "text", sortable: true },
  { key: "industry", label: "Industry", type: "text", sortable: true },
  { key: "employees", label: "Employees", type: "text", sortable: true },
  { key: "location", label: "Location", type: "text", sortable: true },
  { key: "website", label: "Website", type: "url", sortable: true },
  { key: "linkedinUrl", label: "LinkedIn", type: "url", sortable: true },
  { key: "description", label: "Description", type: "text", sortable: false },
  { key: "contactCount", label: "Contacts", type: "number", sortable: true },
  { key: "createdAt", label: "Added", type: "date", sortable: true },
  { key: "updatedAt", label: "Updated", type: "date", sortable: true },
];

export const DEFAULT_COLUMNS: Record<Entity, string[]> = {
  contact: ["fullName", "title", "company", "email", "location", "lists", "createdAt"],
  company: ["name", "domain", "industry", "employees", "location", "contactCount", "createdAt"],
};

export const coreColumns = (entity: Entity) =>
  entity === "contact" ? CONTACT_CORE_COLUMNS : COMPANY_CORE_COLUMNS;

export const customColumnKey = (fieldKey: string) => `x:${fieldKey}`;

/** Every column available for an entity: core first, then custom fields in order. */
export function allColumns(entity: Entity, fields: CustomField[]): ColumnDef[] {
  return [
    ...coreColumns(entity),
    ...fields
      .filter((f) => f.entity === entity)
      .map((f) => ({ key: customColumnKey(f.key), label: f.label, type: f.type, sortable: true })),
  ];
}

// Import targets: where a CSV column's values go.
export interface ImportTarget {
  key: string;
  label: string;
}

export const CONTACT_IMPORT_TARGETS: ImportTarget[] = [
  { key: "fullName", label: "Full name" },
  { key: "firstName", label: "First name" },
  { key: "lastName", label: "Last name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "linkedinUrl", label: "LinkedIn URL" },
  { key: "title", label: "Job title" },
  { key: "location", label: "Location" },
  { key: "tags", label: "Tags (comma separated)" },
  { key: "companyName", label: "Company name" },
  { key: "companyDomain", label: "Company domain" },
  { key: "companyWebsite", label: "Company website" },
  { key: "companyLinkedinUrl", label: "Company LinkedIn URL" },
  { key: "companyIndustry", label: "Company industry" },
  { key: "companyEmployees", label: "Company employees" },
  { key: "companyLocation", label: "Company location" },
];

export const COMPANY_IMPORT_TARGETS: ImportTarget[] = [
  { key: "name", label: "Company name" },
  { key: "domain", label: "Domain" },
  { key: "website", label: "Website" },
  { key: "linkedinUrl", label: "LinkedIn URL" },
  { key: "industry", label: "Industry" },
  { key: "employees", label: "Employees" },
  { key: "location", label: "Location" },
  { key: "description", label: "Description" },
];

export const importTargets = (entity: Entity) =>
  entity === "contact" ? CONTACT_IMPORT_TARGETS : COMPANY_IMPORT_TARGETS;
