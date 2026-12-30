"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Columns3, Download, ListPlus, Tag, Trash2 } from "lucide-react";
import { clsx } from "clsx";
import { addTagAction, addToListAction, deleteContactsAction, setColumnsAction } from "@/app/actions/contacts";
import { deleteCompaniesAction } from "@/app/actions/records";
import type { ColumnDef } from "@/lib/fields";
import type { Cell, TableRow } from "@/lib/table-cells";
import type { Entity } from "@/lib/types";
import { ConfirmDialog, Modal } from "./modal";
import { Button, ErrorNote, Field, Pill, inputClass, td, th } from "./ui";

function CellView({ cell }: { cell: Cell | undefined }) {
  if (!cell || (!cell.text && !cell.list?.length)) return <span className="text-slate-400">-</span>;
  if (cell.list) {
    return (
      <div className="flex max-w-[260px] flex-wrap gap-1">
        {cell.list.map((v) => (
          <Pill key={v} tone="accent">
            {v}
          </Pill>
        ))}
      </div>
    );
  }
  if (cell.href) {
    const cls = clsx(
      "block max-w-[280px] truncate text-accent hover:underline",
      cell.strong ? "font-bold" : "font-medium",
    );
    return cell.external ? (
      <a href={cell.href} target="_blank" rel="noopener noreferrer" className={cls} title={cell.text}>
        {cell.text}
      </a>
    ) : (
      <Link href={cell.href} className={cls} title={cell.text}>
        {cell.text}
      </Link>
    );
  }
  return (
    <span className="block max-w-[280px] truncate" title={cell.text}>
      {cell.text}
    </span>
  );
}

