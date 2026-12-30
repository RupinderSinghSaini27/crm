import { Suspense } from "react";
import { connection } from "next/server";
import { Download, Upload } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { NewCompanyButton } from "@/components/record-actions";
import { EmptyState, LinkButton, PageHeader, Pagination } from "@/components/ui";
import { listCompanies } from "@/lib/db/companies";
import { get } from "@/lib/db/client";
import { listFields, visibleColumns } from "@/lib/db/custom-fields";
import { allColumns } from "@/lib/fields";
import { filterQuery, hasFilters, parseFilters, parseTableParams, type SearchParams } from "@/lib/filters";
import { companyRow } from "@/lib/table-cells";

const PAGE_SIZE = 50;

async function CompaniesView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const { page, sort, dir } = parseTableParams(sp);
  const fields = listFields("company");
  const { rows, total, order } = listCompanies({ filters, sort, dir, page, pageSize: PAGE_SIZE });
  const exportHref = `/api/export${filterQuery(filters, { entity: "company" })}`;

  const header = (
    <PageHeader
      title="Companies"
      count={`${total.toLocaleString("en-US")} ${total === 1 ? "company" : "companies"}`}
      description="Companies are created automatically when you import contacts, and linked to their people."
      actions={
        <>
          <LinkButton href="/import?entity=company">
            <Upload className="h-4 w-4" aria-hidden /> Import CSV
          </LinkButton>
          {total > 0 && (
            <a href={exportHref} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-4 py-2 text-sm font-semibold hover:bg-surface-alt">
              <Download className="h-4 w-4" aria-hidden /> Export CSV
            </a>
          )}
          <NewCompanyButton fields={fields} />
        </>
      }
    />
  );

  if (total === 0) {
    const any = Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM companies")?.n ?? 0) > 0;
    return (
      <>
        {header}
        {hasFilters(filters) || any ? (
          <EmptyState title="No companies match these filters">Try a different search, or clear the filters.</EmptyState>
        ) : (
          <EmptyState title="No companies yet">Import contacts or companies from a Clay CSV to fill this in.</EmptyState>
        )}
      </>
    );
  }

  return (
    <>
      {header}
      <DataTable
        entity="company"
        columns={allColumns("company", fields)}
        visible={visibleColumns("company")}
        rows={rows.map((k) => companyRow(k, fields))}
        sort={{ key: order.key, dir: order.dir }}
      />
      <Pagination
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        hrefFor={(p) => `/companies${filterQuery(filters, { sort: order.key, dir: order.dir, page: String(p) })}`}
      />
    </>
  );
}

export default function CompaniesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<p className="text-[15px] text-muted">Loading companies...</p>}>
      <CompaniesView searchParams={searchParams} />
    </Suspense>
  );
}
