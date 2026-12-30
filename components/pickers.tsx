"use client";

import { useEffect, useId, useRef, useState } from "react";
import { searchCompaniesAction, searchContactsAction } from "@/app/actions/contacts";
import { inputClass } from "./ui";

export interface Picked {
  id: string;
  name: string;
}

interface Option {
  id: string;
  label: string;
  sub: string;
}

/**
 * Search-as-you-type picker. Typing clears the chosen id; when `allowNew` is set the typed
 * text is kept as a new name (the server creates the record).
 */
function AsyncPicker({
  value,
  onChange,
  search,
  placeholder,
  allowNew,
  invalid,
}: {
  value: Picked;
  onChange: (v: Picked) => void;
  search: (q: string) => Promise<Option[]>;
  placeholder: string;
  allowNew?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Option[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const listId = useId();

  useEffect(() => {
    if (query === null) return;
    clearTimeout(timer.current);
    let live = true;
    timer.current = setTimeout(() => {
      search(query).then((o) => {
        if (live) setOptions(o);
      });
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer.current);
    };
  }, [query, search]);

  return (
    <div className="relative">
      <input
        value={value.name}
        aria-invalid={invalid}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          setQuery(value.id ? "" : value.name);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          onChange({ id: "", name: e.target.value });
          setQuery(e.target.value);
          setOpen(true);
        }}
        className={inputClass}
      />
      {open && options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-surface py-1 shadow-lg"
        >
          {options.map((o) => (
            <li key={o.id} role="option" aria-selected={o.id === value.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange({ id: o.id, name: o.label });
                  setOpen(false);
                }}
                className="block w-full px-3 py-2 text-left text-[15px] hover:bg-accent-soft"
              >
                <span className="font-semibold">{o.label}</span>
                {o.sub && <span className="ml-2 text-sm text-muted">{o.sub}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {allowNew && value.name && !value.id && (
        <span className="mt-1 block text-xs text-muted">A new company &quot;{value.name}&quot; will be created.</span>
      )}
      {value.id && (
        <button
          type="button"
          onClick={() => onChange({ id: "", name: "" })}
          className="mt-1 text-xs font-semibold text-accent hover:underline"
        >
          Clear
        </button>
      )}
    </div>
  );
}

const companySearch = async (q: string) =>
  (await searchCompaniesAction(q)).map((c) => ({ id: c.id, label: c.name, sub: c.domain }));
const contactSearch = async (q: string) =>
  (await searchContactsAction(q)).map((c) => ({ id: c.id, label: c.name, sub: c.companyName }));

export function CompanyPicker(props: {
  value: Picked;
  onChange: (v: Picked) => void;
  allowNew?: boolean;
  invalid?: boolean;
}) {
  return <AsyncPicker {...props} search={companySearch} placeholder="Search or type a company name" />;
}

export function ContactPicker(props: { value: Picked; onChange: (v: Picked) => void; invalid?: boolean }) {
  return <AsyncPicker {...props} search={contactSearch} placeholder="Search contacts by name or email" />;
}
