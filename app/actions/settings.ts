"use server";

import { refresh } from "next/cache";
import { createField, deleteField, updateField } from "@/lib/db/custom-fields";
import { importBatch, startImport } from "@/lib/db/import";
import { deleteList, renameList } from "@/lib/db/lists";
import {
  entitySchema,
  fieldInputSchema,
  idSchema,
  importBatchSchema,
  importStartSchema,
  listNameSchema,
  toFieldErrors,
  type ActionResult,
} from "@/lib/schemas";

// Custom fields

export async function createFieldAction(entity: unknown, raw: unknown): Promise<ActionResult> {
  const e = entitySchema.safeParse(entity);
  const parsed = fieldInputSchema.safeParse(raw);
  if (!e.success) return { ok: false, errors: { form: "Unknown record type" } };
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };
  const field = createField(e.data, parsed.data.label, parsed.data.type);
  refresh();
  return { ok: true, id: field.id };
}

export async function updateFieldAction(fieldId: unknown, raw: unknown): Promise<ActionResult> {
  const id = idSchema.safeParse(fieldId);
  const parsed = fieldInputSchema.safeParse(raw);
  if (!id.success) return { ok: false, errors: { form: "Unknown field" } };
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };
  updateField(id.data, parsed.data.label, parsed.data.type);
  refresh();
  return { ok: true, id: id.data };
}

export async function deleteFieldAction(fieldId: unknown): Promise<void> {
  const id = idSchema.safeParse(fieldId);
  if (!id.success) return;
  deleteField(id.data);
  refresh();
}

// Lists

export async function renameListAction(listId: unknown, name: unknown): Promise<ActionResult> {
  const id = idSchema.safeParse(listId);
  const n = listNameSchema.safeParse(name);
  if (!id.success) return { ok: false, errors: { form: "Unknown list" } };
  if (!n.success) return { ok: false, errors: { name: "Enter a list name" } };
  if (!renameList(id.data, n.data)) return { ok: false, errors: { name: "Another list has that name" } };
  refresh();
  return { ok: true, id: id.data };
}

export async function deleteListAction(listId: unknown): Promise<void> {
  const id = idSchema.safeParse(listId);
  if (!id.success) return;
  deleteList(id.data);
  refresh();
}

// CSV import (the wizard sends rows in batches)

export async function startImportAction(raw: unknown) {
  const parsed = importStartSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, errors: toFieldErrors(parsed.error) };
  return { ok: true as const, ...startImport(parsed.data) };
}

export async function importBatchAction(raw: unknown) {
  const parsed = importBatchSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, errors: toFieldErrors(parsed.error) };
  try {
    return { ok: true as const, ...importBatch(parsed.data) };
  } catch {
    return { ok: false as const, errors: { form: "This batch could not be saved. Nothing in it was changed." } };
  }
}

/** Called once after the last batch so every open page shows the new data. */
export async function finishImportAction(): Promise<void> {
  refresh();
}
