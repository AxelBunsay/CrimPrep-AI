"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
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
  ShieldCheck,
  X,
} from "lucide-react";
import { motion } from "motion/react";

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
];

export function AppShell({ children, fullName, email }: { children?: ReactNode; fullName: string; email?: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;

    const menuTrigger = menuTriggerRef.current;
    menuCloseRef.current?.focus();

    function handleMenuKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (event.target instanceof Element && event.target.closest("[role='menu']")) return;
        event.preventDefault();
        setMobileOpen(false);
        menuTrigger?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const dialog = document.getElementById("mobile-navigation");
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleMenuKeyDown);
    return () => {
      document.removeEventListener("keydown", handleMenuKeyDown);
      menuTrigger?.focus();
    };
  }, [mobileOpen]);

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

          <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-1" aria-label="Main navigation">
            <Suspense fallback={<NavigationLinks collapsed={collapsed} />}>
              <CurrentNavigation collapsed={collapsed} />
            </Suspense>
          </nav>

          <Suspense fallback={<AccountSettingsLink collapsed={collapsed} email={email} fullName={fullName} />}>
            <CurrentAccountSettingsLink
              collapsed={collapsed}
              email={email}
              fullName={fullName}
            />
          </Suspense>
        </div>
      </aside>

      {mobileOpen ? (
        <div id="mobile-navigation" className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
          <button type="button" className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
          <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ duration: 0.18 }} className="relative flex h-dvh max-h-dvh w-[min(18rem,85vw)] flex-col overflow-y-auto overscroll-contain border-r border-border bg-[#111827] p-4">
            <div className="flex items-center justify-between px-2 py-3"><Link href="/dashboard" className="flex items-center gap-3"><ShieldCheck className="text-highlight" size={20} /><span className="text-sm font-bold tracking-[0.12em]">CRIMPREP AI</span></Link><button ref={menuCloseRef} type="button" onClick={() => setMobileOpen(false)} className="grid size-9 place-items-center rounded-md text-secondary hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Close navigation"><X size={18} /></button></div>
            <nav className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Mobile navigation links">
              <Suspense fallback={<NavigationLinks mobile onNavigate={() => setMobileOpen(false)} />}>
                <CurrentNavigation mobile onNavigate={() => setMobileOpen(false)} />
              </Suspense>
            </nav>
            <div className="mt-4 border-t border-border/70 pt-3">
              <Suspense fallback={<AccountSettingsLink email={email} fullName={fullName} mobile />}>
                <CurrentAccountSettingsLink
                  email={email}
                  fullName={fullName}
                  mobile
                  onNavigate={() => setMobileOpen(false)}
                />
              </Suspense>
            </div>
          </motion.aside>
        </div>
      ) : null}

      <div className={`transition-[margin] duration-200 ${collapsed ? "lg:ml-19" : "lg:ml-59.5"}`}>
        <div className="sticky top-0 z-30 flex h-14 items-center border-b border-border/70 bg-background/85 px-4 backdrop-blur-xl lg:hidden">
          <button ref={menuTriggerRef} type="button" onClick={() => setMobileOpen(true)} className="grid size-10 place-items-center rounded-lg border border-border text-secondary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="Open navigation" aria-controls="mobile-navigation" aria-expanded={mobileOpen}><Menu size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CurrentAccountSettingsLink({
  collapsed = false,
  email,
  fullName,
  mobile = false,
  onNavigate,
}: {
  collapsed?: boolean;
  email?: string;
  fullName: string;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = Boolean(pathname && (pathname === "/settings" || pathname.startsWith("/settings/")));

  return (
    <AccountSettingsLink
      collapsed={collapsed}
      email={email}
      fullName={fullName}
      mobile={mobile}
      onNavigate={onNavigate}
      active={active}
    />
  );
}

function AccountSettingsLink({
  collapsed = false,
  email,
  fullName,
  mobile = false,
  onNavigate,
  active = false,
}: {
  collapsed?: boolean;
  email?: string;
  fullName: string;
  mobile?: boolean;
  onNavigate?: () => void;
  active?: boolean;
}) {
  const initials = fullName.trim().slice(0, 1).toUpperCase() || "U";

  return (
    <div className={mobile ? "" : "border-t border-border/70 p-3"}>
      <Link
        href="/settings"
        aria-label={`Account Settings for ${fullName}${email ? `, ${email}` : ""}`}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
        title={collapsed && !mobile ? `Account Settings: ${fullName}` : undefined}
        className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${active ? "bg-accent/10 text-highlight hover:bg-accent/15" : "text-secondary hover:bg-card hover:text-primary"} ${collapsed && !mobile ? "justify-center" : ""}`}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-primary">{initials}</span>
        {!collapsed || mobile ? <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-primary">{fullName}</span><span className="block truncate text-xs text-secondary">{email}</span></span> : null}
      </Link>
    </div>
  );
}

function CurrentNavigation({ collapsed = false, mobile = false, onNavigate }: { collapsed?: boolean; mobile?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return <NavigationLinks collapsed={collapsed} mobile={mobile} onNavigate={onNavigate} pathname={pathname} />;
}

function NavigationLinks({ collapsed = false, mobile = false, onNavigate, pathname }: { collapsed?: boolean; mobile?: boolean; onNavigate?: () => void; pathname?: string | null }) {
  return <>
    {navigation.map((item) => {
      const Icon = item.icon;
      const active = Boolean(pathname && (pathname === item.href || pathname.startsWith(`${item.href}/`)));
      const className = `flex h-11 items-center gap-3 rounded-lg px-3 text-sm ${mobile ? "" : "font-medium"} ${active ? "bg-accent/10 text-highlight" : "text-secondary hover:bg-card hover:text-primary"} ${mobile ? "" : "transition-colors"}`;
      return item.enabled ? (
        <Link key={item.label} href={item.href} onClick={mobile ? onNavigate : undefined} className={className} aria-current={active ? "page" : undefined} title={collapsed ? item.label : undefined}>
          <Icon size={18} className="shrink-0" />
          {!collapsed || mobile ? <span className="truncate">{item.label}</span> : null}
        </Link>
      ) : (
        <div key={item.label} className={`${className} text-secondary/60`} title={collapsed ? item.label : undefined}>
          <Icon size={18} className="shrink-0" />
          {!collapsed || mobile ? <span className="truncate">{item.label}</span> : null}
          {!collapsed || mobile ? <span className="ml-auto text-[9px] font-semibold uppercase text-secondary/70">Soon</span> : null}
        </div>
      );
    })}
  </>;
}
