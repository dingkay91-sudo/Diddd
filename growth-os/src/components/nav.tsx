"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, Bot, CheckSquare, FileText, LayoutDashboard, LogOut, Megaphone, Menu, Settings, Users, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/assistant", label: "AI Assistant", icon: Bot },
  { href: "/tasks", label: "Tasks & Follow-ups", icon: CheckSquare },
  { href: "/analytics", label: "Performance Analytics", icon: BarChart3 },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">D</div>
      <div className="leading-tight">
        <div className="text-sm font-semibold tracking-wide text-white">DIDI GROWTH OS</div>
        <div className="text-[11px] text-white/50">Media buying operations</div>
      </div>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
            isActive(pathname, href) ? "bg-white/10 font-medium text-white" : "text-white/65 hover:bg-white/5 hover:text-white",
          )}
        >
          <Icon className={cn("h-4 w-4", isActive(pathname, href) && "text-brand-light")} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function SignOut({ email }: { email: string | null }) {
  return (
    <form action="/auth/signout" method="post" className="border-t border-white/10 pt-4">
      {email && <p className="mb-2 truncate px-3 text-xs text-white/50">{email}</p>}
      <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/65 hover:bg-white/5 hover:text-white">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </form>
  );
}

export function Sidebar({ email }: { email: string | null }) {
  return (
    <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 bg-navy px-3 py-5 lg:flex">
      <Logo />
      <div className="flex-1 overflow-y-auto">
        <NavLinks />
      </div>
      <SignOut email={email} />
    </aside>
  );
}

export function MobileNav({ email }: { email: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="no-print lg:hidden">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-navy px-4">
        <Logo />
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-2 text-white">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="relative flex w-72 max-w-[85%] flex-col gap-6 bg-navy px-3 py-5">
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-2 text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavLinks onNavigate={() => setOpen(false)} />
            </div>
            <SignOut email={email} />
          </div>
        </div>
      )}
    </div>
  );
}
