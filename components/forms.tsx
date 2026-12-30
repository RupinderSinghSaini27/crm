"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { saveContact } from "@/app/actions/contacts";
import { saveCompany, saveDealAction, saveTaskAction } from "@/app/actions/records";
import { addDays, localDate } from "@/lib/format";
import type { ActionResult, FieldErrors } from "@/lib/schemas";
import {
  PRIORITIES,
  STAGES,
  type Company,
  type Contact,
  type CustomField,
  type Deal,
  type Extra,
  type Priority,
  type Stage,
  type Task,
} from "@/lib/types";
import { Modal } from "./modal";
import { CompanyPicker, ContactPicker, type Picked } from "./pickers";
import { Button, ErrorNote, Field, inputClass } from "./ui";

/** Form state plus a submit that calls a Server Action and shows its field errors. */
function useActionForm<T extends object>(
  initial: T,
  action: (values: T) => Promise<ActionResult>,
  onSaved: (id: string) => void,
) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, start] = useTransition();

  const set = <K extends keyof T>(key: K, v: T[K]) => setValues((s) => ({ ...s, [key]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await action(values);
      if (res.ok) onSaved(res.id);
      else setErrors(res.errors);
    });
  };
  return { values, set, errors, busy, submit };
}

function FormShell({
  title,
  submitLabel,
  busy,
  error,
  onSubmit,
  onClose,
  wide,
  children,
}: {
  title: string;
  submitLabel: string;
  busy: boolean;
  error?: string;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form onSubmit={onSubmit} noValidate>
        <div className="max-h-[68vh] space-y-4 overflow-auto px-5 py-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          {children}
        </div>
        <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving..." : submitLabel}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

const inputTypeFor = (t: CustomField["type"]) =>
  t === "number" ? "number" : t === "date" ? "date" : t === "email" ? "email" : t === "url" ? "url" : "text";

function CustomFieldInputs({
  fields,
  extra,
  onChange,
}: {
  fields: CustomField[];
  extra: Extra;
  onChange: (extra: Extra) => void;
}) {
  if (fields.length === 0) return null;
  return (
    <fieldset className="border-t border-border-soft pt-4">
      <legend className="mb-3 text-xs font-bold uppercase tracking-wide text-muted">
        Custom fields ({fields.length})
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <Field key={f.key} label={f.label}>
            {f.type === "text" && (extra[f.key]?.length ?? 0) > 80 ? (
              <textarea
                value={extra[f.key] ?? ""}
                onChange={(e) => onChange({ ...extra, [f.key]: e.target.value })}
                rows={3}
                className={inputClass}
              />
            ) : (
              <input
                type={inputTypeFor(f.type)}
                value={extra[f.key] ?? ""}
                onChange={(e) => onChange({ ...extra, [f.key]: e.target.value })}
                className={inputClass}
              />
            )}
          </Field>
        ))}
      </div>
    </fieldset>
  );
}

// Contacts

