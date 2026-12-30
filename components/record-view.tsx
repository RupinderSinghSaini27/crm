import type { ReactNode } from "react";
import type { CustomField, Extra } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { Property } from "./ui";

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  const safe = /^(https?:|mailto:)/i.test(href) ? href : `https://${href}`;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-accent hover:underline">
      {children}
    </a>
  );
}

function Value({ field, value }: { field: CustomField; value: string }) {
  if (field.type === "url") return <ExternalLink href={value}>{value.replace(/^https?:\/\/(www\.)?/, "")}</ExternalLink>;
  if (field.type === "email") return <ExternalLink href={`mailto:${value}`}>{value}</ExternalLink>;
  if (field.type === "date" && /^\d{4}-\d{2}-\d{2}/.test(value)) return <>{formatDate(value)}</>;
  return <span className="whitespace-pre-wrap">{value}</span>;
}

/** Filled custom fields first; empty ones are listed in one line so the card stays short. */
export function CustomValues({ fields, extra }: { fields: CustomField[]; extra: Extra }) {
  if (fields.length === 0) {
    return <p className="text-[15px] text-muted">No custom fields yet. They are created when you import a CSV, or in Settings.</p>;
  }
  const filled = fields.filter((f) => extra[f.key]);
  const empty = fields.filter((f) => !extra[f.key]);
  return (
    <div>
      {filled.length > 0 ? (
        <dl className="grid gap-4">
          {filled.map((f) => (
            <Property key={f.key} label={f.label}>
              <Value field={f} value={extra[f.key]} />
            </Property>
          ))}
        </dl>
      ) : (
        <p className="text-[15px] text-muted">No custom values for this record.</p>
      )}
      {empty.length > 0 && (
        <p className="mt-4 border-t border-border-soft pt-3 text-sm text-muted">
          Empty: {empty.map((f) => f.label).join(", ")}
        </p>
      )}
    </div>
  );
}
