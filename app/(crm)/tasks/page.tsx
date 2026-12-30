import { Suspense } from "react";
import { connection } from "next/server";
import { NewTaskButton, TaskList } from "@/components/record-actions";
import { Card, PageHeader } from "@/components/ui";
import { listTasks } from "@/lib/db/records";
import { parseFilters, type SearchParams } from "@/lib/filters";
import { addDays, localDate } from "@/lib/format";
import type { Task } from "@/lib/types";

async function TasksView({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const tasks = listTasks(parseFilters(await searchParams));
  const today = localDate();
  const weekEnd = addDays(today, 7);

  const open = tasks.filter((t) => !t.done);
  const groups: { title: string; tasks: Task[]; empty: string }[] = [
    { title: "Overdue", tasks: open.filter((t) => t.dueDate < today), empty: "Nothing overdue." },
    { title: "Today", tasks: open.filter((t) => t.dueDate === today), empty: "Nothing due today." },
    {
      title: "Next 7 days",
      tasks: open.filter((t) => t.dueDate > today && t.dueDate <= weekEnd),
      empty: "Nothing in the next 7 days.",
    },
    { title: "Later", tasks: open.filter((t) => t.dueDate > weekEnd), empty: "Nothing scheduled later." },
  ];
  const done = tasks.filter((t) => t.done).slice(0, 50);

  return (
    <>
      <PageHeader
        title="Tasks"
        count={`${open.length} open`}
        description="Follow-ups with your contacts. Tick one off when it's done."
        actions={<NewTaskButton />}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.title} title={`${g.title} (${g.tasks.length})`} className={g.title === "Overdue" && g.tasks.length ? "border-red-300" : undefined}>
            <TaskList tasks={g.tasks} today={today} empty={g.empty} />
          </Card>
        ))}
        <Card title={`Done (${done.length})`} className="lg:col-span-2">
          <TaskList tasks={done} today={today} empty="Completed follow-ups show here." />
        </Card>
      </div>
    </>
  );
}

export default function TasksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<p className="text-[15px] text-muted">Loading tasks...</p>}>
      <TasksView searchParams={searchParams} />
    </Suspense>
  );
}
