"use client";

import { useActionState, useState } from "react";
import { generateReview, saveReviewDraft, type WorkspaceActionState } from "@/app/actions/review-workspace";
import { generateTosReview, saveTosReviewDraft } from "@/app/actions/tos-review";
import { TosReviewFields } from "@/components/review/tos-review-fields";
import type { TosOverview } from "@/lib/tos/overview";

const objectiveTypes = [
  ["multiple_choice", "Multiple choice"], ["true_false", "True or false"], ["identification", "Identification"],
  ["multiple_response", "Multiple response"], ["conceptual", "Conceptual"], ["situational", "Situational"],
] as const;

export function ReviewStudioForm({ subjects, materials, sections, topics, tosOverview, builtInLessons, builtInAreas, builtInModules, approvedSmartNotes, bloomLevels }: {
  subjects: Array<{ id: string; name: string }>;
  materials: Array<{ id: string; title: string }>;
  sections: Array<{ id: string; title: string; material_id: string }>;
  topics: Array<{ id: string; title: string }>;
  tosOverview: TosOverview | null;
  builtInLessons: Array<{ id: string; title: string; moduleId: string }>;
  builtInAreas: Array<{ id: string; title: string; subjectId: string }>;
  builtInModules: Array<{ id: string; title: string; coverageAreaId: string }>;
  approvedSmartNotes: Array<{ id: string; title: string }>;
  bloomLevels: Array<{ id: string; code: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(saveReviewDraft, undefined as WorkspaceActionState);
  const [generateState, generateAction, generatePending] = useActionState(generateReview, undefined as WorkspaceActionState);
  const [tosDraftState, saveTosAction, tosDraftPending] = useActionState(saveTosReviewDraft, undefined);
  const [tosGenerateState, generateTosAction, tosGeneratePending] = useActionState(generateTosReview, undefined);
  const [format, setFormat] = useState("mixed");
  const [objectiveCount, setObjectiveCount] = useState(20);
  const [essayCount, setEssayCount] = useState(2);
  const [timed, setTimed] = useState(false);
  const [reviewMode, setReviewMode] = useState<"custom" | "prc_tos">("custom");
  const [selectedBloomIds, setSelectedBloomIds] = useState<string[]>([]);
  const [reviewStrategy,setReviewStrategy]=useState("mixed_review");
  const [quickQuizCount,setQuickQuizCount]=useState(10);
  const isPending = reviewMode === "custom" ? pending || generatePending : tosDraftPending || tosGeneratePending;
  const statusMessage = reviewMode === "custom"
    ? generateState?.error || state?.error
    : tosGenerateState?.error || tosDraftState?.error;
  const hasFieldErrors = reviewMode === "custom"
    ? Boolean(state?.fieldErrors || generateState?.fieldErrors)
    : Boolean(tosDraftState?.fieldErrors || tosGenerateState?.fieldErrors);
  return (
    <form action={reviewMode === "custom" ? action : saveTosAction} className="grid gap-5">
      <input type="hidden" name="reviewMode" value={reviewMode} />
      <input type="hidden" name="reviewStrategy" value={reviewStrategy} />
      <input type="hidden" name="quickQuizCount" value={quickQuizCount} />
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-primary">Review strategy</h2>
        <p className="mt-1 text-xs text-secondary">Choose how sources and questions are prepared. Learning/Exam Mode remains separate.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ["quick_quiz","Quick Quiz","Short practice"],["subject_review","Subject Review","One or more subjects"],["competency_review","Competency Review","Official/application competencies"],["cognitive_review","Cognitive Review","Bloom level filtering"],["mistake_review","Mistake Review","Previously missed questions"],["flashcard_review","Flashcard Review","Active recall"],["mixed_review","Mixed Review","Multiple learning sources"],["timed_practice","Timed Practice","Exam-style deadline"],
          ] as const).map(([value,label,detail])=><label key={value} className={`min-h-20 cursor-pointer rounded-md border p-3 ${reviewStrategy===value?"border-accent/70 bg-accent/10":"border-border"}`}><input type="radio" name="reviewStrategyCard" value={value} checked={reviewStrategy===value} onChange={()=>setReviewStrategy(value)} className="sr-only" /><span className="block text-sm font-semibold text-primary">{label}</span><span className="mt-1 block text-xs text-secondary">{detail}</span></label>)}
        </div>
        {reviewStrategy==="mistake_review" ? <p className="mt-3 text-xs text-warning">Mistake Review uses submitted incorrect or unanswered responses and does not expose active examination keys.</p> : null}
        {reviewStrategy==="flashcard_review" ? <p className="mt-3 text-xs text-warning">Flashcard Review remains a separate active-recall workflow. Use <a href="/flashcards" className="text-highlight underline">Flashcards</a>.</p> : null}
        {reviewStrategy==="quick_quiz" ? <div className="mt-3 max-w-xs"><label htmlFor="quickQuizCount" className="mb-2 block text-xs text-secondary">Quick Quiz question count</label><select id="quickQuizCount" value={quickQuizCount} onChange={(event)=>setQuickQuizCount(Number(event.target.value))} className="h-9 w-full rounded-md border border-border bg-background/60 px-3 text-sm text-primary"><option value={5}>5 questions</option><option value={10}>10 questions</option><option value={15}>15 questions</option><option value={20}>20 questions</option></select></div> : null}
      </section>
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-primary">Review mode</h2>
        <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Review mode">
          <button type="button" aria-pressed={reviewMode === "custom"} onClick={() => setReviewMode("custom")} className={`min-h-11 rounded-md border px-3 text-sm font-semibold ${reviewMode === "custom" ? "border-accent bg-accent/15 text-primary" : "border-border text-secondary"}`}>Custom Review</button>
          <button type="button" disabled={!tosOverview?.blueprint} aria-pressed={reviewMode === "prc_tos"} onClick={() => setReviewMode("prc_tos")} className={`min-h-11 rounded-md border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${reviewMode === "prc_tos" ? "border-accent bg-accent/15 text-primary" : "border-border text-secondary"}`}>PRC TOS Review</button>
        </div>
        {!tosOverview?.blueprint ? <p className="mt-3 text-xs text-warning">PRC TOS mode is unavailable. {tosOverview?.message ?? "Continue with Custom Review or try again later."}</p> : null}
      </section>

      {reviewMode === "custom" ? <CustomReviewCoverage subjects={subjects} materials={materials} sections={sections} topics={topics} builtInLessons={builtInLessons} builtInAreas={builtInAreas} builtInModules={builtInModules} approvedSmartNotes={approvedSmartNotes} /> : null}
      {reviewMode === "prc_tos" && tosOverview ? <TosReviewFields overview={tosOverview} format={format} objectiveCount={objectiveCount} essayCount={essayCount} /> : null}

      <section className="rounded-lg border border-border bg-card p-5"><div className="grid gap-4"><div><label htmlFor="title" className="mb-2 block text-sm font-medium text-primary">Session title</label><input id="title" name="title" required maxLength={120} placeholder="Board review - December" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div><input type="hidden" name="format" value={format} /><fieldset><legend className="mb-3 text-sm font-medium text-primary">Review format</legend><div className="grid gap-3 sm:grid-cols-3">{([["quiz", "Quiz only", "Objective practice"], ["essay", "Essay only", "Concept and argument prompts"], ["mixed", "Quiz + essay", "Balanced review"]] as const).map(([value, label, detail]) => <label key={value} className={`cursor-pointer rounded-lg border p-4 ${format === value ? "border-highlight bg-violet-500/10" : "border-border bg-background/40"}`}><input type="radio" name="formatCard" value={value} checked={format === value} onChange={() => setFormat(value)} className="sr-only" /><span className="block text-sm font-semibold text-primary">{label}</span><span className="mt-1 block text-xs text-secondary">{detail}</span></label>)}</div></fieldset></div></section>

      {format !== "essay" ? <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-primary">Bloom cognitive-level filter</h2>
        <p className="mt-1 text-xs text-secondary">Optional. Cognitive level is independent of difficulty and format. Unmapped questions remain unclassified rather than being forced into a category.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {bloomLevels.map((level) => <label key={level.id} className={`flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm ${selectedBloomIds.includes(level.id) ? "border-accent/70 bg-accent/10 text-primary" : "border-border text-secondary"}`}><input type="checkbox" name="bloomLevelId" value={level.id} checked={selectedBloomIds.includes(level.id)} onChange={(event) => setSelectedBloomIds((current) => event.target.checked ? [...current, level.id] : current.filter((id) => id !== level.id))} className="accent-violet-500" />{level.name}</label>)}
        </div>
        <p className="mt-3 text-xs text-secondary">{selectedBloomIds.length ? `Requested cognitive levels: ${selectedBloomIds.length}. Available-question preview is source-dependent.` : "No cognitive-level filter selected. Existing source allocation remains unchanged."}</p>
      </section> : null}

      {format !== "essay" ? <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-base font-semibold text-primary">Objective preferences</h2><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{objectiveTypes.map(([value, label]) => <label key={value} className="flex h-11 items-center gap-3 rounded-md border border-border px-3 text-sm text-primary"><input type="checkbox" name="objectiveType" value={value} className="accent-violet-500" />{label}</label>)}</div><div className="mt-4 max-w-xs"><label htmlFor="objectiveCount" className="mb-2 block text-sm font-medium text-primary">Objective question count</label><input id="objectiveCount" name="objectiveCount" type="number" min="0" max="200" value={objectiveCount} onChange={(event) => setObjectiveCount(Number(event.target.value))} className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div></section> : null}

      {format !== "quiz" ? <section className="rounded-lg border border-border bg-card p-5"><label htmlFor="essayCount" className="mb-2 block text-sm font-medium text-primary">Essay question count</label><input id="essayCount" name="essayCount" type="number" min="0" max="50" value={essayCount} onChange={(event) => setEssayCount(Number(event.target.value))} className="h-11 w-full max-w-xs rounded-md border border-border bg-background/60 px-3 text-primary" /></section> : null}

      <section className="rounded-lg border border-border bg-card p-5"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><div><label htmlFor="difficulty" className="mb-2 block text-sm font-medium text-primary">Difficulty</label><select id="difficulty" name="difficulty" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="easy">Easy</option><option value="intermediate">Intermediate</option><option value="hard">Hard</option><option value="mixed">Mixed</option></select></div><div><label htmlFor="language" className="mb-2 block text-sm font-medium text-primary">Explanation language</label><select id="language" name="language" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="english">English</option><option value="filipino">Filipino</option><option value="taglish">Taglish</option></select></div><div className="flex items-end"><label className="flex h-11 items-center gap-3 rounded-md border border-border px-3 text-sm text-primary"><input type="checkbox" name="timed" checked={timed} onChange={(event) => setTimed(event.target.checked)} className="accent-violet-500" />Timed review</label></div>{timed ? <div><label htmlFor="timeLimitMinutes" className="mb-2 block text-sm font-medium text-primary">Minutes</label><input id="timeLimitMinutes" name="timeLimitMinutes" type="number" min="1" max="360" defaultValue="60" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div> : null}</div></section>

      <section className="rounded-lg border border-border bg-card p-5"><label htmlFor="personalNotes" className="mb-2 block text-sm font-medium text-primary">Personal coverage notes</label><textarea id="personalNotes" name="personalNotes" maxLength={5000} rows={4} placeholder="Topics, printed pages, or other review guidance..." className="w-full rounded-md border border-border bg-background/60 px-3 py-2 text-primary" /></section>

      <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-sm font-semibold text-primary">Live configuration summary</h2><p className="mt-2 text-sm text-secondary">{format === "quiz" ? `${objectiveCount} objective questions` : format === "essay" ? `${essayCount} essay prompts` : `${objectiveCount} objective questions + ${essayCount} essay prompts`}. AI-generated explanations can be inaccurate; verify them against cited source material. Generated content is unverified practice material, not official examination content.</p></section>
      <label className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-sm text-secondary"><input type="checkbox" name="externalAiConsent" className="mt-1 accent-violet-500" /><span><strong className="text-primary">Allow this request to use an external provider.</strong> If a provider is enabled later, this request may send only the selected study-source text, source references, and these personal notes to Groq. Selected approved Smart Notes are included when chosen. Do not include confidential or identifying details. The request does not include account credentials, other learners&apos; records, or existing assessment answer keys. This consent does not enable AI by itself.</span></label>
      <div className="rounded-lg border border-warning/25 bg-warning/5 p-4 text-sm text-secondary"><strong className="text-primary">External AI is disabled.</strong> No Groq model is currently verified as no-cost for this application. Save the review configuration as a draft; generation remains unavailable.</div>
      {statusMessage ? <p role="status" className="rounded-md border border-border bg-card p-3 text-sm text-highlight">{statusMessage}</p> : null}
      {hasFieldErrors ? <p role="alert" className="rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">Check the review configuration fields and coverage selection.</p> : null}
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={isPending} className="h-12 rounded-md border border-border px-5 text-sm font-semibold text-primary disabled:opacity-60">{isPending ? "Saving..." : "Save review draft"}</button><button type="submit" formAction={reviewMode === "custom" ? generateAction : generateTosAction} disabled={isPending} className="h-12 rounded-md bg-accent px-6 text-sm font-semibold text-primary disabled:opacity-60">{isPending ? "Generating..." : "Generate Review"}</button></div>
    </form>
  );
}