export function ContactForm({
  contact,
  fields,
  defaultCompany,
  onClose,
  onSaved,
}: {
  contact?: Contact;
  fields: CustomField[];
  defaultCompany?: Picked;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const initial = {
    fullName: contact?.fullName ?? "",
    firstName: contact?.firstName ?? "",
    lastName: contact?.lastName ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    linkedinUrl: contact?.linkedinUrl ?? "",
    title: contact?.title ?? "",
    location: contact?.location ?? "",
    company: contact?.companyId
      ? { id: contact.companyId, name: contact.companyName }
      : (defaultCompany ?? { id: "", name: "" }),
    extra: contact?.extra ?? {},
  };
  const { values, set, errors, busy, submit } = useActionForm(
    initial,
    (v) =>
      saveContact(contact?.id ?? null, {
        ...v,
        companyId: v.company.id,
        companyName: v.company.id ? "" : v.company.name,
      }),
    (id) => {
      onSaved?.(id);
      onClose();
    },
  );

  return (
    <FormShell
      title={contact ? "Edit contact" : "Create contact"}
      submitLabel={contact ? "Save changes" : "Create contact"}
      busy={busy}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
      wide
    >
      <Field label="Full name *" error={errors.fullName}>
        <input value={values.fullName} onChange={(e) => set("fullName", e.target.value)} aria-invalid={!!errors.fullName} className={inputClass} autoFocus />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" error={errors.firstName}>
          <input value={values.firstName} onChange={(e) => set("firstName", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Last name" error={errors.lastName}>
          <input value={values.lastName} onChange={(e) => set("lastName", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Email" error={errors.email}>
          <input type="email" value={values.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} className={inputClass} />
        </Field>
        <Field label="Phone" error={errors.phone}>
          <input value={values.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} />
        </Field>
        <Field label="LinkedIn URL" error={errors.linkedinUrl}>
          <input value={values.linkedinUrl} onChange={(e) => set("linkedinUrl", e.target.value)} aria-invalid={!!errors.linkedinUrl} className={inputClass} placeholder="linkedin.com/in/..." />
        </Field>
        <Field label="Job title" error={errors.title}>
          <input value={values.title} onChange={(e) => set("title", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Company" error={errors.companyId || errors.companyName}>
          <CompanyPicker value={values.company} onChange={(v) => set("company", v)} allowNew />
        </Field>
        <Field label="Location" error={errors.location}>
          <input value={values.location} onChange={(e) => set("location", e.target.value)} className={inputClass} />
        </Field>
      </div>
      <CustomFieldInputs fields={fields} extra={values.extra} onChange={(x) => set("extra", x)} />
    </FormShell>
  );
}

// Companies

export function CompanyForm({
  company,
  fields,
  onClose,
  onSaved,
}: {
  company?: Company;
  fields: CustomField[];
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const initial = {
    name: company?.name ?? "",
    domain: company?.domain ?? "",
    website: company?.website ?? "",
    linkedinUrl: company?.linkedinUrl ?? "",
    industry: company?.industry ?? "",
    employees: company?.employees ?? "",
    location: company?.location ?? "",
    description: company?.description ?? "",
    extra: company?.extra ?? {},
  };
  const { values, set, errors, busy, submit } = useActionForm(
    initial,
    (v) => saveCompany(company?.id ?? null, v),
    (id) => {
      onSaved?.(id);
      onClose();
    },
  );
  const text = (key: Exclude<keyof typeof initial, "extra">, label: string, placeholder?: string) => (
    <Field label={label} error={errors[key]}>
      <input
        value={values[key]}
        onChange={(e) => set(key, e.target.value)}
        aria-invalid={!!errors[key]}
        placeholder={placeholder}
        className={inputClass}
      />
    </Field>
  );

  return (
    <FormShell
      title={company ? "Edit company" : "Create company"}
      submitLabel={company ? "Save changes" : "Create company"}
      busy={busy}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
      wide
    >
      {text("name", "Company name *")}
      <div className="grid gap-3 sm:grid-cols-2">
        {text("domain", "Domain", "acme.com")}
        {text("website", "Website", "https://acme.com")}
        {text("linkedinUrl", "LinkedIn URL", "linkedin.com/company/...")}
        {text("industry", "Industry")}
        {text("employees", "Employees", "e.g. 51-200")}
        {text("location", "Location")}
      </div>
      <Field label="Description" error={errors.description}>
        <textarea value={values.description} onChange={(e) => set("description", e.target.value)} rows={3} className={inputClass} />
      </Field>
      <CustomFieldInputs fields={fields} extra={values.extra} onChange={(x) => set("extra", x)} />
    </FormShell>
  );
}

// Deals

export function DealForm({
  deal,
  defaultContact,
  defaultCompany,
  onClose,
}: {
  deal?: Deal;
  defaultContact?: Picked;
  defaultCompany?: Picked;
  onClose: () => void;
}) {
  const initial = {
    name: deal?.name ?? "",
    stage: (deal?.stage ?? "New lead") as Stage,
    value: deal ? String(deal.value) : "",
    contact: deal?.contactId ? { id: deal.contactId, name: deal.contactName } : (defaultContact ?? { id: "", name: "" }),
    company: deal?.companyId ? { id: deal.companyId, name: deal.companyName } : (defaultCompany ?? { id: "", name: "" }),
    closeDate: deal?.closeDate ?? addDays(localDate(), 30),
  };
  const { values, set, errors, busy, submit } = useActionForm(
    initial,
    (v) =>
      saveDealAction(deal?.id ?? null, {
        name: v.name,
        stage: v.stage,
        value: v.value === "" ? 0 : Number(v.value),
        contactId: v.contact.id,
        companyId: v.company.id,
        closeDate: v.closeDate,
      }),
    () => onClose(),
  );

  return (
    <FormShell
      title={deal ? "Edit deal" : "Create deal"}
      submitLabel={deal ? "Save changes" : "Create deal"}
      busy={busy}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="Deal name *" error={errors.name}>
        <input value={values.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} className={inputClass} autoFocus />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Stage" error={errors.stage}>
          <select value={values.stage} onChange={(e) => set("stage", e.target.value as Stage)} className={inputClass}>
            {STAGES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Value ($)" error={errors.value}>
          <input type="number" min={0} step="any" value={values.value} onChange={(e) => set("value", e.target.value)} aria-invalid={!!errors.value} className={inputClass} />
        </Field>
      </div>
      <Field label="Contact" error={errors.contactId}>
        <ContactPicker value={values.contact} onChange={(v) => set("contact", v)} invalid={!!errors.contactId} />
      </Field>
      <Field label="Company" error={errors.companyId} hint="Leave empty to use the contact's company.">
        <CompanyPicker value={values.company} onChange={(v) => set("company", v)} />
      </Field>
      <Field label="Expected close date" error={errors.closeDate}>
        <input type="date" value={values.closeDate} onChange={(e) => set("closeDate", e.target.value)} className={inputClass} />
      </Field>
    </FormShell>
  );
}

// Tasks (follow-ups)

export function TaskForm({
  task,
  defaultContact,
  onClose,
}: {
  task?: Task;
  defaultContact?: Picked;
  onClose: () => void;
}) {
  const initial = {
    title: task?.title ?? "",
    dueDate: task?.dueDate ?? addDays(localDate(), 2),
    priority: (task?.priority ?? "Medium") as Priority,
    contact: task?.contactId ? { id: task.contactId, name: task.contactName } : (defaultContact ?? { id: "", name: "" }),
  };
  const { values, set, errors, busy, submit } = useActionForm(
    initial,
    (v) =>
      saveTaskAction(task?.id ?? null, {
        title: v.title,
        dueDate: v.dueDate,
        priority: v.priority,
        contactId: v.contact.id,
        dealId: task?.dealId ?? "",
      }),
    () => onClose(),
  );

  return (
    <FormShell
      title={task ? "Edit follow-up" : "New follow-up"}
      submitLabel={task ? "Save changes" : "Create follow-up"}
      busy={busy}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="What needs doing? *" error={errors.title}>
        <input value={values.title} onChange={(e) => set("title", e.target.value)} aria-invalid={!!errors.title} className={inputClass} placeholder="e.g. Send intro email" autoFocus />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Due date *" error={errors.dueDate}>
          <input type="date" value={values.dueDate} onChange={(e) => set("dueDate", e.target.value)} aria-invalid={!!errors.dueDate} className={inputClass} />
        </Field>
        <Field label="Priority" error={errors.priority}>
          <select value={values.priority} onChange={(e) => set("priority", e.target.value as Priority)} className={inputClass}>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Contact" error={errors.contactId}>
        <ContactPicker value={values.contact} onChange={(v) => set("contact", v)} invalid={!!errors.contactId} />
      </Field>
    </FormShell>
  );
}
