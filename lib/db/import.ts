import "server-only";
import { importTargets } from "../fields";
import {
  clean,
  companyDomainFromEmail,
  completeName,
  domainFrom,
  normEmail,
  normHeader,
  normLinkedin,
} from "../import/normalize";
import type { Entity, ImportRecord } from "../types";
import { all, get, newId, nowIso, run, str, tx } from "./client";
import { upsertCompany } from "./companies";
import {
  contactIdByEmail,
  contactIdByLinkedin,
  contactIdByNameAndCompany,
  insertContact,
  mergeContact,
} from "./contacts";
import { createField, listFields } from "./custom-fields";
import { addContactsToList, addTag, getOrCreateList } from "./lists";
import { addActivity } from "./records";

/**
 * Turn the wizard's mapping into stored targets: "new:<label>" creates a custom field,
 * unknown or invalid targets become "skip". Returns one target per CSV column.
 */
export function resolveMapping(entity: Entity, mapping: string[]): string[] {
  const core = new Set(importTargets(entity).map((t) => t.key));
  const fields = listFields(entity);
  const existing = new Set(fields.map((f) => f.key));
  // A "new" field whose name matches an existing field reuses it instead of duplicating it.
  const byLabel = new Map(fields.map((f) => [normHeader(f.label), f.key]));
  const usedCore = new Set<string>();
  return mapping.map((m) => {
    const [kind, ...rest] = m.split(":");
    const value = rest.join(":");
    if (kind === "core" && core.has(value) && !usedCore.has(value)) {
      usedCore.add(value);
      return m;
    }
    if (kind === "custom" && existing.has(value)) return m;
    if (kind === "new" && value.trim()) {
      const reuse = byLabel.get(normHeader(value));
      if (reuse) return `custom:${reuse}`;
      const field = createField(entity, value.trim());
      existing.add(field.key);
      byLabel.set(normHeader(field.label), field.key);
      return `custom:${field.key}`;
    }
    return "skip";
  });
}

export function startImport(opts: {
  fileName: string;
  entity: Entity;
  listName: string;
  mapping: string[];
}): { importId: string; listId: string; mapping: string[] } {
  return tx(() => {
    const mapping = resolveMapping(opts.entity, opts.mapping);
    const listId = opts.entity === "contact" && opts.listName.trim() ? getOrCreateList(opts.listName) : "";
    const importId = newId();
    run(
      "INSERT INTO imports (id, file_name, entity, list_id, created_at) VALUES (?, ?, ?, ?, ?)",
      importId, opts.fileName.slice(0, 200), opts.entity, listId || null, nowIso(),
    );
    return { importId, listId, mapping };
  });
}

export interface BatchResult {
  created: number;
  updated: number;
  skipped: { row: number; reason: string }[];
}

/** Values by target for one CSV row. The first non-empty cell wins for a core target. */
function readRow(row: string[], mapping: string[]) {
  const core: Record<string, string> = {};
  const extra: Record<string, string> = {};
  mapping.forEach((target, i) => {
    const cell = clean(row[i]).slice(0, 5000);
    if (!cell || target === "skip") return;
    const [kind, key] = [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)];
    if (kind === "core" && !core[key]) core[key] = cell;
    if (kind === "custom") extra[key] = cell;
  });
  return { core, extra };
}

/**
 * Import one batch of rows in a single transaction. `firstRow` is the 1-based CSV row number
 * of rows[0] (for skip reasons). Mapping must come from startImport.
 */
export function importBatch(opts: {
  importId: string;
  entity: Entity;
  mapping: string[];
  rows: string[][];
  firstRow: number;
}): BatchResult {
  const imp = get<{ file_name: string; list_id: string | null }>(
    "SELECT file_name, list_id FROM imports WHERE id = ?",
    opts.importId,
  );
  if (!imp) throw new Error("Import not found");
  const listId = str(imp.list_id);
  const result: BatchResult = { created: 0, updated: 0, skipped: [] };

  // Only targets that exist are written; anything else in the mapping is ignored.
  const coreTargets = new Set(importTargets(opts.entity).map((t) => t.key));
  const custom = new Set(listFields(opts.entity).map((f) => f.key));
  const mapping = opts.mapping.map((m) => {
    const key = m.slice(m.indexOf(":") + 1);
    if (m.startsWith("core:") && coreTargets.has(key)) return m;
    if (m.startsWith("custom:") && custom.has(key)) return m;
    return "skip";
  });

  tx(() => {
    opts.rows.forEach((row, i) => {
      const rowNo = opts.firstRow + i;
      const { core, extra } = readRow(row, mapping);
      if (opts.entity === "company") importCompanyRow(core, extra, rowNo, result);
      else importContactRow(core, extra, rowNo, result, listId, str(imp.file_name));
    });
    run(
      "UPDATE imports SET created = created + ?, updated = updated + ?, skipped = skipped + ? WHERE id = ?",
      result.created, result.updated, result.skipped.length, opts.importId,
    );
  });
  return result;
}

