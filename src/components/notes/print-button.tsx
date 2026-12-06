"use client";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="mt-8 h-10 rounded-md border border-slate-300 px-4 text-sm font-semibold print:hidden">Print or save as PDF</button>;
}
