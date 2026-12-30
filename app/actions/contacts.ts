"use server";

import { refresh } from "next/cache";
import { tx } from "@/lib/db/client";
import { getCompany, upsertCompany, findCompanies } from "@/lib/db/companies";
import {
  contactIdByEmail,
  contactIdByLinkedin,
  deleteContacts,
  findContacts,
  getContact,
  insertContact,
  replaceContact,
} from "@/lib/db/contacts";
import { listFields, setVisibleColumns } from "@/lib/db/custom-fields";
import {
  addContactsToList,
  addTag,
  getOrCreateList,
  listIdByName,
  removeContactFromList,
  removeTag,
} from "@/lib/db/lists";
import { addActivity } from "@/lib/db/records";
import { completeName, normEmail, normLinkedin } from "@/lib/import/normalize";
import {
  activityInputSchema,
  columnsSchema,
  contactInputSchema,
  entitySchema,
  idSchema,
  idsSchema,
  listNameSchema,
  tagSchema,
  toFieldErrors,
  type ActionResult,
} from "@/lib/schemas";
import type { Entity, Extra } from "@/lib/types";

/** Keep only values for custom fields that exist on this entity. */
function knownExtra(entity: Entity, extra: Extra): Extra {
  const keys = new Set(listFields(entity).map((f) => f.key));
  return Object.fromEntries(Object.entries(extra).filter(([k, v]) => keys.has(k) && v !== ""));
}

const fail = (errors: Record<string, string>): ActionResult => ({ ok: false, errors });

export async function saveContact(contactId: string | null, raw: unknown): Promise<ActionResult> {
  if (contactId !== null && !idSchema.safeParse(contactId).success) return fail({ form: "Unknown contact" });
  if (contactId && !getContact(contactId)) return fail({ form: "This contact no longer exists" });

  const parsed = contactInputSchema.safeParse(raw);
  if (!parsed.success) return fail(toFieldErrors(parsed.error));
  const v = parsed.data;

  const email = normEmail(v.email);
  const linkedinUrl = normLinkedin(v.linkedinUrl);
  const emailOwner = contactIdByEmail(email);
  if (emailOwner && emailOwner !== contactId) return fail({ email: "Another contact already has this email" });
  const linkedinOwner = contactIdByLinkedin(linkedinUrl);
  if (linkedinOwner && linkedinOwner !== contactId) {
    return fail({ linkedinUrl: "Another contact already has this LinkedIn URL" });
  }

  const extra = knownExtra("contact", v.extra);
  const names = completeName(v.fullName, v.firstName, v.lastName);

  const id = tx(() => {
    let companyId = v.companyId && getCompany(v.companyId) ? v.companyId : "";
    if (!companyId && v.companyName) companyId = upsertCompany({ name: v.companyName })?.id ?? "";
    const values = {
      ...names,
      email,
      phone: v.phone,
      linkedinUrl,
      title: v.title,
      location: v.location,
      companyId,
      extra,
    };
    if (contactId) {
      replaceContact(contactId, values);
      return contactId;
    }
    const newId = insertContact(values);
    addActivity({ type: "note", body: "Contact created", contactId: newId });
    return newId;
  });

  refresh();
  return { ok: true, id };
}

export async function deleteContactsAction(ids: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, errors: { form: "Nothing selected" } };
  const count = deleteContacts(parsed.data);
  refresh();
  return { ok: true, count };
}

/** Add contacts to an existing list (by id) or a new one (by name). */
export async function addToListAction(
  ids: unknown,
  target: { listId?: string; name?: string },
): Promise<ActionResult> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return fail({ form: "Nothing selected" });
  let listId = "";
  if (target.listId) {
    const lid = idSchema.safeParse(target.listId);
    if (!lid.success) return fail({ list: "Pick a list" });
    listId = lid.data;
  } else {
    const name = listNameSchema.safeParse(target.name ?? "");
    if (!name.success) return fail({ list: "Enter a list name" });
    listId = getOrCreateList(name.data);
  }
  addContactsToList(parsed.data, listId);
  refresh();
  return { ok: true, id: listId };
}

export async function addTagAction(ids: unknown, tag: unknown): Promise<ActionResult> {
  const parsedIds = idsSchema.safeParse(ids);
  const parsedTag = tagSchema.safeParse(tag);
  if (!parsedIds.success) return fail({ form: "Nothing selected" });
  if (!parsedTag.success) return fail({ tag: "Enter a tag" });
  addTag(parsedIds.data, parsedTag.data);
  refresh();
  return { ok: true, id: parsedTag.data };
}

export async function removeFromListAction(contactId: unknown, listName: unknown): Promise<void> {
  const c = idSchema.safeParse(contactId);
  const n = listNameSchema.safeParse(listName);
  if (!c.success || !n.success) return;
  const listId = listIdByName(n.data);
  if (listId) removeContactFromList(c.data, listId);
  refresh();
}

export async function removeTagAction(contactId: unknown, tag: unknown): Promise<void> {
  const c = idSchema.safeParse(contactId);
  const t = tagSchema.safeParse(tag);
  if (!c.success || !t.success) return;
  removeTag(c.data, t.data);
  refresh();
}

export async function setColumnsAction(entity: unknown, cols: unknown): Promise<void> {
  const e = entitySchema.safeParse(entity);
  const c = columnsSchema.safeParse(cols);
  if (!e.success || !c.success) return;
  setVisibleColumns(e.data, c.data);
  refresh();
}

export async function logActivityAction(raw: unknown): Promise<ActionResult> {
  const parsed = activityInputSchema.safeParse(raw);
  if (!parsed.success) return fail(toFieldErrors(parsed.error));
  const { type, body, contactId, companyId } = parsed.data;
  if (!contactId && !companyId) return fail({ form: "Missing record" });
  addActivity({ type, body, contactId, companyId });
  refresh();
  return { ok: true, id: "" };
}

export async function searchCompaniesAction(q: unknown) {
  const s = typeof q === "string" ? q.trim().slice(0, 100) : "";
  return findCompanies(s, 8);
}

export async function searchContactsAction(q: unknown) {
  const s = typeof q === "string" ? q.trim().slice(0, 100) : "";
  return findContacts(s, 8);
}
