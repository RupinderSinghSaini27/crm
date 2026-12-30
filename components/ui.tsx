import Link from "next/link";
import { clsx } from "clsx";
import type { ReactNode } from "react";

// Shared presentational pieces. No hooks here, so both server and client components can use them.

export function PageHeader({
  title,
  description,
  count,
  actions,
}: {
  title: string;
  description?: string;
  count?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {title}
          {count && <span className="ml-3 align-middle text-sm font-medium text-muted">{count}</span>}
        </h1>
        {description && <p className="mt-1 text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type Variant = "primary" | "secondary" | "danger" | "ghost";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-dark border border-accent",
  secondary: "border border-border bg-surface text-foreground hover:bg-surface-alt",
  danger: "border border-danger bg-danger text-white hover:bg-red-800",
  ghost: "text-accent hover:bg-accent-soft border border-transparent",
};

export const buttonClass = (variant: Variant = "primary", size: "sm" | "md" = "md") =>
  clsx(
    "inline-flex items-center justify-center gap-1.5 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    size === "sm" ? "px-2.5 py-1 text-sm" : "px-4 py-2 text-sm",
    variants[variant],
  );

export function Button({
  children,
  variant = "primary",
  size = "md",
  type = "button",
  ...rest
}: {
  children: ReactNode;
  variant?: Variant;
  size?: "sm" | "md";
  type?: "button" | "submit";
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type">) {
  return (
    <button type={type} className={buttonClass(variant, size)} {...rest}>
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  variant = "secondary",
  size = "md",
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
  size?: "sm" | "md";
}) {
  return (
    <Link href={href} className={buttonClass(variant, size)}>
      {children}
    </Link>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mt-2 text-[15px] text-muted">{children}</div>}
    </div>
  );
}

export const th =
  "whitespace-nowrap border-b border-border bg-surface-alt px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-muted";
export const td = "border-b border-border-soft px-3 py-2.5 align-top text-[15px]";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-alt text-slate-800 ring-border",
  accent: "bg-accent-soft text-accent-dark ring-blue-200",
  success: "bg-success-soft text-success ring-green-200",
  warning: "bg-warning-soft text-warning ring-amber-200",
  danger: "bg-danger-soft text-danger ring-red-200",
};

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={clsx(
        "inline-flex max-w-full items-center gap-1 truncate whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Card({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface shadow-sm", className)}>
      <header className="flex items-center justify-between gap-2 border-b border-border-soft px-4 py-3">
        <h2 className="text-base font-bold">{title}</h2>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-bold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-[15px]">{children || <span className="text-muted">-</span>}</dd>
    </div>
  );
}

export const inputClass =
  "w-full rounded-md border border-border bg-surface px-3 py-2 text-[15px] text-foreground outline-none placeholder:text-slate-500 focus:border-accent focus:ring-2 focus:ring-accent/25 aria-[invalid=true]:border-danger";

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1 block text-sm font-medium text-danger">
          {error}
        </span>
      )}
    </label>
  );
}

export function Pagination({
  page,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="mt-3 flex items-center justify-between text-sm" aria-label="Pages">
      <span className="text-muted">
        Showing {from.toLocaleString("en-US")} to {to.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
      </span>
      <div className="flex items-center gap-2">
        {page > 1 ? <LinkButton href={hrefFor(page - 1)} size="sm">Previous</LinkButton> : null}
        <span className="font-medium">
          Page {page} of {pages}
        </span>
        {page < pages ? <LinkButton href={hrefFor(page + 1)} size="sm">Next</LinkButton> : null}
      </div>
    </nav>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
      {children}
    </p>
  );
}
