// Shared record shapes. Text fields that are empty in the database come back as "".

export const STAGES = [
  "New lead",
  "Qualified",
  "Discovery call",
  "Proposal sent",
  "Negotiation",
  "Won",
  "Lost",
] as const;
export type Stage = (typeof STAGES)[number];

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Entity = "contact" | "company";

/** Custom field values from imports, keyed by custom field key. */
export type Extra = Record<string, string>;

export interface Company {
  id: string;
  name: string;
  domain: string;
  website: string;
  linkedinUrl: string;
  industry: string;
  employees: string;
  location: string;
  description: string;
  extra: Extra;
  createdAt: string;
  updatedAt: string;
  contactCount: number;
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  title: string;
  location: string;
  companyId: string;
  companyName: string;
  companyDomain: string;
  extra: Extra;
  lists: string[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Deal {
  id: string;
  name: string;
  stage: Stage;
  value: number;
  companyId: string;
  companyName: string;
  contactId: string;
  contactName: string;
  closeDate: string;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  dueDate: string;
  priority: Priority;
  done: boolean;
  contactId: string;
  contactName: string;
  dealId: string;
  dealName: string;
  createdAt: string;
}

export const ACTIVITY_TYPES = ["note", "call", "meeting", "email", "import", "stage_change"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface Activity {
  id: string;
  type: ActivityType;
  body: string;
  createdAt: string;
  contactId: string;
  companyId: string;
}

export interface ContactList {
  id: string;
  name: string;
  createdAt: string;
  contactCount: number;
}

export const FIELD_TYPES = ["text", "number", "url", "email", "date"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface CustomField {
  id: string;
  entity: Entity;
  key: string;
  label: string;
  type: FieldType;
  position: number;
}

export interface ImportRecord {
  id: string;
  fileName: string;
  entity: Entity;
  listId: string;
  listName: string;
  created: number;
  updated: number;
  skipped: number;
  createdAt: string;
}
