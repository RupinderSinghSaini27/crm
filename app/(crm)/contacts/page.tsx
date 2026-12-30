import { Suspense } from "react";
import { connection } from "next/server";
import { Download, Upload } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { NewContactButton } from "@/components/record-actions";
import { EmptyState, LinkButton, PageHeader, Pagination } from "@/components/ui";
import { listContacts, countContacts } from "@/lib/db/contacts";
import { listFields, visibleColumns } from "@/lib/db/custom-fields";
import { listLists } from "@/lib/db/lists";
import { allColumns } from "@/lib/fields";
import { filterQuery, hasFilters, parseFilters, parseTableParams, type SearchParams } from "@/lib/filters";
import { contactRow } from "@/lib/table-cells";

const PAGE_SIZE = 50;

async function ContactsView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const { page, sort, dir } = parseTableParams(sp);
  const fields = listFields("contact");
  const { rows, total, order } = listContacts({ filters, sort, dir, page, pageSize: PAGE_SIZE });
  const exportHref = `/api/export${filterQuery(filters, { entity: "contact" })}`;
  const sortParams = { sort: order.key, dir: order.dir };

  const header = (
    <PageHeader
      title="Contacts"
      count={`${total.toLocaleString("en-US")} ${total === 1 ? "person" : "people"}`}
      description="Everyone you've imported or added by hand."
      actions={
        <>
          <LinkButton href="/import?entity=contact">
            <Upload className="h-4 w-4" aria-hidden /> Import CSV
          </LinkButton>
          {total > 0 && (
            <a href={exportHref} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-4 py-2 text-sm font-semibold hover:bg-surface-alt">
              <Download className="h-4 w-4" aria-hidden /> Export CSV
            </a>
          )}
          <NewContactButton fields={fields} />
        </>
      }
    />
  );

  if (total === 0) {
    return (
      <>
        {header}
        {hasFilters(filters) || countContacts() > 0 ? (
          <EmptyState title="No contacts match these filters">Try a different search, or clear the filters.</EmptyState>
        ) : (
          <EmptyState title="No contacts yet">
            Export a CSV from any tool or spreadsheet and bring it in with <strong>Import CSV</strong>, or add someone with{" "}
            <strong>New contact</strong>.
          </EmptyState>
        )}
      </>
    );
  }

  return (
    <>
      {header}
      <DataTable
        entity="contact"
        columns={allColumns("contact", fields)}
        visible={visibleColumns("contact")}
        rows={rows.map((c) => contactRow(c, fields))}
        sort={{ key: order.key, dir: order.dir }}
        lists={listLists().map((l) => ({ id: l.id, name: l.name }))}
      />
      <Pagination
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        hrefFor={(p) => `/contacts${filterQuery(filters, { ...sortParams, page: String(p) })}`}
      />
    </>
  );
}

export default function ContactsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<p className="text-[15px] text-muted">Loading contacts...</p>}>
      <ContactsView searchParams={searchParams} />
    </Suspense>
  );
}
