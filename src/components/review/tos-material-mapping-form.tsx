"use client";

import { useActionState, useState } from "react";
import { removeMaterialTosMapping, saveMaterialTosMapping } from "@/app/actions/tos";
import type { TosMaterialMapping, TosOverview } from "@/lib/tos/overview";

export function TosMaterialMappingForm({ material, overview }: {
  material: TosOverview["materials"][number];
  overview: TosOverview;
}) {
  const [state, action, pending] = useActionState(saveMaterialTosMapping, undefined);
  const [subjectId, setSubjectId] = useState(overview.subjects[0]?.id ?? "");
  const selectedCompetencies = overview.competencies.filter((competency) => competency.blueprintSubjectId === subjectId);
  const materialMappings = overview.mappings.filter((mapping) => mapping.materialId === material.id);
  const subjectNames = new Map(overview.subjects.map((subject) => [subject.id, subject.name]));
  const competencyTitles = new Map(overview.competencies.map((competency) => [competency.id, competency.title]));

  return (
    <article className="grid gap-3 border-b border-border py-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:items-start">
      <div>
        <p className="text-sm font-medium text-primary">{material.title}</p>
        <p className={`mt-1 text-xs ${material.processingStatus === "ready" ? "text-success" : "text-warning"}`}>{material.processingStatus}</p>
        {materialMappings.length ? <ul className="mt-2 grid gap-1">
          {materialMappings.map((mapping) => <MappingRow key={mapping.id} mapping={mapping} subjectName={subjectNames.get(mapping.blueprintSubjectId) ?? "Subject"} competencyTitle={mapping.competencyId ? competencyTitles.get(mapping.competencyId) : undefined} />)}
        </ul> : <p className="mt-2 text-xs text-secondary">Not mapped to a PRC subject area.</p>}
      </div>
      <form action={action} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <input type="hidden" name="materialId" value={material.id} />
        <label className="grid gap-1 text-xs text-secondary">Official subject
          <select name="blueprintSubjectId" value={subjectId} onChange={(event) => setSubjectId(event.target.value)} required className="h-9 min-w-0 rounded-md border border-border bg-background px-2 text-sm text-primary">
            {overview.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-secondary">Verified competency
          <select name="competencyId" defaultValue="" className="h-9 min-w-0 rounded-md border border-border bg-background px-2 text-sm text-primary">
            <option value="">Subject-level mapping</option>
            {selectedCompetencies.map((competency) => <option key={competency.id} value={competency.id}>{competency.title}</option>)}
          </select>
        </label>
        <button type="submit" disabled={pending || material.processingStatus !== "ready"} className="h-9 self-end rounded-md bg-accent px-3 text-xs font-semibold text-primary disabled:opacity-50">{pending ? "Saving..." : "Save mapping"}</button>
        {state?.error ? <p role="status" className="text-xs text-highlight sm:col-span-3">{state.error}</p> : null}
        {!selectedCompetencies.length ? <p className="text-xs text-warning sm:col-span-3">No verified competencies for this area; subject-level mapping only.</p> : null}
      </form>
    </article>
  );
}

function MappingRow({ mapping, subjectName, competencyTitle }: {
  mapping: TosMaterialMapping;
  subjectName: string;
  competencyTitle?: string;
}) {
  return (
    <li className="flex items-center justify-between gap-2 text-xs">
      <span className="text-secondary">{subjectName}{competencyTitle ? ` · ${competencyTitle}` : " · Subject-level"}</span>
      <form action={removeMaterialTosMapping}>
        <input type="hidden" name="mappingId" value={mapping.id} />
        <button type="submit" className="rounded border border-border px-2 py-1 text-secondary hover:text-error" aria-label={`Remove ${subjectName} mapping`}>Remove</button>
      </form>
    </li>
  );
}