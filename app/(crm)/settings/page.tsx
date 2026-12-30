import { Suspense } from "react";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { FieldsManager, ListsManager } from "@/components/settings-panels";
import { Card, PageHeader } from "@/components/ui";
import { dbPath } from "@/lib/db/client";
import { listFields } from "@/lib/db/custom-fields";
import { listLists } from "@/lib/db/lists";

async function SettingsView() {
  await connection();
  return (
    <div className="grid max-w-6xl gap-5 lg:grid-cols-2">
      <Card title="Contact fields">
        <FieldsManager entity="contact" fields={listFields("contact")} />
      </Card>
      <Card title="Company fields">
        <FieldsManager entity="company" fields={listFields("company")} />
      </Card>
      <div id="lists">
        <Card title="Lists">
          <ListsManager lists={listLists()} />
        </Card>
      </div>
      <Card title="Backup">
        <p className="text-[15px]">
          All your data is in one file on this computer:
          <code className="mt-1 block break-all rounded bg-surface-alt px-2 py-1 font-mono text-sm">{dbPath()}</code>
        </p>
        <p className="mt-3 text-[15px] text-muted">
          Download a backup copy now and then, and keep it somewhere safe (another drive or cloud storage). To restore,
          stop the app and put the backup file in place of the one above.
        </p>
        <a
          href="/api/backup"
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
        >
          <Download className="h-4 w-4" aria-hidden /> Download backup
        </a>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Custom fields, lists and backups." />
      <Suspense fallback={<p className="text-[15px] text-muted">Loading...</p>}>
        <SettingsView />
      </Suspense>
    </>
  );
}
