"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import {
  addTagAction,
  addToListAction,
  deleteContactsAction,
  logActivityAction,
  removeFromListAction,
  removeTagAction,
} from "@/app/actions/contacts";
import {
  deleteCompaniesAction,
  deleteDealAction,
  deleteTaskAction,
  toggleTaskAction,
} from "@/app/actions/records";
import { formatDate, formatMoney, isOverdue } from "@/lib/format";
import type { Company, Contact, CustomField, Deal, Task } from "@/lib/types";
import { CompanyForm, ContactForm, DealForm, TaskForm } from "./forms";
import { ConfirmDialog } from "./modal";
import type { Picked } from "./pickers";
import { Button, ErrorNote, Pill, inputClass } from "./ui";

// Create / edit buttons that open their form in a modal.

export function NewContactButton({ fields, defaultCompany }: { fields: CustomField[]; defaultCompany?: Picked }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> New contact
      </Button>
      {open && (
        <ContactForm
          fields={fields}
          defaultCompany={defaultCompany}
          onClose={() => setOpen(false)}
          onSaved={(id) => router.push(`/contacts/${id}`)}
        />
      )}
    </>
  );
}

export function EditContactButton({ contact, fields }: { contact: Contact; fields: CustomField[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="h-4 w-4" aria-hidden /> Edit
      </Button>
      {open && <ContactForm contact={contact} fields={fields} onClose={() => setOpen(false)} />}
    </>
  );
}

export function NewCompanyButton({ fields }: { fields: CustomField[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> New company
      </Button>
      {open && (
        <CompanyForm fields={fields} onClose={() => setOpen(false)} onSaved={(id) => router.push(`/companies/${id}`)} />
      )}
    </>
  );
}

export function EditCompanyButton({ company, fields }: { company: Company; fields: CustomField[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="h-4 w-4" aria-hidden /> Edit
      </Button>
      {open && <CompanyForm company={company} fields={fields} onClose={() => setOpen(false)} />}
    </>
  );
}

export function DeleteRecordButton({
  entity,
  id,
  name,
}: {
  entity: "contact" | "company";
  id: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();
  const confirm = () =>
    start(async () => {
      if (entity === "contact") await deleteContactsAction([id]);
      else await deleteCompaniesAction([id]);
      router.push(entity === "contact" ? "/contacts" : "/companies");
    });
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4 text-danger" aria-hidden /> Delete
      </Button>
      {open && (
        <ConfirmDialog
          title={`Delete ${name}?`}
          message={
            entity === "contact"
              ? "This permanently deletes the contact with their notes and follow-ups."
              : "This permanently deletes the company. Its contacts stay, without a company."
          }
          confirmLabel="Delete"
          busy={busy}
          onConfirm={confirm}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function NewDealButton({
  defaultContact,
  defaultCompany,
  small,
}: {
  defaultContact?: Picked;
  defaultCompany?: Picked;
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={small ? "sm" : "md"} variant={small ? "ghost" : "primary"} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> New deal
      </Button>
      {open && <DealForm defaultContact={defaultContact} defaultCompany={defaultCompany} onClose={() => setOpen(false)} />}
    </>
  );
}

export function NewTaskButton({ defaultContact, small }: { defaultContact?: Picked; small?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={small ? "sm" : "md"} variant={small ? "ghost" : "primary"} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> {small ? "Add" : "New follow-up"}
      </Button>
      {open && <TaskForm defaultContact={defaultContact} onClose={() => setOpen(false)} />}
    </>
  );
}

// Lists and tags on a contact

export function ListsAndTags({
  contactId,
  lists,
  tags,
  allLists,
}: {
  contactId: string;
  lists: string[];
  tags: string[];
  allLists: { id: string; name: string }[];
}) {
  const [listChoice, setListChoice] = useState("");
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const available = allLists.filter((l) => !lists.includes(l.name));

  const addList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listChoice) return;
    start(async () => {
      const res = listChoice.startsWith("new:")
        ? await addToListAction([contactId], { name: listChoice.slice(4) })
        : await addToListAction([contactId], { listId: listChoice });
      setError(res.ok ? "" : (Object.values(res.errors)[0] ?? "Could not add"));
      setListChoice("");
    });
  };
  const addTag = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await addTagAction([contactId], tag);
      setError(res.ok ? "" : (Object.values(res.errors)[0] ?? "Could not add"));
      if (res.ok) setTag("");
    });
  };
  const removeButton = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={label} className="rounded-full p-0.5 hover:bg-white" disabled={busy}>
      <X className="h-3 w-3" aria-hidden />
    </button>
  );

  return (
    <div className="space-y-4">
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Lists</h3>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {lists.length === 0 && <span className="text-sm text-muted">Not in any list.</span>}
          {lists.map((l) => (
            <Pill key={l} tone="accent">
              {l}
              {removeButton(`Remove from ${l}`, () => start(() => removeFromListAction(contactId, l)))}
            </Pill>
          ))}
        </div>
        <form onSubmit={addList} className="flex gap-2">
          <select
            aria-label="Add to list"
            value={listChoice}
            onChange={(e) => {
              if (e.target.value === "__new") {
                const name = window.prompt("New list name");
                setListChoice(name?.trim() ? `new:${name.trim()}` : "");
              } else setListChoice(e.target.value);
            }}
            className={clsx(inputClass, "py-1.5 text-sm")}
          >
            <option value="">Add to a list...</option>
            {available.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
            {listChoice.startsWith("new:") && <option value={listChoice}>New: {listChoice.slice(4)}</option>}
            <option value="__new">+ New list...</option>
          </select>
          <Button size="sm" type="submit" disabled={busy || !listChoice}>
            Add
          </Button>
        </form>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Tags</h3>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {tags.length === 0 && <span className="text-sm text-muted">No tags.</span>}
          {tags.map((t) => (
            <Pill key={t}>
              {t}
              {removeButton(`Remove tag ${t}`, () => start(() => removeTagAction(contactId, t)))}
            </Pill>
          ))}
        </div>
        <form onSubmit={addTag} className="flex gap-2">
          <input
            aria-label="New tag"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="Add a tag"
            className={clsx(inputClass, "py-1.5 text-sm")}
          />
          <Button size="sm" type="submit" disabled={busy || !tag.trim()}>
            Add
          </Button>
        </form>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}

// Notes

export function LogActivity({ contactId, companyId }: { contactId?: string; companyId?: string }) {
  const [type, setType] = useState<"note" | "call" | "meeting" | "email">("note");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await logActivityAction({ type, body, contactId: contactId ?? "", companyId: companyId ?? "" });
      if (res.ok) {
        setBody("");
        setError("");
      } else setError(Object.values(res.errors)[0] ?? "Could not save");
    });
  };

  return (
    <form onSubmit={submit} className="mb-5 space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder="Write a note, or log a call, meeting or email..."
        aria-label="Note"
        className={inputClass}
      />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex items-center justify-between gap-2">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          aria-label="Type"
          className={clsx(inputClass, "w-auto py-1.5 text-sm")}
        >
          <option value="note">Note</option>
          <option value="call">Call</option>
          <option value="meeting">Meeting</option>
          <option value="email">Email</option>
        </select>
        <Button type="submit" disabled={busy || !body.trim()}>
          {busy ? "Saving..." : "Save note"}
        </Button>
      </div>
    </form>
  );
}

