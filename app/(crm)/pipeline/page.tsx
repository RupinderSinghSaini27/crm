import { Suspense } from "react";
import { connection } from "next/server";
import { PipelineBoard } from "@/components/pipeline-board";
import { NewDealButton } from "@/components/record-actions";
import { PageHeader } from "@/components/ui";
import { listDeals } from "@/lib/db/records";
import { parseFilters, type SearchParams } from "@/lib/filters";
import { formatMoney } from "@/lib/format";

async function PipelineView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const deals = listDeals(parseFilters(await searchParams));
  const open = deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  const openValue = open.reduce((sum, d) => sum + d.value, 0);
  return (
    <>
      <PageHeader
        title="Pipeline"
        count={`${open.length} open ${open.length === 1 ? "deal" : "deals"}, ${formatMoney(openValue)}`}
        description="Drag a card to change its stage. Click a card to edit it."
        actions={<NewDealButton />}
      />
      <PipelineBoard deals={deals} />
    </>
  );
}

export default function PipelinePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<p className="text-[15px] text-muted">Loading pipeline...</p>}>
      <PipelineView searchParams={searchParams} />
    </Suspense>
  );
}
