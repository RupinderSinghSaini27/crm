import "server-only";
import { allColumns, DEFAULT_COLUMNS, customColumnKey } from "../fields";
import { fieldKeyFrom } from "../import/normalize";
import type { CustomField, Entity, FieldType } from "../types";
import { all, get, newId, nowIso, run, str, tx } from "./client";

interface FieldRow {
  id: string;
  entity: Entity;
  key: string;
  label: string;
  type: FieldType;
  position: number;
}

export function listFields(entity?: Entity): CustomField[] {
  const rows = entity
    ? all<FieldRow>("SELECT * FROM custom_fields WHERE entity = ? ORDER BY position, created_at", entity)
    : all<FieldRow>("SELECT * FROM custom_fields ORDER BY entity, position, created_at");
  return rows.map((r) => ({
    id: r.id,
    entity: r.entity,
    key: r.key,
    label: r.label,
    type: r.type,
    position: Number(r.position),
  }));
}

/** Create a custom field with a unique key derived from its label. Returns the field. */
export function createField(entity: Entity, label: string, type: FieldType = "text"): CustomField {
  return tx(() => {
    const base = fieldKeyFrom(label);
    let key = base;
    for (let n = 2; get("SELECT 1 FROM custom_fields WHERE entity = ? AND key = ?", entity, key); n++) {
      key = `${base}_${n}`;
    }
    const pos = get<{ p: number | null }>(
      "SELECT MAX(position) AS p FROM custom_fields WHERE entity = ?",
      entity,
    );
    const field: CustomField = {
      id: newId(),
      entity,
      key,
      label: label.trim().slice(0, 120) || key,
      type,
      position: Number(pos?.p ?? -1) + 1,
    };
    run(
      "INSERT INTO custom_fields (id, entity, key, label, type, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      field.id, entity, key, field.label, type, field.position, nowIso(),
    );
    return field;
  });
}

export function updateField(id: string, label: string, type: FieldType): void {
  run("UPDATE custom_fields SET label = ?, type = ? WHERE id = ?", label.trim().slice(0, 120), type, id);
}

/** Delete a custom field and its values on every record. */
export function deleteField(id: string): void {
  tx(() => {
    const f = get<FieldRow>("SELECT * FROM custom_fields WHERE id = ?", id);
    if (!f) return;
    const table = f.entity === "contact" ? "contacts" : "companies";
    run(`UPDATE ${table} SET extra = json_remove(extra, ?) WHERE json_type(extra, ?) IS NOT NULL`,
      jsonPath(f.key), jsonPath(f.key));
    run("DELETE FROM custom_fields WHERE id = ?", id);
    const cols = visibleColumns(f.entity).filter((c) => c !== customColumnKey(f.key));
    setVisibleColumns(f.entity, cols);
  });
}

/** JSON path for a field key. Keys are [a-z0-9_] only (see fieldKeyFrom), so quoting is safe. */
export const jsonPath = (key: string) => `$."${key.replace(/[^a-z0-9_]/g, "")}"`;

// Which table columns are shown, per entity. Stored in settings.
const settingKey = (entity: Entity) => `columns:${entity}`;

export function visibleColumns(entity: Entity): string[] {
  const row = get<{ value: string }>("SELECT value FROM settings WHERE key = ?", settingKey(entity));
  const valid = new Set(allColumns(entity, listFields(entity)).map((c) => c.key));
  if (!row) return DEFAULT_COLUMNS[entity];
  try {
    const parsed: unknown = JSON.parse(str(row.value));
    if (!Array.isArray(parsed)) return DEFAULT_COLUMNS[entity];
    const cols = parsed.filter((c): c is string => typeof c === "string" && valid.has(c));
    return cols.length ? cols : DEFAULT_COLUMNS[entity];
  } catch {
    return DEFAULT_COLUMNS[entity];
  }
}

export function setVisibleColumns(entity: Entity, cols: string[]): void {
  const valid = new Set(allColumns(entity, listFields(entity)).map((c) => c.key));
  const clean = [...new Set(cols)].filter((c) => valid.has(c));
  run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    settingKey(entity),
    JSON.stringify(clean.length ? clean : DEFAULT_COLUMNS[entity]),
  );
}