function importCompanyRow(
  core: Record<string, string>,
  extra: Record<string, string>,
  rowNo: number,
  result: BatchResult,
) {
  const domain = domainFrom(core.domain) || domainFrom(core.website);
  if (!core.name && !domain) {
    result.skipped.push({ row: rowNo, reason: "No company name or domain" });
    return;
  }
  const res = upsertCompany({
    name: core.name ?? "",
    domain,
    website: core.website ?? "",
    linkedinUrl: normLinkedin(core.linkedinUrl),
    industry: core.industry ?? "",
    employees: core.employees ?? "",
    location: core.location ?? "",
    description: core.description ?? "",
    extra,
  });
  if (!res) result.skipped.push({ row: rowNo, reason: "No company name or domain" });
  else if (res.created) result.created++;
  else result.updated++;
}

function importContactRow(
  core: Record<string, string>,
  extra: Record<string, string>,
  rowNo: number,
  result: BatchResult,
  listId: string,
  fileName: string,
) {
  const email = normEmail(core.email);
  const linkedinUrl = normLinkedin(core.linkedinUrl);
  const names = completeName(core.fullName ?? "", core.firstName ?? "", core.lastName ?? "");
  if (!names.fullName && !email && !linkedinUrl) {
    result.skipped.push({ row: rowNo, reason: "No name, email or LinkedIn URL" });
    return;
  }
  // Stand-in name for a new person with no name; never used to overwrite a real one.
  const fallbackName = email || linkedinUrl.split("/").pop() || "Unknown";

  // Link or create the company from its domain, website or work email.
  const domain =
    domainFrom(core.companyDomain) || domainFrom(core.companyWebsite) || companyDomainFromEmail(email);
  const company = upsertCompany({
    name: core.companyName ?? "",
    domain,
    website: core.companyWebsite ?? "",
    linkedinUrl: normLinkedin(core.companyLinkedinUrl),
    industry: core.companyIndustry ?? "",
    employees: core.companyEmployees ?? "",
    location: core.companyLocation ?? "",
  });
  const companyId = company?.id ?? "";

  const values = {
    firstName: names.firstName,
    lastName: names.lastName,
    fullName: names.fullName,
    email,
    phone: core.phone ?? "",
    linkedinUrl,
    title: core.title ?? "",
    location: core.location ?? "",
    companyId,
    extra,
  };

  const existing =
    contactIdByEmail(email) ??
    contactIdByLinkedin(linkedinUrl) ??
    contactIdByNameAndCompany(names.fullName, companyId);

  let id: string;
  if (existing) {
    mergeContact(existing, values);
    id = existing;
    result.updated++;
    addActivity({ type: "import", body: `Updated from import "${fileName}"`, contactId: id });
  } else {
    id = insertContact({ ...values, fullName: names.fullName || fallbackName });
    result.created++;
    addActivity({ type: "import", body: `Imported from "${fileName}"`, contactId: id });
  }
  if (listId) addContactsToList([id], listId);
  for (const tag of (core.tags ?? "").split(/[,;]/)) addTag([id], tag);
}

export function recentImports(limit = 5): ImportRecord[] {
  return all(
    `SELECT i.*, l.name AS list_name FROM imports i LEFT JOIN lists l ON l.id = i.list_id
     ORDER BY i.created_at DESC LIMIT ?`,
    limit,
  ).map((r) => ({
    id: str(r.id),
    fileName: str(r.file_name),
    entity: str(r.entity) as Entity,
    listId: str(r.list_id),
    listName: str(r.list_name),
    created: Number(r.created),
    updated: Number(r.updated),
    skipped: Number(r.skipped),
    createdAt: str(r.created_at),
  }));
}