// Follow-ups

const priorityTone = { High: "danger", Medium: "warning", Low: "neutral" } as const;

export function TaskList({
  tasks,
  today,
  showContact = true,
  empty = "No follow-ups yet.",
}: {
  tasks: Task[];
  today: string;
  showContact?: boolean;
  empty?: string;
}) {
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [busy, start] = useTransition();
  if (tasks.length === 0) return <p className="text-[15px] text-muted">{empty}</p>;

  return (
    <>
      <ul className="divide-y divide-border-soft">
        {tasks.map((t) => {
          const late = isOverdue(t.dueDate, t.done, today);
          return (
            <li key={t.id} className="flex items-start gap-3 py-2.5">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => start(() => toggleTaskAction(t.id, !t.done))}
                aria-label={`Mark "${t.title}" as ${t.done ? "not done" : "done"}`}
                className="mt-1 h-4 w-4 accent-[var(--accent)]"
                disabled={busy}
              />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setEditing(t)}
                  className={clsx(
                    "block text-left text-[15px] font-semibold hover:text-accent hover:underline",
                    t.done && "font-normal text-muted line-through",
                  )}
                >
                  {t.title}
                </button>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className={clsx(late ? "font-bold text-danger" : "text-muted")}>
                    {t.dueDate === today && !t.done ? "Due today" : formatDate(t.dueDate)}
                    {late && " · overdue"}
                  </span>
                  {!t.done && <Pill tone={priorityTone[t.priority]}>{t.priority}</Pill>}
                  {showContact && t.contactId && (
                    <Link href={`/contacts/${t.contactId}`} className="font-medium text-accent hover:underline">
                      {t.contactName}
                    </Link>
                  )}
                  {t.dealName && <span className="text-muted">· {t.dealName}</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleting(t)}
                aria-label={`Delete "${t.title}"`}
                className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {editing && <TaskForm task={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete follow-up?"
          message={<p>&quot;{deleting.title}&quot; will be deleted.</p>}
          confirmLabel="Delete"
          busy={busy}
          onConfirm={() =>
            start(async () => {
              await deleteTaskAction(deleting.id);
              setDeleting(null);
            })
          }
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}

// Deals on a record

export function DealList({ deals }: { deals: Deal[] }) {
  const [editing, setEditing] = useState<Deal | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);
  const [busy, start] = useTransition();
  if (deals.length === 0) return <p className="text-[15px] text-muted">No deals yet.</p>;
  return (
    <>
      <ul className="divide-y divide-border-soft">
        {deals.map((d) => (
          <li key={d.id} className="flex items-start justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <button type="button" onClick={() => setEditing(d)} className="block truncate text-left text-[15px] font-semibold hover:text-accent hover:underline">
                {d.name}
              </button>
              <div className="mt-1 flex items-center gap-2">
                <Pill tone={d.stage === "Won" ? "success" : d.stage === "Lost" ? "neutral" : "accent"}>{d.stage}</Pill>
                {d.closeDate && <span className="text-sm text-muted">Close {formatDate(d.closeDate)}</span>}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[15px] font-bold">{formatMoney(d.value)}</span>
              <button
                type="button"
                onClick={() => setDeleting(d)}
                aria-label={`Delete deal ${d.name}`}
                className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editing && <DealForm deal={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete deal?"
          message={<p>&quot;{deleting.name}&quot; will be deleted.</p>}
          confirmLabel="Delete"
          busy={busy}
          onConfirm={() =>
            start(async () => {
              await deleteDealAction(deleting.id);
              setDeleting(null);
            })
          }
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
