"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { createFieldAction, deleteFieldAction, deleteListAction, renameListAction, updateFieldAction } from "@/app/actions/settings";
import { FIELD_TYPES, type CustomField, type Entity, type FieldType } from "@/lib/types";
import { ConfirmDialog, Modal } from "./modal";
import { Button, ErrorNote, Field, inputClass, td, th } from "./ui";

const typeLabels: Record<FieldType, string> = {
  text: "Text",
  number: "Number",
  url: "Link (URL)",
  email: "Email",
  date: "Date",
};

function FieldDialog({
  entity,
  field,
  onClose,
}: {
  entity: Entity;
  field?: CustomField;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(field?.label ?? "");
  const [type, setType] = useState<FieldType>(field?.type ?? "text");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = field
        ? await updateFieldAction(field.id, { label, type })
        : await createFieldAction(entity, { label, type });
      if (res.ok) onClose();
      else setError(Object.values(res.errors)[0] ?? "Could not save");
    });
  };
  return (
    <Modal title={field ? "Edit field" : `New ${entity} field`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="space-y-4 px-5 py-4">
          <Field label="Name">
            <input value={label} onChange={(e) => setLabel(e.target.value)} className={inputClass} autoFocus />
          </Field>
          <Field label="Type" hint="Changes how values are shown and sorted. Stored values are kept.">
            <select value={type} onChange={(e) => setType(e.target.value as FieldType)} className={inputClass}>
              {FIELD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {typeLabels[t]}
                </option>
              ))}
            </select>
          </Field>
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !label.trim()}>
            {busy ? "Saving..." : "Save field"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

export function FieldsManager({ entity, fields }: { entity: Entity; fields: CustomField[] }) {
  const [editing, setEditing] = useState<CustomField | "new" | null>(null);
  const [deleting, setDeleting] = useState<CustomField | null>(null);
  const [busy, start] = useTransition();

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-muted">
          {fields.length} {entity === "contact" ? "contact" : "company"} fields. Import creates these automatically.
        </p>
        <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden /> Add field
        </Button>
      </div>
      {fields.length > 0 && (
        <div className="max-h-[420px] overflow-auto rounded-md border border-border">
          <table className="w-full text-left">
            <thead className="sticky top-0">
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Type</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => (
                <tr key={f.id}>
                  <td className={td}>{f.label}</td>
                  <td className={`${td} text-muted`}>{typeLabels[f.type]}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <button type="button" onClick={() => setEditing(f)} aria-label={`Edit ${f.label}`} className="rounded p-1 text-muted hover:bg-accent-soft hover:text-accent">
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" onClick={() => setDeleting(f)} aria-label={`Delete ${f.label}`} className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger">
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <FieldDialog entity={entity} field={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title={`Delete "${deleting.label}"?`}
          message={<p>The field and its value on every {entity === "contact" ? "contact" : "company"} are deleted permanently.</p>}
          confirmLabel="Delete field"
          busy={busy}
          onConfirm={() =>
            start(async () => {
              await deleteFieldAction(deleting.id);
              setDeleting(null);
            })
          }
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

export function ListsManager({ lists }: { lists: { id: string; name: string; contactCount: number }[] }) {
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  if (lists.length === 0) return <p className="text-[15px] text-muted">No lists yet. Each CSV import can create one.</p>;

  return (
    <div>
      <div className="max-h-[420px] overflow-auto rounded-md border border-border">
        <table className="w-full text-left">
          <thead className="sticky top-0">
            <tr>
              <th className={th}>List</th>
              <th className={th}>Contacts</th>
              <th className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lists.map((l) => (
              <tr key={l.id}>
                <td className={td}>
                  <Link href={`/contacts?list=${l.id}`} className="font-semibold text-accent hover:underline">
                    {l.name}
                  </Link>
                </td>
                <td className={`${td} tabular-nums`}>{l.contactCount.toLocaleString("en-US")}</td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  <button type="button" onClick={() => { setError(""); setRenaming({ id: l.id, name: l.name }); }} aria-label={`Rename ${l.name}`} className="rounded p-1 text-muted hover:bg-accent-soft hover:text-accent">
                    <Pencil className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" onClick={() => setDeleting(l)} aria-label={`Delete ${l.name}`} className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {renaming && (
        <Modal title="Rename list" onClose={() => setRenaming(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await renameListAction(renaming.id, renaming.name);
                if (res.ok) setRenaming(null);
                else setError(Object.values(res.errors)[0] ?? "Could not rename");
              });
            }}
          >
            <div className="space-y-3 px-5 py-4">
              <Field label="List name" error={error}>
                <input value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} className={inputClass} autoFocus />
              </Field>
            </div>
            <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">
              <Button variant="secondary" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !renaming.name.trim()}>
                Save
              </Button>
            </footer>
          </form>
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete list "${deleting.name}"?`}
          message={<p>The list is removed. The contacts in it stay in your database.</p>}
          confirmLabel="Delete list"
          busy={busy}
          onConfirm={() =>
            start(async () => {
              await deleteListAction(deleting.id);
              setDeleting(null);
            })
          }
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
