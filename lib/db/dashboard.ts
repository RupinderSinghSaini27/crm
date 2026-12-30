import "server-only";
import { periodStart, type Filters } from "../filters";
import { localDate, addDays } from "../format";
import { all, get, str, type Param } from "./client";
import { companyWhere, contactWhere, taskWhere } from "./filters";
import { recentImports } from "./import";

const count = (sql: string, params: Param[]) => Number(get<{ n: number }>(sql, ...params)?.n ?? 0);

/** Everything the dashboard shows, for the current filter. */
export function dashboardStats(filters: Filters, now = new Date()) {
  const cw = contactWhere(filters, now);
  const kw = companyWhere(filters, now);
  const tw = taskWhere(filters, now);
  const fromContacts = "FROM contacts c LEFT JOIN companies co ON co.id = c.company_id";
  const weekStart = periodStart("week", now);
  const today = localDate(now);
  const weekAhead = addDays(today, 7);

  const totalContacts = count(`SELECT COUNT(*) AS n ${fromContacts} WHERE ${cw.sql}`, cw.params);
  const totalCompanies = count(`SELECT COUNT(*) AS n FROM companies k WHERE ${kw.sql}`, kw.params);
  const contactsThisWeek = count(
    `SELECT COUNT(*) AS n ${fromContacts} WHERE ${cw.sql} AND c.created_at >= ?`,
    [...cw.params, weekStart],
  );
  const companiesThisWeek = count(
    `SELECT COUNT(*) AS n FROM companies k WHERE ${kw.sql} AND k.created_at >= ?`,
    [...kw.params, weekStart],
  );
  const followUpsDue = count(
    `SELECT COUNT(*) AS n FROM tasks t WHERE ${tw.sql} AND t.done = 0 AND t.due_date <= ?`,
    [...tw.params, today],
  );

  const biggestLists = all<{ id: string; name: string; n: number }>(
    `SELECT l.id, l.name, COUNT(c.id) AS n
     FROM lists l
     JOIN contact_lists cl ON cl.list_id = l.id
     JOIN contacts c ON c.id = cl.contact_id
     LEFT JOIN companies co ON co.id = c.company_id
     WHERE ${cw.sql}
     GROUP BY l.id ORDER BY n DESC, l.name LIMIT 5`,
    ...cw.params,
  ).map((r) => ({ id: r.id, name: r.name, count: Number(r.n) }));

  const upcoming = all(
    `SELECT t.id, t.title, t.due_date, t.priority, t.contact_id, c.full_name AS contact_name
     FROM tasks t LEFT JOIN contacts c ON c.id = t.contact_id
     WHERE ${tw.sql} AND t.done = 0 AND t.due_date <= ?
     ORDER BY t.due_date, t.created_at LIMIT 10`,
    ...tw.params, weekAhead,
  ).map((r) => ({
    id: str(r.id),
    title: str(r.title),
    dueDate: str(r.due_date),
    priority: str(r.priority),
    contactId: str(r.contact_id),
    contactName: str(r.contact_name),
  }));

  return {
    totalContacts,
    totalCompanies,
    contactsThisWeek,
    companiesThisWeek,
    followUpsDue,
    biggestLists,
    upcoming,
    today,
    imports: recentImports(5),
  };
}
