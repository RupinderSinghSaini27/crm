"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { clsx } from "clsx";
import { moveDealAction } from "@/app/actions/records";
import { formatDate, formatMoney } from "@/lib/format";
import { STAGES, type Deal, type Stage } from "@/lib/types";
import { DealForm } from "./forms";

const stageAccent: Record<Stage, string> = {
  "New lead": "border-t-slate-500",
  Qualified: "border-t-sky-600",
  "Discovery call": "border-t-blue-700",
  "Proposal sent": "border-t-indigo-700",
  Negotiation: "border-t-violet-700",
  Won: "border-t-green-700",
  Lost: "border-t-slate-400",
};

function DealCard({ deal, onOpen }: { deal: Deal; onOpen: (deal: Deal) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: deal.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => onOpen(deal)}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={clsx(
        "cursor-grab rounded-md border border-border bg-surface p-3 shadow-sm active:cursor-grabbing",
        isDragging && "relative z-10 shadow-lg ring-2 ring-accent/50",
      )}
    >
      <div className="text-[15px] font-bold leading-snug">{deal.name}</div>
      <div className="mt-0.5 text-sm text-muted">
        {[deal.contactName, deal.companyName].filter(Boolean).join(" · ")}
      </div>
      <div className="mt-2.5 flex items-center justify-between">
        <span className={clsx("text-[15px] font-bold", deal.stage === "Won" ? "text-success" : "text-accent")}>
          {formatMoney(deal.value)}
        </span>
        {deal.closeDate && <span className="text-sm text-muted">{formatDate(deal.closeDate)}</span>}
      </div>
    </div>
  );
}

function Column({ stage, deals, onOpen }: { stage: Stage; deals: Deal[]; onOpen: (deal: Deal) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const total = deals.reduce((sum, d) => sum + d.value, 0);
  return (
    <section
      ref={setNodeRef}
      aria-label={stage}
      className={clsx(
        "flex w-64 shrink-0 flex-col rounded-lg border border-t-4 border-border bg-surface-alt",
        stageAccent[stage],
        isOver && "bg-accent-soft",
      )}
    >
      <header className="px-3 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold">{stage}</h2>
          <span className="rounded-full bg-white px-2 text-xs font-bold text-muted ring-1 ring-border">{deals.length}</span>
        </div>
        <div className="mt-0.5 text-sm font-medium text-muted">{formatMoney(total)}</div>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-3">
        {deals.map((d) => (
          <DealCard key={d.id} deal={d} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

export function PipelineBoard({ deals }: { deals: Deal[] }) {
  const [shown, applyMove] = useOptimistic(deals, (state: Deal[], move: { id: string; stage: Stage }) =>
    state.map((d) => (d.id === move.id ? { ...d, stage: move.stage } : d)),
  );
  const [editing, setEditing] = useState<Deal | null>(null);
  // A drag ends with a click on the card; ignore that click so it doesn't open the editor.
  const dragged = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  function onDragEnd(e: DragEndEvent) {
    setTimeout(() => {
      dragged.current = false;
    }, 0);
    if (!e.over) return;
    const deal = shown.find((d) => d.id === e.active.id);
    const stage = e.over.id as Stage;
    if (!deal || deal.stage === stage) return;
    startTransition(async () => {
      applyMove({ id: deal.id, stage });
      await moveDealAction(deal.id, stage);
    });
  }

  if (deals.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
        <p className="text-base font-semibold">No deals here yet</p>
        <p className="mt-2 text-[15px] text-muted">
          Create a deal with <strong>New deal</strong>, or from a{" "}
          <Link href="/contacts" className="font-semibold text-accent hover:underline">
            contact&apos;s page
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <>
      <DndContext
        id="pipeline-dnd"
        sensors={sensors}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={onDragEnd}
      >
        <div className="flex gap-3 overflow-x-auto pb-4">
          {STAGES.map((stage) => (
            <Column
              key={stage}
              stage={stage}
              deals={shown.filter((d) => d.stage === stage)}
              onOpen={(d) => {
                if (!dragged.current) setEditing(d);
              }}
            />
          ))}
        </div>
      </DndContext>
      {editing && <DealForm deal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
