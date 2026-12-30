import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Building2, CalendarClock, Contact, Sparkles, Upload, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { Card, LinkButton, PageHeader, Pill } from "@/components/ui";
import { dashboardStats } from "@/lib/db/dashboard";
import { filterQuery, parseFilters, type SearchParams } from "@/lib/filters";
import { formatDate, formatDateTime } from "@/lib/format";

function Tile({
  label,
  value,
  sub,
  href,
  icon: Icon,
  alert,
}: {
  label: string;
  value: number;
  sub?: string;
  href: string;
  icon: LucideIcon;
  alert?: boolean;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "group rounded-lg border bg-surface p-4 shadow-sm transition-colors hover:border-accent",
        alert ? "border-red-300" : "border-border",
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold uppercase tracking-wide text-muted">{label}</span>
        <Icon className={clsx("h-5 w-5", alert ? "text-danger" : "text-accent")} aria-hidden />
      </div>
      <div className={clsx("mt-2 text-3xl font-bold tabular-nums", alert && "text-danger")}>
        {value.toLocaleString("en-US")}
      </div>
      {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
    </Link>
  );
}

async function DashboardView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const filters = parseFilters(await searchParams);
  const s = dashboardStats(filters);
  const q = filterQuery(filters);
  const withQ = (path: string, extra: Record<string, string> = {}) => `${path}${filterQuery(filters, extra)}`;
  const maxList = Math.max(1, ...s.biggestLists.map((l) => l.count));

  if (s.totalContacts === 0 && s.totalCompanies === 0 && !q) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center shadow-sm">
        <h2 className="text-xl font-bold">Your contact database is empty</h2>
        <p className="mx-auto mt-2 max-w-xl text-[15px] text-muted">
          Export a CSV from any tool or spreadsheet and import it here. Every column is kept, people are linked to their
          companies, and importing the same person twice updates them instead of creating a duplicate.
        </p>
        <div className="mt-5 flex justify-center">
          <LinkButton href="/import" variant="primary">
            <Upload className="h-4 w-4" aria-hidden /> Import your first CSV
          </LinkButton>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Contacts" value={s.totalContacts} href={withQ("/contacts")} icon={Contact} />
        <Tile label="Companies" value={s.totalCompanies} href={withQ("/companies")} icon={Building2} />
        <Tile
          label="Added this week"
          value={s.contactsThisWeek}
          sub={`contacts, plus ${s.companiesThisWeek.toLocaleString("en-US")} companies (since Monday)`}
          href={`/contacts${filterQuery({ ...filters, added: "week" })}`}
          icon={Sparkles}
        />
        <Tile
          label="Follow-ups due"
          value={s.followUpsDue}
          sub="overdue or due today"
          href={withQ("/tasks")}
          icon={CalendarClock}
          alert={s.followUpsDue > 0}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Biggest lists" action={<Link href="/settings#lists" className="text-sm font-semibold text-accent hover:underline">Manage lists</Link>}>
          {s.biggestLists.length === 0 ? (
            <p className="text-[15px] text-muted">No lists yet. Each CSV import can create one.</p>
          ) : (
            <ul className="space-y-3">
              {s.biggestLists.map((l) => (
                <li key={l.id}>
                  <Link href={`/contacts${filterQuery({ ...filters, list: l.id })}`} className="group block">
                    <div className="mb-1 flex items-center justify-between text-[15px]">
                      <span className="font-semibold group-hover:text-accent group-hover:underline">{l.name}</span>
                      <span className="font-bold tabular-nums">{l.count.toLocaleString("en-US")}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-surface-alt">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${(l.count / maxList) * 100}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Follow-ups: overdue and next 7 days" action={<Link href={withQ("/tasks")} className="text-sm font-semibold text-accent hover:underline">All tasks</Link>}>
          {s.upcoming.length === 0 ? (
            <p className="text-[15px] text-muted">Nothing due. Add follow-ups from a contact&apos;s page.</p>
          ) : (
            <ul className="divide-y divide-border-soft">
              {s.upcoming.map((t) => {
                const late = t.dueDate < s.today;
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold">{t.title}</p>
                      {t.contactId && (
                        <Link href={`/contacts/${t.contactId}`} className="text-sm font-medium text-accent hover:underline">
                          {t.contactName}
                        </Link>
                      )}
                    </div>
                    <Pill tone={late ? "danger" : t.dueDate === s.today ? "warning" : "neutral"}>
                      {late ? `Overdue · ${formatDate(t.dueDate)}` : t.dueDate === s.today ? "Today" : formatDate(t.dueDate)}
                    </Pill>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Recent imports" action={<LinkButton href="/import" size="sm">Import CSV</LinkButton>}>
        {s.imports.length === 0 ? (
          <p className="text-[15px] text-muted">No imports yet.</p>
        ) : (
          <ul className="divide-y divide-border-soft">
            {s.imports.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[15px]">
                <div>
                  <span className="font-semibold">{i.fileName}</span>
                  <span className="text-muted">
                    {" "}· {i.entity === "contact" ? "contacts" : "companies"} · {formatDateTime(i.createdAt)}
                  </span>
                  {i.listName && (
                    <>
                      {" "}·{" "}
                      <Link href={`/contacts?list=${i.listId}`} className="font-medium text-accent hover:underline">
                        {i.listName}
                      </Link>
                    </>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <Pill tone="success">{i.created} added</Pill>
                  <Pill tone="accent">{i.updated} updated</Pill>
                  {i.skipped > 0 && <Pill tone="warning">{i.skipped} skipped</Pill>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <>
      <PageHeader title="Dashboard" description="Your contact database at a glance. The filters above apply here too." />
      <Suspense fallback={<p className="text-[15px] text-muted">Loading...</p>}>
        <DashboardView searchParams={searchParams} />
      </Suspense>
    </>
  );
}
