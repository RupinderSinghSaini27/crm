import type { DatabaseSync } from "node:sqlite";

// Each step runs once, in order. The database's user_version records how many have run.
// Never edit a step that has shipped: add a new one.
const STEPS: string[] = [
  `
  CREATE TABLE companies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    domain TEXT,
    website TEXT,
    linkedin_url TEXT,
    industry TEXT,
    employees TEXT,
    location TEXT,
    description TEXT,
    extra TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX companies_domain ON companies(domain) WHERE domain IS NOT NULL;
  CREATE INDEX companies_name ON companies(name COLLATE NOCASE);
  CREATE INDEX companies_created ON companies(created_at);

  CREATE TABLE contacts (
    id TEXT PRIMARY KEY,
    first_name TEXT,
    last_name TEXT,
    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    linkedin_url TEXT,
    title TEXT,
    location TEXT,
    company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    extra TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX contacts_email ON contacts(email) WHERE email IS NOT NULL;
  CREATE UNIQUE INDEX contacts_linkedin ON contacts(linkedin_url) WHERE linkedin_url IS NOT NULL;
  CREATE INDEX contacts_company ON contacts(company_id);
  CREATE INDEX contacts_created ON contacts(created_at);
  CREATE INDEX contacts_name ON contacts(full_name COLLATE NOCASE);

  CREATE TABLE custom_fields (
    id TEXT PRIMARY KEY,
    entity TEXT NOT NULL CHECK (entity IN ('contact', 'company')),
    key TEXT NOT NULL,
    label TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'text',
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE (entity, key)
  );

  CREATE TABLE lists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE contact_lists (
    contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    added_at TEXT NOT NULL,
    PRIMARY KEY (contact_id, list_id)
  );
  CREATE INDEX contact_lists_list ON contact_lists(list_id);

  CREATE TABLE contact_tags (
    contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    tag TEXT NOT NULL COLLATE NOCASE,
    PRIMARY KEY (contact_id, tag)
  );
  CREATE INDEX contact_tags_tag ON contact_tags(tag);

  CREATE TABLE deals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    stage TEXT NOT NULL,
    value REAL NOT NULL DEFAULT 0,
    company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    close_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX deals_contact ON deals(contact_id);
  CREATE INDEX deals_company ON deals(company_id);

  CREATE TABLE tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    due_date TEXT NOT NULL,
    priority TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    contact_id TEXT REFERENCES contacts(id) ON DELETE CASCADE,
    deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX tasks_due ON tasks(done, due_date);
  CREATE INDEX tasks_contact ON tasks(contact_id);

  CREATE TABLE activities (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    contact_id TEXT REFERENCES contacts(id) ON DELETE CASCADE,
    company_id TEXT REFERENCES companies(id) ON DELETE CASCADE
  );
  CREATE INDEX activities_contact ON activities(contact_id);
  CREATE INDEX activities_company ON activities(company_id);

  CREATE TABLE imports (
    id TEXT PRIMARY KEY,
    file_name TEXT NOT NULL,
    entity TEXT NOT NULL,
    list_id TEXT REFERENCES lists(id) ON DELETE SET NULL,
    created INTEGER NOT NULL DEFAULT 0,
    updated INTEGER NOT NULL DEFAULT 0,
    skipped INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
];

export function migrate(db: DatabaseSync): void {
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let v = row.user_version; v < STEPS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(STEPS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}
