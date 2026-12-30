"use server";

import { refresh } from "next/cache";
import { tx } from "@/lib/db/client";
import {
  companyIdByDomain,
  deleteCompanies,
  getCompany,
  insertCompany,
  replaceCompany,
} from "@/lib/db/companies";
import { getContact } from "@/lib/db/contacts";
import { listFields } from "@/lib/db/custom-fields";
import {
  addActivity,
  deleteDeal,
  deleteTask,
  getDeal,
  moveDeal,
  saveDeal,
  saveTask,
  setTaskDone,
} from "@/lib/db/records";
import { domainFrom, normLinkedin } from "@/lib/import/normalize";
import {
  companyInputSchema,
  dealInputSchema,
  idSchema,
  idsSchema,
  stageSchema,
  taskInputSchema,
  toFieldErrors,
  type ActionResult,
} from "@/lib/schemas";

const fail = (errors: Record<string, string>): ActionResult => ({ ok: false, errors });
const validId = (v: unknown): v is string => idSchema.safeParse(v).success;

// Companies

export async function saveCompany(companyId: string | null, raw: unknown): Promise<ActionResult> {
  if (companyId !== null && (!validId(companyId) || !getCompany(companyId))) {
    return fail({ form: "This company no longer exists" });
  }
  const parsed = companyInputSchema.safeParse(raw);
  if (!parsed.success) return fail(toFieldErrors(parsed.error));
  const v = parsed.data;

  const domain = domainFrom(v.domain);
  const owner = companyIdByDomain(domain);
  if (owner && owner !== companyId) return fail({ domain: "Another company already has this domain" });

  const keys = new Set(listFields("company").map((f) => f.key));
  const extra = Object.fromEntries(Object.entries(v.extra).filter(([k, val]) => keys.has(k) && val));
  const values = { ...v, domain, linkedinUrl: normLinkedin(v.linkedinUrl), extra };

  const id = tx(() => {
    if (companyId) {
      replaceCompany(companyId, values);
      return companyId;
    }
    const newId = insertCompany(values);
    addActivity({ type: "note", body: "Company created", companyId: newId });
    return newId;
  });
  refresh();
  return { ok: true, id };
}

export async function deleteCompaniesAction(ids: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, errors: { form: "Nothing selected" } };
  const count = deleteCompanies(parsed.data);
  refresh();
  return { ok: true, count };
}

// Deals

export async function saveDealAction(dealId: string | null, raw: unknown): Promise<ActionResult> {
  if (dealId !== null && (!validId(dealId) || !getDeal(dealId))) return fail({ form: "This deal no longer exists" });
  const parsed = dealInputSchema.safeParse(raw);
  if (!parsed.success) return fail(toFieldErrors(parsed.error));
  const v = parsed.data;
  const contact = v.contactId ? getContact(v.contactId) : undefined;
  if (v.contactId && !contact) return fail({ contactId: "Pick a contact" });
  if (v.companyId && !getCompany(v.companyId)) return fail({ companyId: "Pick a company" });
  // A deal for a contact defaults to that contact's company.
  const companyId = v.companyId || contact?.companyId || "";
  if (!v.contactId && !companyId) return fail({ contactId: "Link the deal to a contact or a company" });

  const id = tx(() => {
    const saved = saveDeal(dealId, { ...v, companyId });
    if (!dealId) {
      addActivity({
        type: "note",
        body: `Deal created: ${v.name}`,
        contactId: v.contactId || undefined,
        companyId: v.contactId ? undefined : companyId,
      });
    }
    return saved;
  });
  refresh();
  return { ok: true, id };
}

export async function moveDealAction(dealId: unknown, stage: unknown): Promise<void> {
  const s = stageSchema.safeParse(stage);
  if (!validId(dealId) || !s.success) return;
  moveDeal(dealId, s.data);
  refresh();
}

export async function deleteDealAction(dealId: unknown): Promise<void> {
  if (!validId(dealId)) return;
  deleteDeal(dealId);
  refresh();
}

// Tasks

export async function saveTaskAction(taskId: string | null, raw: unknown): Promise<ActionResult> {
  if (taskId !== null && !validId(taskId)) return fail({ form: "Unknown task" });
  const parsed = taskInputSchema.safeParse(raw);
  if (!parsed.success) return fail(toFieldErrors(parsed.error));
  const v = parsed.data;
  if (v.contactId && !getContact(v.contactId)) return fail({ contactId: "Pick a contact" });
  if (v.dealId && !getDeal(v.dealId)) return fail({ form: "That deal no longer exists" });
  const id = saveTask(taskId, v);
  refresh();
  return { ok: true, id };
}

export async function toggleTaskAction(taskId: unknown, done: unknown): Promise<void> {
  if (!validId(taskId) || typeof done !== "boolean") return;
  setTaskDone(taskId, done);
  refresh();
}

export async function deleteTaskAction(taskId: unknown): Promise<void> {
  if (!validId(taskId)) return;
  deleteTask(taskId);
  refresh();
}
