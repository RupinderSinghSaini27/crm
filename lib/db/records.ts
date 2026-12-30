import "server-only";
import type { Filters } from "../filters";
import type { Activity, ActivityType, Deal, Priority, Stage, Task } from "../types";
import { all, get, newId, nowIso, orNull, run, str } from "./client";
import { dealWhere, taskWhere } from "./filters";

// Activities, deals and tasks.

export function addActivity(a: {
  type: ActivityType;
  body: string;
  contactId?: string;
  companyId?: string;
}): void {
  run(
    "INSERT INTO activities (id, type, body, created_at, contact_id, company_id) VALUES (?, ?, ?, ?, ?, ?)",
    newId(), a.type, a.body, nowIso(), orNull(a.contactId ?? ""), orNull(a.companyId ?? ""),
  );
}

export function activitiesFor(sel: { contactId: string } | { companyId: string }): Activity[] {
  const rows =
    "contactId" in sel
      ? all("SELECT * FROM activities WHERE contact_id = ? ORDER BY created_at DESC LIMIT 200", sel.contactId)
      : all(
          `SELECT * FROM activities WHERE company_id = ?
             OR contact_id IN (SELECT id FROM contacts WHERE company_id = ?)
           ORDER BY created_at DESC LIMIT 200`,
          sel.companyId, sel.companyId,
        );
  return rows.map((r) => ({
    id: str(r.id),
    type: str(r.type) as ActivityType,
    body: str(r.body),
    createdAt: str(r.created_at),
    contactId: str(r.contact_id),
    companyId: str(r.company_id),
  }));
}

// Deals

const DEAL_SELECT = `
  SELECT d.*, c.full_name AS contact_name, co.name AS company_name
  FROM deals d
  LEFT JOIN contacts c ON c.id = d.contact_id
  LEFT JOIN companies co ON co.id = d.company_id`;

function toDeal(r: Record<string, unknown>): Deal {
  return {
    id: str(r.id),
    name: str(r.name),
    stage: str(r.stage) as Stage,
    value: Number(r.value ?? 0),
    companyId: str(r.company_id),
    companyName: str(r.company_name),
    contactId: str(r.contact_id),
    contactName: str(r.contact_name),
    closeDate: str(r.close_date),
    createdAt: str(r.created_at),
  };
}

export function listDeals(filters: Filters): Deal[] {
  const w = dealWhere(filters);
  return all(`${DEAL_SELECT} WHERE ${w.sql} ORDER BY d.close_date IS NULL, d.close_date, d.created_at`, ...w.params)
    .map(toDeal);
}

export function dealsFor(sel: { contactId: string } | { companyId: string }): Deal[] {
  return "contactId" in sel
    ? all(`${DEAL_SELECT} WHERE d.contact_id = ? ORDER BY d.created_at DESC`, sel.contactId).map(toDeal)
    : all(`${DEAL_SELECT} WHERE d.company_id = ? ORDER BY d.created_at DESC`, sel.companyId).map(toDeal);
}

export function getDeal(id: string): Deal | undefined {
  const r = get(`${DEAL_SELECT} WHERE d.id = ?`, id);
  return r ? toDeal(r) : undefined;
}

export interface DealValues {
  name: string;
  stage: Stage;
  value: number;
  companyId: string;
  contactId: string;
  closeDate: string;
}

export function saveDeal(id: string | null, v: DealValues): string {
  const now = nowIso();
  if (id) {
    run(
      `UPDATE deals SET name = ?, stage = ?, value = ?, company_id = ?, contact_id = ?, close_date = ?,
         updated_at = ? WHERE id = ?`,
      v.name, v.stage, v.value, orNull(v.companyId), orNull(v.contactId), orNull(v.closeDate), now, id,
    );
    return id;
  }
  const newDealId = newId();
  run(
    `INSERT INTO deals (id, name, stage, value, company_id, contact_id, close_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newDealId, v.name, v.stage, v.value, orNull(v.companyId), orNull(v.contactId), orNull(v.closeDate), now, now,
  );
  return newDealId;
}

export function moveDeal(id: string, stage: Stage): Deal | undefined {
  const deal = getDeal(id);
  if (!deal || deal.stage === stage) return deal;
  run("UPDATE deals SET stage = ?, updated_at = ? WHERE id = ?", stage, nowIso(), id);
  addActivity({
    type: "stage_change",
    body: `Deal "${deal.name}" moved from ${deal.stage} to ${stage}`,
    contactId: deal.contactId,
    companyId: deal.contactId ? undefined : deal.companyId,
  });
  return { ...deal, stage };
}

export function deleteDeal(id: string): void {
  run("DELETE FROM deals WHERE id = ?", id);
}

// Tasks

const TASK_SELECT = `
  SELECT t.*, c.full_name AS contact_name, d.name AS deal_name
  FROM tasks t
  LEFT JOIN contacts c ON c.id = t.contact_id
  LEFT JOIN deals d ON d.id = t.deal_id`;

function toTask(r: Record<string, unknown>): Task {
  return {
    id: str(r.id),
    title: str(r.title),
    dueDate: str(r.due_date),
    priority: str(r.priority) as Priority,
    done: Number(r.done) === 1,
    contactId: str(r.contact_id),
    contactName: str(r.contact_name),
    dealId: str(r.deal_id),
    dealName: str(r.deal_name),
    createdAt: str(r.created_at),
  };
}

export function listTasks(filters: Filters): Task[] {
  const w = taskWhere(filters);
  return all(`${TASK_SELECT} WHERE ${w.sql} ORDER BY t.done, t.due_date, t.created_at`, ...w.params).map(toTask);
}

export function tasksFor(sel: { contactId: string } | { companyId: string }): Task[] {
  return "contactId" in sel
    ? all(`${TASK_SELECT} WHERE t.contact_id = ? ORDER BY t.done, t.due_date`, sel.contactId).map(toTask)
    : all(
        `${TASK_SELECT} WHERE t.contact_id IN (SELECT id FROM contacts WHERE company_id = ?)
         ORDER BY t.done, t.due_date`,
        sel.companyId,
      ).map(toTask);
}

export interface TaskValues {
  title: string;
  dueDate: string;
  priority: Priority;
  contactId: string;
  dealId: string;
}

export function saveTask(id: string | null, v: TaskValues): string {
  if (id) {
    run(
      "UPDATE tasks SET title = ?, due_date = ?, priority = ?, contact_id = ?, deal_id = ? WHERE id = ?",
      v.title, v.dueDate, v.priority, orNull(v.contactId), orNull(v.dealId), id,
    );
    return id;
  }
  const taskId = newId();
  run(
    `INSERT INTO tasks (id, title, due_date, priority, done, contact_id, deal_id, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
    taskId, v.title, v.dueDate, v.priority, orNull(v.contactId), orNull(v.dealId), nowIso(),
  );
  return taskId;
}

export function setTaskDone(id: string, done: boolean): void {
  run("UPDATE tasks SET done = ? WHERE id = ?", done ? 1 : 0, id);
}

export function deleteTask(id: string): void {
  run("DELETE FROM tasks WHERE id = ?", id);
}
