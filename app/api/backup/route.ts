import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { db } from "@/lib/db/client";
import { localDate } from "@/lib/format";

// Downloads a consistent copy of the whole database (safe while the app is running).
export async function GET() {
  const file = path.join(tmpdir(), `connections-backup-${crypto.randomUUID()}.db`);
  try {
    db().prepare("VACUUM INTO ?").run(file);
    const bytes = await readFile(file);
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/vnd.sqlite3",
        "Content-Disposition": `attachment; filename="connections-backup-${localDate()}.db"`,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    await rm(file, { force: true });
  }
}
