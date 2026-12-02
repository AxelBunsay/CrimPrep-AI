import type { ReactNode } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="auth-grid grid min-h-screen lg:grid-cols-[minmax(280px,.75fr)_minmax(420px,1.25fr)]">
      <aside className="hidden border-r border-border bg-card/40 p-10 lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="flex items-center gap-3 text-primary">
          <span className="grid size-10 place-items-center rounded-md border border-accent/30 bg-accent/10"><ShieldCheck size={20} /></span>
          <span className="font-semibold tracking-[0.12em]">CRIMPREP AI</span>
        </Link>
        <div className="max-w-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-highlight">Built for deliberate practice</p>
          <p className="mt-4 text-3xl font-semibold leading-tight text-primary">Learn. Adapt. Achieve.</p>
        </div>
      </aside>
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md rounded-lg border border-border/70 bg-card/35 p-5 shadow-[0_24px_80px_rgba(15,23,42,.35)] backdrop-blur-xl sm:p-8">
          <div className="mb-8">
            <h1 className="text-3xl font-semibold text-primary">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-secondary">{subtitle}</p>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
