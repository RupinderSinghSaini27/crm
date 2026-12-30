import { z } from "zod";
import { domainFrom, normEmail, normLinkedin } from "./import/normalize";
import { FIELD_TYPES, PRIORITIES, STAGES } from "./types";

// Zod schemas for everything that reaches the server (forms, bulk actions, imports).

const opt = (max: number) => z.string().trim().max(max).default("");
const id = z.string().trim().min(1).max(64);
const optId = z.string().trim().max(64).default("");
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export const extraSchema = z
  .record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.string().trim().max(5000))
  .default({});

export const contactInputSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(200),
  firstName: opt(100),
  lastName: opt(100),
  email: opt(254).refine((v) => !v || normEmail(v) !== "", "Enter a valid email address"),
  phone: opt(50),
  linkedinUrl: opt(500).refine((v) => !v || normLinkedin(v) !== "", "Enter a LinkedIn profile URL"),
  title: opt(200),
  location: opt(200),
  companyId: optId,
  companyName: opt(200),
  extra: extraSchema,
});

export const companyInputSchema = z.object({
  name: z.string().trim().min(1, "Company name is required").max(200),
  domain: opt(253).refine((v) => !v || domainFrom(v) !== "", "Enter a domain like acme.com"),
  website: opt(500),
  linkedinUrl: opt(500).refine((v) => !v || normLinkedin(v) !== "", "Enter a LinkedIn company URL"),
  industry: opt(200),
  employees: opt(50),
  location: opt(200),
  description: opt(5000),
  extra: extraSchema,
});

export const dealInputSchema = z.object({
  name: z.string().trim().min(1, "Deal name is required").max(200),
  stage: z.enum(STAGES),
  value: z.number("Enter a value").min(0, "Value can't be negative").max(1e12),
  companyId: optId,
  contactId: optId,
  closeDate: z.string().trim().refine((v) => !v || isoDate.test(v), "Pick a date").default(""),
});

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(300),
  dueDate: z.string().trim().regex(isoDate, "Pick a due date"),
  priority: z.enum(PRIORITIES),
  contactId: optId,
  dealId: optId,
});

export const idSchema = id;
export const idsSchema = z.array(id).min(1).max(5000);
export const entitySchema = z.enum(["contact", "company"]);
export const listNameSchema = z.string().trim().min(1, "Enter a list name").max(120);
export const tagSchema = z.string().trim().min(1, "Enter a tag").max(60);
export const stageSchema = z.enum(STAGES);

export const activityInputSchema = z.object({
  type: z.enum(["note", "call", "meeting", "email"]),
  body: z.string().trim().min(1, "Write something first").max(5000),
  contactId: optId,
  companyId: optId,
});

export const fieldInputSchema = z.object({
  label: z.string().trim().min(1, "Enter a field name").max(120),
  type: z.enum(FIELD_TYPES),
});

export const columnsSchema = z.array(z.string().max(80)).max(200);

const mappingSchema = z.array(z.string().max(250)).min(1).max(300);

export const importStartSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  entity: entitySchema,
  listName: z.string().trim().max(120).default(""),
  mapping: mappingSchema,
});

export const importBatchSchema = z.object({
  importId: id,
  entity: entitySchema,
  mapping: mappingSchema,
  rows: z.array(z.array(z.string().max(20000)).max(300)).min(1).max(500),
  firstRow: z.number().int().min(1),
});

export type FieldErrors = Record<string, string>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export type ActionResult<T = { id: string }> =
  | ({ ok: true } & T)
  | { ok: false; errors: FieldErrors };
