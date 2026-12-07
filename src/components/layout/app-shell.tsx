"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  ChevronLeft,
  ClipboardCheck,
  Flashlight,
  Gauge,
  LayoutDashboard,
  Menu,
  NotebookPen,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { LogoutButton } from "@/components/dashboard/logout-button";

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, enabled: true },
  { label: "Subjects", href: "/subjects", icon: BookOpen, enabled: true },
  { label: "Library", href: "/library", icon: Flashlight, enabled: true },
  { label: "Smart Notes", href: "/notes", icon: NotebookPen, enabled: true },
  { label: "PRC Coverage", href: "/tos", icon: ClipboardCheck, enabled: true },
  { label: "Review Studio", href: "/review", icon: BrainCircuit, enabled: true },
  { label: "Learning Analytics", href: "/analytics", icon: BarChart3, enabled: true },
  { label: "Rating Simulator", href: "/rating", icon: Gauge, enabled: true },
  { label: "Practice Quizzes", href: "#", icon: ClipboardCheck, enabled: false },
  { label: "Mock Exams", href: "/mock-exams", icon: BarChart3, enabled: true },
  { label: "Question QA", href: "/question-quality", icon: ShieldCheck, enabled: true },
  { label: "Adaptive Review", href: "/adaptive", icon: BrainCircuit, enabled: true },
  { label: "Flashcards", href: "/flashcards", icon: Flashlight, enabled: true },
  { label: "Mistake Review", href: "/mistakes", icon: BrainCircuit, enabled: true },
  { label: "Account Settings", href: "/settings", icon: Settings, enabled: true },
];

export function AppShell({ children, fullName, email }: { children: ReactNode; fullName: string; email?: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-primary">
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-border/70 bg-[#111827]/95 backdrop-blur-xl transition-[width] duration-200 lg:block ${collapsed ? "w-19" : "w-59.5"}`}>
        <div className="flex h-full flex-col">
          <div className="flex h-20 items-center justify-between px-5">
            <Link href="/dashboard" className="flex min-w-0 items-center gap-3" aria-label="CrimPrep AI dashboard">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-violet-400/25 bg-violet-500/10 text-highlight"><ShieldCheck size={20} /></span>
              {!collapsed ? <span className="truncate text-sm font-bold tracking-[0.12em]">CRIMPREP AI</span> : null}
            </Link>
            {!collapsed ? <button type="button" onClick={() => setCollapsed(true)} className="grid size-8 place-items-center rounded-md text-secondary hover:bg-card hover:text-primary" aria-label="Collapse sidebar"><ChevronLeft size={16} /></button> : null}
          </div>

          {collapsed ? <button type="button" onClick={() => setCollapsed(false)} className="mx-auto mb-3 grid size-8 place-items-center rounded-md text-secondary hover:bg-card hover:text-primary" aria-label="Expand sidebar"><ChevronLeft className="rotate-180" size={16} /></button> : null}

          <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
            {navigation.map((item) => {
              const Icon = item.icon;
              const content = (
                <>
                  <Icon size={18} className="shrink-0" />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  {!collapsed && !item.enabled ? <span className="ml-auto text-[9px] font-semibold uppercase text-secondary/70">Soon</span> : null}
                </>
              );
              return item.enabled ? (
                <Link key={item.label} href={item.href} className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-secondary transition-colors hover:bg-card hover:text-primary" title={collapsed ? item.label : undefined}>{content}</Link>
              ) : (
                <div key={item.label} className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-secondary/60" title={collapsed ? item.label : undefined}>{content}</div>
              );
            })}
          </nav>

          <div className="border-t border-border/70 p-3">
            <div className="flex items-center gap-3 px-2 py-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-primary">{fullName.slice(0, 1).toUpperCase()}</span>
              {!collapsed ? <div className="min-w-0"><p className="truncate text-sm font-semibold">{fullName}</p><p className="truncate text-xs text-secondary">{email}</p></div> : null}
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
          <button type="button" className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
          <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ duration: 0.18 }} className="relative h-full w-70 border-r border-border bg-[#111827] p-4">
            <div className="flex items-center justify-between px-2 py-3"><Link href="/dashboard" className="flex items-center gap-3"><ShieldCheck className="text-highlight" size={20} /><span className="text-sm font-bold tracking-[0.12em]">CRIMPREP AI</span></Link><button type="button" onClick={() => setMobileOpen(false)} className="grid size-9 place-items-center rounded-md text-secondary hover:bg-card" aria-label="Close navigation"><X size={18} /></button></div>
            <nav className="mt-5 space-y-1">
              {navigation.map((item) => {
                const Icon = item.icon;
                return item.enabled ? <Link key={item.label} href={item.href} onClick={() => setMobileOpen(false)} className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-secondary hover:bg-card hover:text-primary"><Icon size={18} />{item.label}</Link> : <div key={item.label} className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-secondary/60"><Icon size={18} />{item.label}<span className="ml-auto text-[9px] uppercase">Soon</span></div>;
              })}
            </nav>
          </motion.aside>
        </div>
      ) : null}

      <div className={`transition-[margin] duration-200 ${collapsed ? "lg:ml-19" : "lg:ml-59.5"}`}>
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-border/70 bg-background/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button type="button" onClick={() => setMobileOpen(true)} className="grid size-10 place-items-center rounded-lg border border-border text-secondary hover:text-primary lg:hidden" aria-label="Open navigation"><Menu size={19} /></button>
          <div className="hidden sm:block"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-highlight">Student workspace</p></div>
          <div className="ml-auto flex items-center gap-2"><Link href="/settings" className="hidden h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm text-secondary hover:border-accent/50 hover:text-primary sm:flex"><span className="grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-primary">{fullName.slice(0, 1).toUpperCase()}</span><span className="max-w-28 truncate">{fullName}</span></Link><LogoutButton /></div>
        </header>
        {children}
      </div>
    </div>
  );
}
