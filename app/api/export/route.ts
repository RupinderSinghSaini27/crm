import type { NextRequest } from "next/server";
import { companiesCsv, contactsCsv } from "@/lib/csv";
import { companiesByIds, exportCompanies } from "@/lib/db/companies";
import { exportContacts } from "@/lib/db/contacts";
import { listFields } from "@/lib/db/custom-fields";
import { parseFilters } from "@/lib/filters";
import { localDate } from "@/lib/format";
import { entitySchema, idsSchema } from "@/lib/schemas";
import type { Entity } from "@/lib/types";

// CSV download of the current filtered set (GET) or of selected rows (POST from the table).

function csvResponse(entity: Entity, body: string, label: string) {
  const name = `${entity === "contact" ? "contacts" : "companies"}${label ? `-${label}` : ""}-${localDate()}.csv`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: NextRequest) {
  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const entity = entitySchema.safeParse(sp.entity);
  if (!entity.success) return new Response("Unknown export type", { status: 400 });
  const filters = parseFilters(sp);

  if (entity.data === "contact") {
    return csvResponse("contact", contactsCsv(exportContacts({ filters }), listFields("contact")), "filtered");
  }
  return csvResponse("company", companiesCsv(exportCompanies(filters), listFields("company")), "filtered");
}

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const entity = entitySchema.safeParse(form.get("entity"));
  const ids = idsSchema.safeParse(form.getAll("id").filter((v) => typeof v === "string"));
  if (!entity.success || !ids.success) return new Response("Nothing selected", { status: 400 });

  if (entity.data === "contact") {
    return csvResponse("contact", contactsCsv(exportContacts({ ids: ids.data }), listFields("contact")), "selected");
  }
  return csvResponse("company", companiesCsv(companiesByIds(ids.data), listFields("company")), "selected");
}
