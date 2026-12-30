import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { migrate } from "./migrations";

export type Param = SQLInputValue;
export type Row = Record<string, unknown>;

// One connection per server process, kept on globalThis so dev hot reloads reuse it.
const store = globalThis as unknown as { __crmDb?: DatabaseSync };

/** Where the database file lives. Override with CRM_DB_PATH (":memory:" in tests). */
export function dbPath(): string {
  return process.env.CRM_DB_PATH || path.join(process.cwd(), "data", "crm.db");
}

export function db(): DatabaseSync {
  if (!store.__crmDb) {
    const file = dbPath();
    if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
    const conn = new DatabaseSync(file);
    conn.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    migrate(conn);
    store.__crmDb = conn;
  }
  return store.__crmDb;
}

/** Tests only: drop the connection so the next db() call starts a fresh database. */
export function resetDb(): void {
  store.__crmDb?.close();
  store.__crmDb = undefined;
}

export const all = <T = Row>(sql: string, ...params: Param[]) =>
  db().prepare(sql).all(...params) as T[];

export const get = <T = Row>(sql: string, ...params: Param[]) =>
  db().prepare(sql).get(...params) as T | undefined;

export const run = (sql: string, ...params: Param[]) => db().prepare(sql).run(...params);

let depth = 0;

/** Run fn in a transaction (nested calls join the outer one). */
export function tx<T>(fn: () => T): T {
  if (depth > 0) return fn();
  const conn = db();
  conn.exec("BEGIN IMMEDIATE");
  depth++;
  try {
    const result = fn();
    conn.exec("COMMIT");
    return result;
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  } finally {
    depth--;
  }
}

export const newId = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

/** "" -> NULL for optional text columns. */
export const orNull = (s: string): string | null => (s ? s : null);

/** NULL -> "" when reading optional text columns. */
export const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

export function parseExtra(v: unknown): Record<string, string> {
  if (typeof v !== "string" || !v) return {};
  try {
    const parsed: unknown = JSON.parse(v);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(parsed)) if (val !== null && val !== "") out[k] = String(val);
    return out;
  } catch {
    return {};
  }
}

/** Escape a user string for LIKE ... ESCAPE '\'. */
export const likeParam = (s: string) => `%${s.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
