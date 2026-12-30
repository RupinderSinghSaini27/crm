"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Building2,
  CheckSquare,
  Contact,
  KanbanSquare,
  LayoutDashboard,
  Network,
  Settings,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { clsx } from "clsx";
import { FILTER_KEYS } from "@/lib/filters";

// Tabs that show filtered data keep the current filter in their links.
const tabs: { href: string; label: string; icon: LucideIcon; filtered: boolean }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, filtered: true },
  { href: "/contacts", label: "Contacts", icon: Contact, filtered: true },
  { href: "/companies", label: "Companies", icon: Building2, filtered: true },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare, filtered: true },
  { href: "/tasks", label: "Tasks", icon: CheckSquare, filtered: true },
  { href: "/import", label: "Import CSV", icon: Upload, filtered: false },
];

function NavLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "flex items-center gap-3 rounded-md border-l-4 px-3 py-2.5 text-[15px] font-semibold transition-colors",
        active
          ? "border-white bg-nav-hover text-white"
          : "border-transparent text-nav-text hover:bg-nav-hover hover:text-white",
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
      {label}
    </Link>
  );
}

function filterQueryFrom(params: URLSearchParams | null): string {
  if (!params) return "";
  const p = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    const v = params.get(k);
    if (v) p.set(k, v);
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function SidebarFrame({ query = "", pathname = "" }: { query?: string; pathname?: string }) {
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <aside className="flex w-60 shrink-0 flex-col bg-nav px-3 py-4">
      <div className="mb-6 flex items-center gap-2.5 px-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-nav">
          <Network className="h-5 w-5" aria-hidden />
        </span>
        <span className="text-lg font-bold text-white">Connections</span>
      </div>
      <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
        {tabs.map((t) => (
          <NavLink
            key={t.href}
            href={t.filtered ? `${t.href}${query}` : t.href}
            label={t.label}
            icon={t.icon}
            active={isActive(t.href)}
          />
        ))}
      </nav>
      <NavLink href="/settings" label="Settings" icon={Settings} active={isActive("/settings")} />
    </aside>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const params = useSearchParams();
  return <SidebarFrame pathname={pathname} query={filterQueryFrom(params)} />;
}
