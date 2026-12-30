import { clsx } from "clsx";
import { ArrowRightLeft, Mail, Phone, StickyNote, Upload, Users, type LucideIcon } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { Activity, ActivityType } from "@/lib/types";

const icons: Record<ActivityType, { icon: LucideIcon; color: string; label: string }> = {
  note: { icon: StickyNote, color: "bg-surface-alt text-slate-700", label: "Note" },
  call: { icon: Phone, color: "bg-accent-soft text-accent", label: "Call" },
  meeting: { icon: Users, color: "bg-accent-soft text-accent", label: "Meeting" },
  email: { icon: Mail, color: "bg-accent-soft text-accent", label: "Email" },
  import: { icon: Upload, color: "bg-success-soft text-success", label: "Import" },
  stage_change: { icon: ArrowRightLeft, color: "bg-warning-soft text-warning", label: "Deal" },
};

export function Timeline({ items }: { items: Activity[] }) {
  if (items.length === 0) return <p className="text-[15px] text-muted">No activity yet.</p>;
  return (
    <ol className="space-y-4">
      {items.map((a) => {
        const { icon: Icon, color, label } = icons[a.type] ?? icons.note;
        return (
          <li key={a.id} className="flex gap-3">
            <span className={clsx("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", color)}>
              <Icon className="h-3.5 w-3.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="whitespace-pre-wrap break-words text-[15px]">{a.body}</p>
              <p className="text-sm text-muted">
                {label} · {formatDateTime(a.createdAt)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
