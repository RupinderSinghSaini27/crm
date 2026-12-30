"use server";

import { getCompany } from "@/lib/db/companies";
import { idSchema } from "@/lib/schemas";

// Read-only lookups used by client components.

/** Name for the "Company: ..." chip in the filter bar. */
export async function companyNameAction(companyId: unknown): Promise<string> {
  const id = idSchema.safeParse(companyId);
  return id.success ? (getCompany(id.data)?.name ?? "") : "";
}