function ColumnPicker({
  entity,
  columns,
  visible,
  onClose,
}: {
  entity: Entity;
  columns: ColumnDef[];
  visible: string[];
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(new Set(visible));
  const [saving, startSaving] = useTransition();
  const toggle = (key: string) =>
    setChosen((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const custom = columns.filter((c) => c.key.startsWith("x:"));
  const core = columns.filter((c) => !c.key.startsWith("x:"));

  const save = () =>
    startSaving(async () => {
      await setColumnsAction(entity, columns.map((c) => c.key).filter((k) => chosen.has(k)));
      onClose();
    });

  const group = (title: string, cols: ColumnDef[]) =>
    cols.length > 0 && (
      <fieldset>
        <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{title}</legend>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
          {cols.map((c) => (
            <label key={c.key} className="flex items-center gap-2 text-[15px]">
              <input
                type="checkbox"
                checked={chosen.has(c.key)}
                onChange={() => toggle(c.key)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span className="truncate" title={c.label}>
                {c.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    );

  return (
    <Modal title="Choose columns" onClose={onClose} wide>
      <div className="max-h-[60vh] space-y-5 overflow-auto px-5 py-4">
        {group("Standard fields", core)}
        {group(`Custom fields (${custom.length})`, custom)}
      </div>
      <footer className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
        <span className="text-sm text-muted">{chosen.size} columns shown</span>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || chosen.size === 0}>
            {saving ? "Saving..." : "Save columns"}
          </Button>
        </div>
      </footer>
    </Modal>
  );
}

function AddToListDialog({
  ids,
  lists,
  onDone,
  onClose,
}: {
  ids: string[];
  lists: { id: string; name: string }[];
  onDone: () => void;
  onClose: () => void;
}) {
  const [listId, setListId] = useState(lists[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await addToListAction(ids, newName.trim() ? { name: newName } : { listId });
      if (res.ok) onDone();
      else setError(Object.values(res.errors)[0] ?? "Could not add to list");
    });
  };
  return (
    <Modal title={`Add ${ids.length} to a list`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="space-y-4 px-5 py-4">
          {lists.length > 0 && (
            <Field label="Existing list">
              <select value={listId} onChange={(e) => setListId(e.target.value)} className={inputClass} disabled={!!newName.trim()}>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={lists.length ? "Or a new list" : "New list name"}>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} className={inputClass} placeholder="e.g. Warm intros" />
          </Field>
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || (!listId && !newName.trim())}>
            {busy ? "Adding..." : "Add to list"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

function AddTagDialog({ ids, onDone, onClose }: { ids: string[]; onDone: () => void; onClose: () => void }) {
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await addTagAction(ids, tag);
      if (res.ok) onDone();
      else setError(Object.values(res.errors)[0] ?? "Could not add the tag");
    });
  };
  return (
    <Modal title={`Tag ${ids.length} contacts`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="space-y-4 px-5 py-4">
          <Field label="Tag" error={error}>
            <input value={tag} onChange={(e) => setTag(e.target.value)} className={inputClass} placeholder="e.g. warm, investor" autoFocus />
          </Field>
        </div>
        <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !tag.trim()}>
            {busy ? "Saving..." : "Add tag"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

export function DataTable({
  entity,
  columns,
  visible,
  rows,
  sort,
  lists = [],
}: {
  entity: Entity;
  columns: ColumnDef[];
  visible: string[];
  rows: TableRow[];
  sort: { key: string; dir: "asc" | "desc" };
  lists?: { id: string; name: string }[];
}) {
  const params = useSearchParams();
  const pathname = usePathname();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<"" | "columns" | "list" | "tag" | "delete">("");
  const [deleting, startDelete] = useTransition();

  // Drop selections that are no longer on the page (after a delete or page change).
  const rowIds = new Set(rows.map((r) => r.id));
  const ids = [...selected].filter((id) => rowIds.has(id));
  const allOnPage = rows.length > 0 && ids.length === rows.length;

  const shown = visible
    .map((k) => columns.find((c) => c.key === k))
    .filter((c): c is ColumnDef => Boolean(c));

  const sortHref = (key: string) => {
    const p = new URLSearchParams(params.toString());
    const dir = sort.key === key && sort.dir === "asc" ? "desc" : "asc";
    p.set("sort", key);
    p.set("dir", dir);
    p.delete("page");
    return `${pathname}?${p.toString()}`;
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const close = () => setDialog("");
  const done = () => {
    setDialog("");
    setSelected(new Set());
  };
  const noun = entity === "contact" ? "contact" : "company";
  const plural = (n: number) => (entity === "contact" ? (n === 1 ? "contact" : "contacts") : n === 1 ? "company" : "companies");

  const confirmDelete = () =>
    startDelete(async () => {
      if (entity === "contact") await deleteContactsAction(ids);
      else await deleteCompaniesAction(ids);
      done();
    });

  return (
    <div>
      <div className="mb-2 flex min-h-10 flex-wrap items-center justify-between gap-2">
        {ids.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-accent-soft px-3 py-1.5" role="toolbar" aria-label="Bulk actions">
            <span className="text-sm font-bold text-accent-dark">
              {ids.length} {plural(ids.length)} selected
            </span>
            {entity === "contact" && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setDialog("list")}>
                  <ListPlus className="h-4 w-4" aria-hidden /> Add to list
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDialog("tag")}>
                  <Tag className="h-4 w-4" aria-hidden /> Add tag
                </Button>
              </>
            )}
            <form method="post" action="/api/export" className="inline">
              <input type="hidden" name="entity" value={entity} />
              {ids.map((id) => (
                <input key={id} type="hidden" name="id" value={id} />
              ))}
              <Button size="sm" variant="secondary" type="submit">
                <Download className="h-4 w-4" aria-hidden /> Export selected
              </Button>
            </form>
            <Button size="sm" variant="danger" onClick={() => setDialog("delete")}>
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </Button>
            <button type="button" onClick={() => setSelected(new Set())} className="text-sm font-semibold text-accent hover:underline">
              Clear selection
            </button>
          </div>
        ) : (
          <span className="text-sm text-muted">
            {entity === "contact"
              ? "Tick rows to add them to a list, tag, export or delete."
              : "Tick rows to export or delete them."}
          </span>
        )}
        <Button size="sm" variant="secondary" onClick={() => setDialog("columns")}>
          <Columns3 className="h-4 w-4" aria-hidden /> Columns ({shown.length}/{columns.length})
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              <th className={clsx(th, "w-10")}>
                <input
                  type="checkbox"
                  aria-label={`Select all ${plural(2)} on this page`}
                  checked={allOnPage}
                  onChange={() => setSelected(allOnPage ? new Set() : new Set(rows.map((r) => r.id)))}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </th>
              {shown.map((c) => (
                <th key={c.key} className={th} aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                  {c.sortable ? (
                    <Link href={sortHref(c.key)} className="inline-flex items-center gap-1 hover:text-foreground" scroll={false}>
                      {c.label}
                      {sort.key === c.key &&
                        (sort.dir === "asc" ? <ArrowUp className="h-3 w-3" aria-hidden /> : <ArrowDown className="h-3 w-3" aria-hidden />)}
                    </Link>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={clsx("hover:bg-accent-soft/60", selected.has(r.id) && "bg-accent-soft")}>
                <td className={clsx(td, "w-10")}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${r.cells[shown[0]?.key]?.text || noun}`}
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </td>
                {shown.map((c) => (
                  <td key={c.key} className={td}>
                    <CellView cell={r.cells[c.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dialog === "columns" && <ColumnPicker entity={entity} columns={columns} visible={visible} onClose={close} />}
      {dialog === "list" && <AddToListDialog ids={ids} lists={lists} onDone={done} onClose={close} />}
      {dialog === "tag" && <AddTagDialog ids={ids} onDone={done} onClose={close} />}
      {dialog === "delete" && (
        <ConfirmDialog
          title={`Delete ${ids.length} ${plural(ids.length)}?`}
          message={
            entity === "contact" ? (
              <p>This permanently deletes the selected contacts with their notes and tasks. Their companies stay.</p>
            ) : (
              <p>This permanently deletes the selected companies. Their contacts stay, without a company.</p>
            )
          }
          confirmLabel="Delete"
          busy={deleting}
          onConfirm={confirmDelete}
          onClose={close}
        />
      )}
    </div>
  );
}
