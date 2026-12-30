# Connections

A CRM for storing, organizing and working your contacts and companies from any source, in one place.

## Why I built it

My contacts were scattered across lead-generation tools, LinkedIn exports, event lists and old spreadsheets. The same people showed up in several files, and there was no easy way to search across them, keep notes or track deals. Connections brings every source into one deduplicated database that I can search, segment and work from, and it runs on my own computer, so the data never goes to a third-party server.

## What it does

- **Import from any source**: upload a CSV from any tool or spreadsheet. The wizard parses it in the browser, matches common column names to fields automatically, and imports in batches of 250 rows (one transaction per batch).
- **Smart dedupe**: matches contacts by email, then LinkedIn URL, then full name plus company, and companies by domain, then name. New values update a record; empty cells never erase existing data.
- **Custom fields**: any column that isn't a built-in field can become a custom field that you can show, filter and export.
- **Search and filters**: free-text search plus filters by list, tag, company, title, location and date added. Filters live in the URL, so any view can be bookmarked.
- **Contacts and companies tables**: pick which columns to show, select rows, then add them to lists, tag, delete or export in bulk.
- **Pipeline**: a drag-and-drop deal board.
- **Tasks and activity timeline**: follow-ups and a log of activity for each contact and company.
- **CSV export and backup**: export the current filter or the selected rows (cells are protected against spreadsheet formula injection), and download a full database backup.
- **Local by design**: the server listens only on `127.0.0.1` and rejects requests from other hosts (protection against DNS rebinding).

## How AI is used

- **Built with Claude Code**: I planned and built the app with Claude Code (Anthropic's Claude models), working as the product owner. I set the requirements, approved a written plan for each phase, and reviewed the results. Claude Code wrote the code, tests and migrations, guided by the project rules in [`CLAUDE.md`](CLAUDE.md), a planning checklist ([`planning_phase.md`](planning_phase.md)) and a security checklist ([`secure.md`](secure.md)).
- **Works with AI-enriched data**: lists enriched by AI prospecting tools import as they are. Extra columns such as AI-written company summaries become custom fields, so nothing is lost.
- **No AI at runtime**: the app makes no model calls and needs no API keys. Search, dedupe and filtering are plain, deterministic code.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions, Cache Components) and React 19
- TypeScript, with [Zod 4](https://zod.dev) validating every input
- SQLite through Node's built-in `node:sqlite` (no database driver to install), with numbered migrations
- Tailwind CSS v4, lucide-react icons, dnd-kit for drag and drop
- PapaParse for parsing CSV in the browser
- Vitest for tests, ESLint for linting

## Screenshots

All names, companies and emails below are fictional demo data.

| Dashboard | Contacts (filtered by tag) |
| --- | --- |
| ![Dashboard](screenshots/dashboard.png) | ![Contacts table with filters](screenshots/contacts.png) |

**Pipeline**

![Pipeline board](screenshots/pipeline.png)

| Import wizard: column matching | Contact detail |
| --- | --- |
| ![CSV import wizard: column mapping](screenshots/import-mapping.png) | ![Contact detail with timeline](screenshots/contact-detail.png) |

**Settings: custom fields, lists and backup**

<img src="screenshots/settings.png" alt="Custom fields, lists and backup in Settings" width="49%">

## How to run it locally

You need **Node.js 24 or newer**, which includes `node:sqlite`.

1. Clone the repository:
   ```bash
   git clone https://github.com/RupinderSinghSaini27/crm.git
   cd crm
   ```
2. Install the dependencies:
   ```bash
   npm install
   ```
3. Optional: copy `.env.example` to `.env.local` to store the database somewhere else. By default it is created at `./data/crm.db` the first time the app runs. No API keys are needed.
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open http://127.0.0.1:3000 and go to **Import CSV** to load your first CSV.

To try it with sample data, create a test database of 270 fictional contacts and point the app at it:

```bash
E2E_DB_PATH=./data/demo.db npx vitest run lib/db/clay-import.test.ts
CRM_DB_PATH=./data/demo.db npm run dev
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Runs the test suite against an in-memory database |
| `npm run lint` | Runs ESLint |
| `npm run build` | Creates a production build (also type-checks) |
| `npm start` | Serves the production build on 127.0.0.1 |

> On Windows, don't put `&` in the folder path, because it breaks `npm run`.

## What I'd build next

- **Direct integrations**: pull contacts straight from lead-generation tools, Google Sheets and email through their APIs instead of exporting CSVs by hand.
- **AI assistant on the data**: ask questions in plain English ("founders in fintech I haven't contacted in 30 days"), turned into the existing URL filters.
- **AI enrichment on demand**: fill gaps or summarize a company from a contact's page with Claude.
- **Saved views and duplicate review**: name and pin filter combinations, and review near-duplicate matches before merging.
- **Multi-user mode**: move to a hosted database (such as Supabase) with authentication, so a small team can share one database.

## Author

**Rupinder Singh Saini**: [linkedin.com/in/byrupinder](https://linkedin.com/in/byrupinder)

## License

[MIT](LICENSE)