function CustomReviewCoverage({ subjects, materials, sections, topics, builtInLessons, builtInAreas, builtInModules, approvedSmartNotes }: {
  subjects: Array<{ id: string; name: string }>;
  materials: Array<{ id: string; title: string }>;
  sections: Array<{ id: string; title: string; material_id: string }>;
  topics: Array<{ id: string; title: string }>;
  builtInLessons: Array<{ id: string; title: string; moduleId: string }>;
  builtInAreas: Array<{ id: string; title: string; subjectId: string }>;
  builtInModules: Array<{ id: string; title: string; coverageAreaId: string }>;
  approvedSmartNotes: Array<{ id: string; title: string }>;
}) {
  return <>
    <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-base font-semibold text-primary">Coverage</h2><p className="mt-1 text-xs text-secondary">Select at least one owned subject. Combined coverage across multiple subjects is supported.</p><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{subjects.length ? subjects.map((subject) => <label key={subject.id} className="flex min-h-12 items-center gap-3 rounded-md border border-border bg-background/40 px-3 text-sm text-primary"><input type="checkbox" name="subjectId" value={subject.id} className="accent-violet-500" />{subject.name}</label>) : <p className="text-sm text-secondary">Create a subject before starting a review.</p>}</div></section>
    <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-base font-semibold text-primary">Built-in lesson sources</h2><p className="mt-1 text-xs text-secondary">Select a coverage area, chapter, or one or more published lessons. AI remains disabled; pre-authored knowledge checks are available through Practice This Lesson.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><div><p className="mb-2 text-xs font-medium text-primary">Coverage areas</p><div className="max-h-40 overflow-y-auto grid gap-2">{builtInAreas.map((area) => <label key={area.id} className="flex min-h-10 items-center gap-3 rounded-md border border-border bg-background/40 px-3 text-xs text-primary"><input type="checkbox" name="builtInCoverageId" value={area.id} className="accent-violet-500" />{area.title}</label>)}</div></div><div><p className="mb-2 text-xs font-medium text-primary">Chapters</p><div className="max-h-40 overflow-y-auto grid gap-2">{builtInModules.map((module) => <label key={module.id} className="flex min-h-10 items-center gap-3 rounded-md border border-border bg-background/40 px-3 text-xs text-primary"><input type="checkbox" name="builtInModuleId" value={module.id} className="accent-violet-500" />{module.title}</label>)}</div></div></div><p className="mt-4 text-xs font-medium text-primary">Approved Smart Notes</p><div className="mt-2 max-h-40 overflow-y-auto grid gap-2 sm:grid-cols-2">{approvedSmartNotes.length ? approvedSmartNotes.map((note) => <label key={note.id} className="flex min-h-12 items-center gap-3 rounded-md border border-border bg-background/40 px-3 text-sm text-primary"><input type="checkbox" name="smartNoteId" value={note.id} className="accent-violet-500" />{note.title}</label>) : <p className="text-sm text-secondary">No approved Smart Notes are available.</p>}</div><p className="mt-4 text-xs font-medium text-primary">Individual lessons</p><div className="mt-2 max-h-56 overflow-y-auto grid gap-2 sm:grid-cols-2">{builtInLessons.length ? builtInLessons.map((lesson) => <label key={lesson.id} className="flex min-h-12 items-center gap-3 rounded-md border border-border bg-background/40 px-3 text-sm text-primary"><input type="checkbox" name="builtInLessonId" value={lesson.id} className="accent-violet-500" />{lesson.title}</label>) : <p className="text-sm text-secondary">No published lessons are available.</p>}</div></section>
    <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-base font-semibold text-primary">Detailed coverage</h2><p className="mt-1 text-xs text-secondary">Optional ownership-validated books, chapters, topics, and PDF page ranges can be combined with subject coverage.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><div><label htmlFor="materialId" className="mb-2 block text-sm font-medium text-primary">Books or materials</label><select id="materialId" name="materialId" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="">Entire subject coverage</option>{materials.map((material) => <option key={material.id} value={material.id}>{material.title}</option>)}</select></div><div><label htmlFor="sectionId" className="mb-2 block text-sm font-medium text-primary">Individual chapters</label><select id="sectionId" name="sectionId" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="">Entire selected book</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></div><div><label htmlFor="topicId" className="mb-2 block text-sm font-medium text-primary">Topics</label><select id="topicId" name="topicId" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="">No individual topic selected</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></div><div className="grid grid-cols-2 gap-2"><div><label htmlFor="pdfPageStart" className="mb-2 block text-sm font-medium text-primary">PDF start</label><input id="pdfPageStart" name="pdfPageStart" type="number" min="1" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div><div><label htmlFor="pdfPageEnd" className="mb-2 block text-sm font-medium text-primary">PDF end</label><input id="pdfPageEnd" name="pdfPageEnd" type="number" min="1" className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div></div></div></section>
  </>;
}
