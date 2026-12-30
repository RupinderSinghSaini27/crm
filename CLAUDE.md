# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Purpose
Connections: a personal CRM for contacts and companies from any source. The user exports lists from
lead tools (Clay, Apollo, LinkedIn) or spreadsheets as CSV, imports them here, then searches, filters
and exports them again. Single user, runs only on this computer,
no login. Tabs: Dashboard, Contacts, Companies, Pipeline,
Tasks, Import CSV, Settings. High-contrast theme with a deep blue accent.

## Commands
- `npm run dev`: dev server on http://127.0.0.1:3000 (local only, on purpose)
- `npm run build`: production build (also typechecks). `npm start` runs it on 127.0.0.1.
- `npm run lint`: ESLint
- `npm test` or `npx vitest run path/to/file.test.ts`: tests (in-memory database)
- `E2E_DB_PATH=<file> npx vitest run lib/db/clay-import.test.ts`: leaves a 270-contact test
  database in that file; start the app with `CRM_DB_PATH=<file>` to click around it.

Windows: do not put `&` in this folder's path (breaks `npm run`). `next build` may stop once with a
Next.js security-upgrade notice; re-running continues.

## Stack and gotchas
- Next.js 16 (App Router, Cache Components on), React 19, Tailwind v4, Zod 4, node:sqlite
  (built into Node 24, no driver package), papaparse, dnd-kit, lucide-react.
- This Next.js has breaking changes. Read the guide in `node_modules/next/dist/docs/` first.
  Middleware is `proxy.ts`. Server action options live under `experimental.serverActions`.
- node:sqlite is synchronous: every server component that reads the database must
  `await connection()` first and sit inside `<Suspense>`. Pages follow this pattern.
- Theme tokens are in `app/globals.css` (`accent`, `accent-dark`, `accent-soft`, `success`,
  `warning`, `danger`, `muted`, `border`, `surface`, `surface-alt`, `nav`). Use them, not hex.

## Architecture
- Data: `data/crm.db` (gitignored; override with `CRM_DB_PATH`). `lib/db/client.ts` opens one
  connection (WAL, foreign keys) and runs `lib/db/migrations.ts` (numbered steps tracked by
  `PRAGMA user_version`; add steps, never edit shipped ones). All `lib/db/*` files are server-only.
- Custom fields: definitions in `custom_fields`, values in each row's `extra` JSON column keyed by
  field key (`[a-z0-9_]` only, made by `fieldKeyFrom`). Table columns use `x:<key>` for them.
- Filters live in the URL (`?q=&list=&tag=&company=&title=&location=&added=`).
  `lib/filters.ts` parses them; `lib/db/filters.ts` is the only place they become SQL
  (`contactWhere`, `companyWhere`, `dealWhere`, `taskWhere`). Do not add per-page filter logic.
- Writes: Server Actions in `app/actions/*.ts` validate with Zod (`lib/schemas.ts`), call
  `lib/db/*`, then `refresh()`. Every exported function there is a public endpoint: export only
  actions, keep helpers unexported.
- Import: the wizard (`components/import-wizard.tsx`) parses CSV in the browser, auto-maps headers
  (`autoMap` in `lib/import/normalize.ts`), then `startImport` + `importBatch` (250 rows per
  batch, one transaction each) in `lib/db/import.ts`. Dedupe: email, then LinkedIn URL, then
  full name + company; companies by domain, then name. Non-empty values overwrite; empty cells
  never erase. A stand-in name is only used when creating a contact.
- Export: `app/api/export` (GET = current filter, POST = selected ids). Cells are guarded against
  spreadsheet formula injection in `lib/csv.ts`. Backup: `app/api/backup` (`VACUUM INTO`).
- UI: `components/ui.tsx` (buttons, cards, fields), `data-table.tsx` (generic table, column
  picker, bulk actions; rows are built server-side by `lib/table-cells.ts`), `forms.tsx`,
  `record-actions.tsx` (client islands on detail pages), `filter-bar.tsx`, `sidebar.tsx`.

## Rules
- Local-only by design: keep `-H 127.0.0.1` in the scripts and the Host check in `proxy.ts`.
  If other people ever need access, that means moving to an online database (Supabase) and adding
  authentication first; do not just open the port.
- Validate all input with Zod; SQL only with `?` parameters; dynamic identifiers only from allow-lists.
- Never commit `data/`, `*.db` or `.env*` (except `.env.example`).
- Before calling a phase done: `npm run lint`, `npm test` and `npm run build` pass; run the
  applicable `secure.md` checks.
- Follow `planning_phase.md` for new features. Don't create or overwrite workflows without asking.
- Destructive deletes (`Remove-Item -Recurse`, `rm -rf`) need explicit user confirmation.
