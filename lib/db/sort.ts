import "server-only";
import type { CustomField } from "../types";
import type { Param } from "./client";
import { jsonPath } from "./custom-fields";

export interface Order {
  sql: string;
  params: Param[];
  key: string;
  dir: "asc" | "desc";
}

/**
 * ORDER BY for a table. `core` maps allowed column keys to SQL expressions; custom
 * fields ("x:<key>") sort on their JSON value. Unknown keys fall back to the default.
 * Empty values always sort last.
 */
export function orderBy(
  key: string,
  dir: "asc" | "desc",
  core: Record<string, string>,
  fields: CustomField[],
  extraCol: string,
  fallback: { key: string; dir: "asc" | "desc" },
  idCol: string,
): Order {
  let expr: string | undefined = core[key];
  let params: Param[] = [];
  if (!expr && key.startsWith("x:")) {
    const field = fields.find((f) => `x:${f.key}` === key);
    if (field) {
      expr = field.type === "number"
        ? `CAST(json_extract(${extraCol}, ?) AS REAL)`
        : `json_extract(${extraCol}, ?) COLLATE NOCASE`;
      params = [jsonPath(field.key)];
    }
  }
  if (!expr) {
    return orderBy(fallback.key, fallback.dir, core, fields, extraCol, fallback, idCol);
  }
  const d = dir === "asc" ? "ASC" : "DESC";
  const bare = expr.replace(/ COLLATE NOCASE$/, "");
  return {
    sql: `ORDER BY (${bare} IS NULL OR ${bare} = '') ASC, ${expr} ${d}, ${idCol} ASC`,
    params: [...params, ...params, ...params],
    key,
    dir,
  };
}
