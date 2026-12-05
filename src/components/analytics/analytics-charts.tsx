"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function AnalyticsCharts({
  historicalAccuracy,
  subjectData,
}: {
  historicalAccuracy: Array<{ date: string; accuracy: number }>;
  subjectData: Array<{ subject: string; accuracy: number | null; answered: number }>;
}) {
  return (
    <section className="mt-7 grid gap-4 lg:grid-cols-2">
      <article className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-primary">Historical objective accuracy</h2>
        {historicalAccuracy.length
          ? <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><AreaChart data={historicalAccuracy} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" /><XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 11 }} /><Tooltip /><Area type="monotone" dataKey="accuracy" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.22} /></AreaChart></ResponsiveContainer></div>
          : <p className="mt-5 rounded-md border border-dashed border-border p-5 text-sm text-secondary">No finalized objective history is available.</p>}
      </article>
      <article className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-primary">Subject-level performance</h2>
        {subjectData.length
          ? <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={subjectData} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" /><XAxis dataKey="subject" stroke="#94a3b8" tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="accuracy" fill="#8b5cf6" /></BarChart></ResponsiveContainer></div>
          : <p className="mt-5 rounded-md border border-dashed border-border p-5 text-sm text-secondary">No subject-level objective evidence is available.</p>}
      </article>
    </section>
  );
}
