"use client";

import Link from "next/link";
import { useState } from "react";
import { allocateTosQuestions } from "@/lib/tos/allocation";
import type { TosOverview } from "@/lib/tos/overview";

export function TosReviewFields({ overview, format, objectiveCount, essayCount }: {
  overview: TosOverview;
  format: string;
  objectiveCount: number;
  essayCount: number;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedCompetencyIds, setSelectedCompetencyIds] = useState<string[]>([]);
  const blueprint = overview.blueprint;
  const selectedSubjects = overview.subjects.filter((subject) => selectedIds.includes(subject.id));
  const objectives = format === "essay" ? 0 : Math.max(0, Math.floor(objectiveCount));
  const essays = format === "quiz" ? 0 : Math.max(0, Math.floor(essayCount));
  const allocation = selectedSubjects.length
    ? allocateTosQuestions(objectives, essays, selectedSubjects)
    : [];
  const allocationById = new Map(allocation.map((subject) => [subject.id, subject]));
  const hasMissingSources = selectedSubjects.some((subject) => {
    const assigned = allocationById.get(subject.id);
    return Boolean(assigned && assigned.allocatedObjectiveCount + assigned.allocatedEssayCount > 0 && subject.availableMaterialCount === 0);
  });

  if (!blueprint) return <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm text-warning">The versioned PRC blueprint is unavailable. Custom Review remains available.</p>;

  function toggleSubject(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  return (
    <section className="grid gap-4 rounded-lg border border-border bg-card p-5">
      <input type="hidden" name="examBlueprintId" value={blueprint.id} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-highlight">PRC TOS Review</p>
        <h2 className="mt-1 text-base font-semibold text-primary">{blueprint.title} · v{blueprint.version}</h2>
        <p className="mt-2 text-sm text-secondary">Weighted educational practice only. These AI-generated questions are not actual PRC examination questions.</p>
      </div>

      {selectedIds.length ? <div className="rounded-md border border-border p-3">
        <p className="text-sm font-medium text-primary">Competency selection</p>
        <p className="mt-1 text-xs text-secondary">Application-defined competencies are optional and remain distinguishable from verified official mappings.</p>
        <div className="mt-3 grid gap-2">
          {overview.competencies.filter((competency) => selectedIds.includes(competency.blueprintSubjectId)).map((competency) => {
            const checked = selectedCompetencyIds.includes(competency.id);
            return <label key={competency.id} className={`flex min-h-11 items-start gap-3 rounded-md border px-3 py-2 text-xs ${checked ? "border-accent/70 bg-accent/10" : "border-border"}`}>
              <input type="checkbox" name="tosCompetencyId" value={competency.id} checked={checked} onChange={() => setSelectedCompetencyIds((current) => current.includes(competency.id) ? current.filter((id) => id !== competency.id) : [...current, competency.id])} className="mt-0.5 accent-violet-500" />
              <span><span className="block font-medium text-primary">{competency.title}</span><span className="mt-1 block text-secondary">{competency.verificationStatus === "verified" ? "Verified official mapping" : "Application-defined / unverified"}</span></span>
            </label>;
          })}
        </div>
      </div> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-primary">Select official subject areas</p>
        <button type="button" onClick={() => setSelectedIds(overview.subjects.map((subject) => subject.id))} className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-secondary hover:text-primary">Select all weighted areas</button>
      </div>

      <div className="grid gap-2">
        {overview.subjects.map((subject) => {
          const subjectAllocation = allocationById.get(subject.id);
          const isSelected = selectedIds.includes(subject.id);
          const needsMaterial = Boolean(subjectAllocation
            && subjectAllocation.allocatedObjectiveCount + subjectAllocation.allocatedEssayCount > 0
            && subject.availableMaterialCount === 0);
          return (
            <label key={subject.id} htmlFor={`tos-subject-${subject.id}`} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-3 ${isSelected ? "border-accent/70 bg-accent/10" : "border-border bg-background/30"}`}>
              <input id={`tos-subject-${subject.id}`} type="checkbox" name="tosSubjectId" value={subject.id} checked={isSelected} onChange={() => toggleSubject(subject.id)} className="size-4 accent-violet-500" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-primary">{subject.name}</span>
                <span className={`mt-1 block text-xs ${needsMaterial ? "text-error" : "text-secondary"}`}>{subject.weightPercentage}% official weight · {subject.availableMaterialCount} ready mapped {subject.availableMaterialCount === 1 ? "material" : "materials"}</span>
              </span>
              <span className="text-right text-xs text-secondary" aria-label={`${subjectAllocation?.allocatedObjectiveCount ?? 0} objective and ${subjectAllocation?.allocatedEssayCount ?? 0} essay questions allocated`}>
                {subjectAllocation ? `${subjectAllocation.allocatedObjectiveCount} + ${subjectAllocation.allocatedEssayCount}` : "—"}
              </span>
            </label>
          );
        })}
      </div>

      {selectedSubjects.length === 0 ? <p className="rounded-md border border-dashed border-border p-3 text-sm text-secondary">Select one or more areas. Selected weights are normalized for allocation.</p> : null}
      {hasMissingSources ? <p role="alert" className="rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">Some selected areas need ready, mapped study materials before this allocation can be generated. Map materials in <Link href="/tos" className="underline underline-offset-2">PRC Coverage</Link>.</p> : null}
      {allocation.some((subject) => selectedIds.includes(subject.id) && subject.allocatedObjectiveCount + subject.allocatedEssayCount === 0) ? <p className="text-xs text-warning">The requested question total is smaller than the selected area count; zero-allocation areas will not be sampled in this session.</p> : null}
      <div className="border-t border-border pt-3">
        <p className="text-xs font-semibold uppercase text-secondary">Source references</p>
        <ul className="mt-2 grid gap-2">
          {overview.sourceReferences.map((reference) => (
            <li key={reference.code} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {reference.url ? <a href={reference.url} target="_blank" rel="noreferrer" className="text-highlight underline underline-offset-2">{reference.title}</a> : <span className="text-secondary">{reference.title}</span>}
              <span className={reference.verificationStatus === "verified" ? "text-success" : "text-warning"}>
                {reference.verificationStatus === "verified" ? "Verified" : reference.verificationStatus === "linked_unverified" ? "Linked, not content-verified" : "Unverified reference"}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {overview.competencies.length === 0 ? <p className="text-xs text-warning">No competency records are verified yet. Subject-level TOS alignment is available; competency mappings remain unverified.</p> : null}
    </section>
  );
}