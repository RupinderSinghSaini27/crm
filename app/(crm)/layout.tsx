import { Suspense } from "react";
import { connection } from "next/server";
import { FilterBar } from "@/components/filter-bar";
import { Sidebar, SidebarFrame } from "@/components/sidebar";
import { listLists, listTags } from "@/lib/db/lists";

async function FilterBarLoader() {
  await connection();
  const lists = listLists().map((l) => ({ id: l.id, name: l.name, contactCount: l.contactCount }));
  return <FilterBar lists={lists} tags={listTags()} />;
}

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen">
      <Suspense fallback={<SidebarFrame />}>
        <Sidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={null}>
          <FilterBarLoader />
        </Suspense>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
