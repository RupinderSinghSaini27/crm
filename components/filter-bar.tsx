"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { clsx } from "clsx";
import { companyNameAction } from "@/app/actions/lookups";
import { FILTER_KEYS, type Filters } from "@/lib/filters";

// The global filter bar. It writes filters into the URL; every tab reads them from there.

const FILTERED_PATHS = ["/dashboard", "/contacts", "/companies", "/pipeline", "/tasks"];

const selectClass =
  "max-w-52 rounded-md border border-border bg-surface px-2.5 py-2 text-sm font-medium text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/25 data-[active=true]:border-accent data-[active=true]:bg-accent-soft data-[active=true]:text-accent-dark";

const textClass =
  "rounded-md border border-border bg-surface py-2 text-sm outline-none placeholder:text-slate-500 focus:border-accent focus:ring-2 focus:ring-accent/25 data-[active=true]:border-accent data-[active=true]:bg-accent-soft";

/** A text filter that updates the URL 300 ms after typing stops. */
function useDebouncedParam(key: keyof Filters, update: (key: keyof Filters, value: string) => void) {
  const params = useSearchParams();
  const urlValue = params.get(key) ?? "";
  const [value, setValue] = useState(urlValue);
  const [seen, setSeen] = useState(urlValue);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Follow the URL when it changes from elsewhere (Clear filters, a link).
  if (urlValue !== seen) {
    setSeen(urlValue);
    setValue(urlValue);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const onChange = (v: string) => {
    setValue(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => update(key, v.trim()), 300);
  };
  return [value, onChange] as const;
}

export function FilterBar({
  lists,
  tags,
}: {
  lists: { id: string; name: string; contactCount: number }[];
  tags: { tag: string; count: number }[];
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const update = (key: keyof Filters, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    p.delete("page");
    const s = p.toString();
    startTransition(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  const clearAll = () => {
    const p = new URLSearchParams(params.toString());
    for (const k of FILTER_KEYS) p.delete(k);
    p.delete("page");
    const s = p.toString();
    startTransition(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  const [q, setQ] = useDebouncedParam("q", update);
  const [title, setTitle] = useDebouncedParam("title", update);
  const [location, setLocation] = useDebouncedParam("location", update);

  const companyId = params.get("company") ?? "";
  const [companyName, setCompanyName] = useState<{ id: string; name: string }>({ id: "", name: "" });
  useEffect(() => {
    if (!companyId || companyName.id === companyId) return;
    let live = true;
    companyNameAction(companyId).then((name) => {
      if (live) setCompanyName({ id: companyId, name: name || "Unknown company" });
    });
    return () => {
      live = false;
    };
  }, [companyId, companyName.id]);

  if (!FILTERED_PATHS.includes(pathname)) return null;
  const active = FILTER_KEYS.some((k) => params.get(k));
  const val = (k: keyof Filters) => params.get(k) ?? "";

  return (
    <div
      className={clsx(
        "shrink-0 border-b border-border bg-surface px-6 py-3 transition-opacity",
        pending && "opacity-70",
      )}
    >
      <div className="flex flex-wrap items-center gap-2" role="search" aria-label="Filter records">
        <label className="relative w-full max-w-64">
          <span className="sr-only">Search everything</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={q}
            data-active={Boolean(val("q"))}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, any field"
            className={clsx(textClass, "w-full pl-9 pr-3")}
          />
        </label>

        <select
          aria-label="List"
          value={val("list")}
          data-active={Boolean(val("list"))}
          onChange={(e) => update("list", e.target.value)}
          className={selectClass}
        >
          <option value="">All lists</option>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} ({l.contactCount.toLocaleString("en-US")})
            </option>
          ))}
        </select>

        <select
          aria-label="Tag"
          value={val("tag")}
          data-active={Boolean(val("tag"))}
          onChange={(e) => update("tag", e.target.value)}
          className={selectClass}
        >
          <option value="">All tags</option>
          {tags.map((t) => (
            <option key={t.tag} value={t.tag}>
              {t.tag} ({t.count})
            </option>
          ))}
        </select>

        <input
          type="text"
          aria-label="Job title contains"
          value={title}
          data-active={Boolean(val("title"))}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Job title contains"
          className={clsx(textClass, "w-36 px-3")}
        />
        <input
          type="text"
          aria-label="Location contains"
          value={location}
          data-active={Boolean(val("location"))}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Location contains"
          className={clsx(textClass, "w-36 px-3")}
        />

        <select
          aria-label="Date added"
          value={val("added")}
          data-active={Boolean(val("added"))}
          onChange={(e) => update("added", e.target.value)}
          className={selectClass}
        >
          <option value="">Added: any time</option>
          <option value="week">Added this week</option>
          <option value="month">Added this month</option>
        </select>

        {companyId && (
          <span className="inline-flex items-center gap-1 rounded-md border border-accent bg-accent-soft px-2.5 py-1.5 text-sm font-semibold text-accent-dark">
            Company: {companyName.id === companyId ? companyName.name : "..."}
            <button
              type="button"
              onClick={() => update("company", "")}
              aria-label="Remove company filter"
              className="rounded p-0.5 hover:bg-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        )}

        {active && (
          <button
            type="button"
            onClick={clearAll}
            className="flex items-center gap-1 rounded-md px-2 py-2 text-sm font-semibold text-accent hover:bg-accent-soft"
          >
            <X className="h-4 w-4" aria-hidden />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
