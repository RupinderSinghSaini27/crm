"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { AlertTriangle, CheckCircle2, FileUp } from "lucide-react";
import { clsx } from "clsx";
import { finishImportAction, importBatchAction, startImportAction } from "@/app/actions/settings";
import { importTargets } from "@/lib/fields";
import { autoMap } from "@/lib/import/normalize";
import type { CustomField, Entity } from "@/lib/types";
import { Button, ErrorNote, Field, inputClass, td, th } from "./ui";

const BATCH = 250;
const MAX_ROWS = 200_000;

type Step = "upload" | "map" | "preview" | "importing" | "done";

interface Parsed {
  fileName: string;
  headers: string[];
  rows: string[][];
}

interface Outcome {
  created: number;
  updated: number;
  skipped: { row: number; reason: string }[];
  listId: string;
  failedBatches: number;
}

function StepDots({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "upload", label: "Upload" },
    { key: "map", label: "Match columns" },
    { key: "preview", label: "Check" },
    { key: "done", label: "Import" },
  ];
  const order = ["upload", "map", "preview", "importing", "done"];
  const at = order.indexOf(step);
  return (
    <ol className="mb-6 flex flex-wrap items-center gap-2 text-sm font-semibold">
      {steps.map((s, i) => {
        const idx = order.indexOf(s.key);
        const state = at > idx || (s.key === "done" && step === "done") ? "done" : at === idx || (s.key === "done" && step === "importing") ? "now" : "next";
        return (
          <li key={s.key} className="flex items-center gap-2">
            <span
              className={clsx(
                "flex h-7 w-7 items-center justify-center rounded-full text-xs",
                state === "done" && "bg-success text-white",
                state === "now" && "bg-accent text-white",
                state === "next" && "bg-surface-alt text-muted ring-1 ring-border",
              )}
            >
              {i + 1}
            </span>
            <span className={state === "next" ? "text-muted" : ""}>{s.label}</span>
            {i < steps.length - 1 && <span className="mx-1 h-px w-8 bg-border" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

export function ImportWizard({
  initialEntity,
  fields,
  lists,
}: {
  initialEntity: Entity;
  fields: CustomField[];
  lists: { id: string; name: string }[];
}) {
  const [step, setStep] = useState<Step>("upload");
  const [entity, setEntity] = useState<Entity>(initialEntity);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [listName, setListName] = useState("");
  const [mapping, setMapping] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const entityFields = useMemo(() => fields.filter((f) => f.entity === entity), [fields, entity]);
  const targets = importTargets(entity);
  const targetLabel = (m: string) => {
    const [kind, ...rest] = m.split(":");
    const key = rest.join(":");
    if (kind === "core") return targets.find((t) => t.key === key)?.label ?? key;
    if (kind === "custom") return entityFields.find((f) => f.key === key)?.label ?? key;
    if (kind === "new") return `${key} (new field)`;
    return "";
  };

  function onFile(file: File | undefined) {
    setError("");
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setError("Choose a .csv file. In Clay: Actions > Export > Download CSV.");
      return;
    }
    Papa.parse<string[]>(file, {
      skipEmptyLines: "greedy",
      complete: (res) => {
        const data = res.data;
        if (data.length < 2) {
          setError("This file has no data rows under the header row.");
          return;
        }
        const headers = data[0].map((h, i) => (i === 0 ? h.replace(/^﻿/, "") : h).trim() || `Column ${i + 1}`);
        if (headers.length > 300) {
          setError("This file has more than 300 columns. Remove some columns in Clay and export again.");
          return;
        }
        const rows = data.slice(1);
        if (rows.length > MAX_ROWS) {
          setError(`This file has ${rows.length.toLocaleString("en-US")} rows. Split it into files of up to ${MAX_ROWS.toLocaleString("en-US")} rows.`);
          return;
        }
        setParsed({ fileName: file.name, headers, rows });
        setListName(file.name.replace(/\.(csv|txt)$/i, "").slice(0, 120));
        setMapping(autoMap(headers, entity, fields));
        setStep("map");
      },
      error: () => setError("This file could not be read as CSV."),
    });
  }

  const sample = (col: number) => {
    if (!parsed) return "";
    for (const r of parsed.rows.slice(0, 50)) if (r[col]?.trim()) return r[col].trim();
    return "";
  };

  const mapped = new Set(mapping);
  const hasIdentity =
    entity === "contact"
      ? ["core:fullName", "core:firstName", "core:email", "core:linkedinUrl"].some((k) => mapped.has(k))
      : ["core:name", "core:domain", "core:website"].some((k) => mapped.has(k));
  const newFields = mapping.filter((m) => m.startsWith("new:")).length;
  const importedCols = mapping.filter((m) => m !== "skip").length;

  // A core field can only be picked once; picking it again moves it.
  const setTarget = (col: number, value: string) =>
    setMapping((m) =>
      m.map((cur, i) => {
        if (i === col) return value;
        if (value.startsWith("core:") && cur === value) return parsed ? `new:${parsed.headers[i]}` : "skip";
        return cur;
      }),
    );

  async function runImport() {
    if (!parsed) return;
    setStep("importing");
    setProgress(0);
    const started = await startImportAction({
      fileName: parsed.fileName,
      entity,
      listName: entity === "contact" ? listName : "",
      mapping,
    });
    if (!started.ok) {
      setError(Object.values(started.errors)[0] ?? "The import could not start.");
      setStep("preview");
      return;
    }
    const total: Outcome = { created: 0, updated: 0, skipped: [], listId: started.listId, failedBatches: 0 };
    const width = parsed.headers.length;
    for (let i = 0; i < parsed.rows.length; i += BATCH) {
      const rows = parsed.rows.slice(i, i + BATCH).map((r) => {
        const out = r.slice(0, width).map((c) => (c ?? "").slice(0, 20000));
        while (out.length < width) out.push("");
        return out;
      });
      const res = await importBatchAction({
        importId: started.importId,
        entity,
        mapping: started.mapping,
        rows,
        firstRow: i + 2,
      });
      if (res.ok) {
        total.created += res.created;
        total.updated += res.updated;
        total.skipped.push(...res.skipped);
      } else {
        total.failedBatches++;
        rows.forEach((_, j) => total.skipped.push({ row: i + 2 + j, reason: "Batch failed to save" }));
      }
      setProgress(Math.min(parsed.rows.length, i + BATCH));
    }
    await finishImportAction();
    setOutcome(total);
    setStep("done");
  }

  function downloadSkipped() {
    if (!parsed || !outcome) return;
    const byRow = new Map(outcome.skipped.map((s) => [s.row, s.reason]));
    const data = parsed.rows
      .map((r, i) => ({ r, reason: byRow.get(i + 2) }))
      .filter((x) => x.reason)
      .map((x) => [...x.r, x.reason ?? ""]);
    const csv = Papa.unparse({ fields: [...parsed.headers, "Skip reason"], data });
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `skipped-${parsed.fileName}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    setParsed(null);
    setMapping([]);
    setOutcome(null);
    setError("");
    setStep("upload");
  }

  return (
    <div className="max-w-5xl">
      <StepDots step={step} />

      {step === "upload" && (
        <div className="space-y-5 rounded-lg border border-border bg-surface p-6 shadow-sm">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">What is in this file?</legend>
            <div className="flex flex-wrap gap-3">
              {(["contact", "company"] as const).map((e) => (
                <label
                  key={e}
                  className={clsx(
                    "flex cursor-pointer items-center gap-2 rounded-md border px-4 py-3 text-[15px] font-semibold",
                    entity === e ? "border-accent bg-accent-soft text-accent-dark" : "border-border",
                  )}
                >
                  <input type="radio" name="entity" checked={entity === e} onChange={() => setEntity(e)} className="accent-[var(--accent)]" />
                  {e === "contact" ? "People (contacts)" : "Companies"}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-surface-alt px-6 py-12 text-center hover:border-accent">
            <FileUp className="h-8 w-8 text-accent" aria-hidden />
            <span className="text-base font-bold">Choose a CSV file</span>
            <span className="text-sm text-muted">Export it from Clay with Actions &gt; Export &gt; Download CSV. Any number of columns.</span>
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
      )}

      {step === "map" && parsed && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
            <p className="text-[15px]">
              <strong>{parsed.fileName}</strong>: {parsed.rows.length.toLocaleString("en-US")} rows, {parsed.headers.length} columns.
              Each column has been matched to a field. Unknown columns become <strong>new custom fields</strong>, so nothing is lost.
            </p>
            {entity === "contact" && (
              <div className="mt-4 max-w-md">
                <Field label="Add everyone in this file to the list" hint="Pick an existing list or type a new name. Leave empty for no list.">
                  <input value={listName} onChange={(e) => setListName(e.target.value)} list="import-lists" className={inputClass} />
                  <datalist id="import-lists">
                    {lists.map((l) => (
                      <option key={l.id} value={l.name} />
                    ))}
                  </datalist>
                </Field>
              </div>
            )}
          </div>

          {!hasIdentity && (
            <p className="flex items-center gap-2 rounded-md border border-amber-200 bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              {entity === "contact"
                ? "Match at least one of: Full name, First name, Email or LinkedIn URL. Rows without any are skipped."
                : "Match the Company name, Domain or Website column. Rows without any are skipped."}
            </p>
          )}

          <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className={th}>Column in your file</th>
                  <th className={th}>Example value</th>
                  <th className={th}>Save it as</th>
                </tr>
              </thead>
              <tbody>
                {parsed.headers.map((h, i) => (
                  <tr key={i} className={mapping[i] === "skip" ? "bg-surface-alt text-muted" : ""}>
                    <td className={clsx(td, "font-semibold")}>{h}</td>
                    <td className={clsx(td, "max-w-[280px] truncate text-muted")} title={sample(i)}>
                      {sample(i) || <em>empty</em>}
                    </td>
                    <td className={td}>
                      <select
                        aria-label={`Save column ${h} as`}
                        value={mapping[i]}
                        onChange={(e) => setTarget(i, e.target.value)}
                        className={clsx(inputClass, "py-1.5 text-sm")}
                      >
                        <optgroup label="Standard fields">
                          {targets.map((t) => (
                            <option key={t.key} value={`core:${t.key}`}>
                              {t.label}
                            </option>
                          ))}
                        </optgroup>
                        {entityFields.length > 0 && (
                          <optgroup label="Your custom fields">
                            {entityFields.map((f) => (
                              <option key={f.key} value={`custom:${f.key}`}>
                                {f.label}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Other">
                          <option value={`new:${h}`}>New custom field: {h}</option>
                          <option value="skip">Don&apos;t import</option>
                        </optgroup>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between">
            <Button variant="secondary" onClick={reset}>
              Choose another file
            </Button>
            <Button onClick={() => setStep("preview")} disabled={importedCols === 0}>
              Next: check
            </Button>
          </div>
        </div>
      )}

      {step === "preview" && parsed && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-surface p-4 text-[15px] shadow-sm">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>{parsed.rows.length.toLocaleString("en-US")}</strong> rows will be imported as{" "}
                {entity === "contact" ? "contacts" : "companies"}, with <strong>{importedCols}</strong> columns.
              </li>
              {entity === "contact" && listName.trim() && (
                <li>
                  Everyone is added to the list <strong>{listName.trim()}</strong>.
                </li>
              )}
              {newFields > 0 && (
                <li>
                  <strong>{newFields}</strong> new custom field{newFields === 1 ? "" : "s"} will be created.
                </li>
              )}
              <li>
                People or companies already saved are <strong>updated, not duplicated</strong>
                {entity === "contact" ? " (matched by email, then LinkedIn URL, then name + company)" : " (matched by domain, then name)"}.
                Empty cells never erase existing data.
              </li>
            </ul>
          </div>
          <p className="text-sm font-semibold">The first 5 rows as they will be saved:</p>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
            <table className="w-full text-left">
              <thead>
                <tr>
                  {mapping.map((m, i) => (m === "skip" ? null : <th key={i} className={th}>{targetLabel(m)}</th>))}
                </tr>
              </thead>
              <tbody>
                {parsed.rows.slice(0, 5).map((r, ri) => (
                  <tr key={ri}>
                    {mapping.map((m, i) =>
                      m === "skip" ? null : (
                        <td key={i} className={clsx(td, "max-w-[220px] truncate")} title={r[i]}>
                          {r[i]}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="flex justify-between">
            <Button variant="secondary" onClick={() => setStep("map")}>
              Back
            </Button>
            <Button onClick={runImport}>Import {parsed.rows.length.toLocaleString("en-US")} rows</Button>
          </div>
        </div>
      )}

      {step === "importing" && parsed && (
        <div className="rounded-lg border border-border bg-surface p-6 shadow-sm" aria-live="polite">
          <p className="mb-3 text-[15px] font-semibold">
            Importing... {progress.toLocaleString("en-US")} of {parsed.rows.length.toLocaleString("en-US")} rows
          </p>
          <div className="h-3 overflow-hidden rounded-full bg-surface-alt" role="progressbar" aria-valuemin={0} aria-valuemax={parsed.rows.length} aria-valuenow={progress}>
            <div className="h-full bg-accent transition-all" style={{ width: `${(progress / parsed.rows.length) * 100}%` }} />
          </div>
          <p className="mt-3 text-sm text-muted">Keep this tab open until it finishes.</p>
        </div>
      )}

      {step === "done" && outcome && parsed && (
        <div className="space-y-4 rounded-lg border border-border bg-surface p-6 shadow-sm" aria-live="polite">
          <p className="flex items-center gap-2 text-lg font-bold">
            <CheckCircle2 className="h-6 w-6 text-success" aria-hidden /> Import finished
          </p>
          <dl className="grid max-w-xl grid-cols-3 gap-3">
            {[
              ["Added", outcome.created, "text-success"],
              ["Updated", outcome.updated, "text-accent"],
              ["Skipped", outcome.skipped.length, outcome.skipped.length ? "text-warning" : "text-muted"],
            ].map(([label, n, color]) => (
              <div key={label as string} className="rounded-md border border-border p-3">
                <dt className="text-xs font-bold uppercase tracking-wide text-muted">{label}</dt>
                <dd className={clsx("text-2xl font-bold", color as string)}>{(n as number).toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>
          {outcome.failedBatches > 0 && (
            <ErrorNote>{outcome.failedBatches} batch(es) could not be saved. Download the skipped rows and import them again.</ErrorNote>
          )}
          <div className="flex flex-wrap gap-2">
            {entity === "contact" ? (
              <Link href={outcome.listId ? `/contacts?list=${outcome.listId}` : "/contacts"} className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark">
                View {outcome.listId ? "this list" : "contacts"}
              </Link>
            ) : (
              <Link href="/companies" className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark">
                View companies
              </Link>
            )}
            {outcome.skipped.length > 0 && (
              <Button variant="secondary" onClick={downloadSkipped}>
                Download skipped rows
              </Button>
            )}
            <Button variant="secondary" onClick={reset}>
              Import another file
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
