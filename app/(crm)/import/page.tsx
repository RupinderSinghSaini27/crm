import { Suspense } from "react";
import { connection } from "next/server";
import { ImportWizard } from "@/components/import-wizard";
import { PageHeader } from "@/components/ui";
import { listFields } from "@/lib/db/custom-fields";
import { listLists } from "@/lib/db/lists";
import type { SearchParams } from "@/lib/filters";

async function ImportView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const sp = await searchParams;
  return (
    <ImportWizard
      initialEntity={sp.entity === "company" ? "company" : "contact"}
      fields={listFields()}
      lists={listLists().map((l) => ({ id: l.id, name: l.name }))}
    />
  );
}

export default function ImportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <>
      <PageHeader
        title="Import CSV"
        description="Bring in contacts from any tool or spreadsheet. People already saved are updated, not duplicated."
      />
      <Suspense fallback={<p className="text-[15px] text-muted">Loading...</p>}>
        <ImportView searchParams={searchParams} />
      </Suspense>
    </>
  );
}
