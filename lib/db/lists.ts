import "server-only";
import type { ContactList } from "../types";
import { all, get, newId, nowIso, run, tx, type Param } from "./client";

interface ListRow {
  id: string;
  name: string;
  created_at: string;
  n: number;
}

const toList = (r: ListRow): ContactList => ({
  id: r.id,
  name: r.name,
  createdAt: r.created_at,
  contactCount: Number(r.n),
});

export function listLists(): ContactList[] {
  return all<ListRow>(
    `SELECT l.id, l.name, l.created_at, COUNT(cl.contact_id) AS n
     FROM lists l LEFT JOIN contact_lists cl ON cl.list_id = l.id
     GROUP BY l.id ORDER BY l.name COLLATE NOCASE`,
  ).map(toList);
}

export const listIdByName = (name: string) =>
  get<{ id: string }>("SELECT id FROM lists WHERE name = ?", name.trim())?.id;

/** Find a list by name (any case) or create it. Returns its id. */
export function getOrCreateList(name: string): string {
  const clean = name.trim().slice(0, 120);
  return tx(() => {
    const found = get<{ id: string }>("SELECT id FROM lists WHERE name = ?", clean);
    if (found) return found.id;
    const id = newId();
    run("INSERT INTO lists (id, name, created_at) VALUES (?, ?, ?)", id, clean, nowIso());
    return id;
  });
}

/** Rename a list. Returns false if another list already has that name. */
export function renameList(id: string, name: string): boolean {
  const clean = name.trim().slice(0, 120);
  const clash = get("SELECT 1 FROM lists WHERE name = ? AND id <> ?", clean, id);
  if (clash) return false;
  run("UPDATE lists SET name = ? WHERE id = ?", clean, id);
  return true;
}

/** Delete a list. Its contacts stay in the database. */
export function deleteList(id: string): void {
  run("DELETE FROM lists WHERE id = ?", id);
}

const placeholders = (n: number) => Array.from({ length: n }, () => "?").join(", ");

export function addContactsToList(contactIds: string[], listId: string): void {
  if (!contactIds.length) return;
  tx(() => {
    const stmt = `INSERT OR IGNORE INTO contact_lists (contact_id, list_id, added_at)
                  SELECT id, ?, ? FROM contacts WHERE id IN (${placeholders(contactIds.length)})`;
    run(stmt, listId, nowIso(), ...(contactIds as Param[]));
  });
}

export function removeContactFromList(contactId: string, listId: string): void {
  run("DELETE FROM contact_lists WHERE contact_id = ? AND list_id = ?", contactId, listId);
}

export function listTags(): { tag: string; count: number }[] {
  return all<{ tag: string; n: number }>(
    "SELECT tag, COUNT(*) AS n FROM contact_tags GROUP BY tag ORDER BY tag COLLATE NOCASE",
  ).map((r) => ({ tag: r.tag, count: Number(r.n) }));
}

export const cleanTag = (t: string) => t.trim().replace(/\s+/g, " ").slice(0, 60);

export function addTag(contactIds: string[], tag: string): void {
  const t = cleanTag(tag);
  if (!t || !contactIds.length) return;
  run(
    `INSERT OR IGNORE INTO contact_tags (contact_id, tag)
     SELECT id, ? FROM contacts WHERE id IN (${placeholders(contactIds.length)})`,
    t,
    ...(contactIds as Param[]),
  );
}

export function removeTag(contactId: string, tag: string): void {
  run("DELETE FROM contact_tags WHERE contact_id = ? AND tag = ?", contactId, tag);
}
