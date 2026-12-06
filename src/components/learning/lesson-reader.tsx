"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, Check, Search, Type } from "lucide-react";
import { practiceLesson, saveLessonNote, toggleLessonBookmark, updateLessonProgress } from "@/app/actions/learning";

 type LessonSection = { heading: string; body: string };
 type KeyTerm = { term: string; definition: string };
 type KnowledgeCheck = { type: string; prompt: string; options?: string[]; answer: string; explanation: string };
 type Reference = { reference_code: string; title: string; source_url: string | null; citation_label: string };

export function LessonReader({ lesson, references, subjectCode, coverageSlug, previousHref, nextHref, initiallyBookmarked, initialNote, objectiveCognitiveMappings = [], knowledgeCheckMappings = [], pqfMappings = [] }: {
  lesson: {
    id: string;
    title: string;
    introduction: string;
    learning_objectives: unknown;
    sections: unknown;
    key_terms: unknown;
    review_points: unknown;
    summary: string;
    knowledge_checks: unknown;
    source_version: number;
  };
  references: Reference[];
  subjectCode: string;
  coverageSlug: string;
  previousHref?: string;
  nextHref?: string;
  initiallyBookmarked: boolean;
  initialNote: string;
  objectiveCognitiveMappings?: Array<{ objectiveIndex: number; objectiveText: string; status: string; levelCode: string | null; levelName: string | null; rationale: string }>;
  knowledgeCheckMappings?: Array<{ checkIndex: number; prompt: string; questionType: string; status: string; levelCode: string | null; levelName: string | null; rationale: string }>;
  pqfMappings?: Array<{ domainCode: string; domainName: string; pqfLevel: number; status: string; evidenceBasis: string; verificationStatus: string }>;
}) {
  const [textSize, setTextSize] = useState("base");
  const [search, setSearch] = useState("");
  const [bookmarked, setBookmarked] = useState(initiallyBookmarked);
  const [note, setNote] = useState(initialNote);
  const [message, setMessage] = useState("");
  const [practiceSessionId, setPracticeSessionId] = useState("");

  const sections = lesson.sections as LessonSection[];
  const terms = lesson.key_terms as KeyTerm[];
  const objectives = lesson.learning_objectives as string[];
  const reviewPoints = lesson.review_points as string[];
  const checks = lesson.knowledge_checks as KnowledgeCheck[];
  const text = useMemo(() => [lesson.title, lesson.introduction, ...sections.map((section) => `${section.heading} ${section.body}`), lesson.summary].join(" ").toLowerCase(), [lesson, sections]);

  async function saveProgress(completed: boolean) {
    const result = await updateLessonProgress({ lessonId: lesson.id, completed, progressPercent: completed ? 100 : 25, position: { section: "reader" } });
    setMessage(result.error ?? (completed ? "Lesson marked complete." : "Reading position saved."));
  }

  async function bookmark() {
    const result = await toggleLessonBookmark(lesson.id);
    if (!result.error) setBookmarked(Boolean(result.bookmarked));
    setMessage(result.error ?? (bookmarked ? "Bookmark removed." : "Bookmark added."));
  }

  async function startPractice() {
    const result = await practiceLesson(lesson.id);
    if (result.sessionId) setPracticeSessionId(result.sessionId);
    setMessage(result.error ?? "Pre-authored practice session created.");
  }

  async function persistNote() {
    const result = await saveLessonNote(lesson.id, note);
    setMessage(result.error ?? "Private note saved.");
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/library/${subjectCode}/${coverageSlug}`} className="text-sm font-semibold text-highlight underline underline-offset-4">Back to coverage</Link>
        <div className="flex items-center gap-2">
          <label className="flex h-10 items-center gap-2 rounded-md border border-border px-3 text-xs text-secondary"><Type size={15} /><span className="sr-only">Reading text size</span><select value={textSize} onChange={(event) => setTextSize(event.target.value)} className="bg-card text-primary outline-none"><option value="sm">Small</option><option value="base">Normal</option><option value="lg">Large</option></select></label>
          <button type="button" onClick={bookmark} className={`grid size-10 place-items-center rounded-md border ${bookmarked ? "border-highlight bg-highlight/10 text-highlight" : "border-border text-secondary"}`} aria-label={bookmarked ? "Remove bookmark" : "Bookmark lesson"}><Bookmark size={17} fill={bookmarked ? "currentColor" : "none"} /></button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="rounded-lg border border-border bg-card px-5 py-6 sm:px-8 sm:py-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Built-in review lesson</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight text-primary">{lesson.title}</h1>
          <p className="mt-4 text-sm leading-7 text-secondary">{lesson.introduction}</p>

          <label className="mt-6 flex h-11 items-center gap-2 rounded-md border border-border bg-background/40 px-3"><Search size={16} className="text-secondary" /><span className="sr-only">Search within lesson</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this lesson" className="w-full bg-transparent text-sm text-primary outline-none placeholder:text-secondary" /></label>

          {search && !text.includes(search.toLowerCase()) ? <p className="mt-3 text-xs text-warning">No matching text on this page.</p> : null}

          <section className="mt-8" aria-labelledby="objectives-heading"><h2 id="objectives-heading" className="text-xl font-semibold text-primary">Learning objectives</h2><ul className="mt-3 grid gap-2">{objectives.map((objective) => <li key={objective} className="flex gap-2 text-sm leading-6 text-secondary"><Check className="mt-1 shrink-0 text-success" size={14} />{objective}</li>)}</ul></section>

          <section className="mt-6 rounded-lg border border-border bg-background/30 p-4" aria-labelledby="cognitive-objective-heading">
            <h2 id="cognitive-objective-heading" className="text-sm font-semibold text-primary">Cognitive and PQF alignment</h2>
            <p className="mt-1 text-xs text-secondary">Deterministic classifications are suggestions, not academic verification or a PQF qualification.</p>
            {objectiveCognitiveMappings.length ? <ul className="mt-3 grid gap-2">{objectiveCognitiveMappings.map((mapping) => <li key={mapping.objectiveIndex} className="rounded-md border border-border/70 px-3 py-2"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-primary">{mapping.objectiveText}</span><span className="text-[11px] text-highlight">{mapping.levelName ?? "Unclassified"} · {mapping.status.replaceAll("_", " ")}</span></div></li>)}</ul> : <p className="mt-3 text-xs text-secondary">No objective classification is available yet.</p>}
            {pqfMappings.length ? <div className="mt-3 flex flex-wrap gap-2">{pqfMappings.map((mapping) => <span key={mapping.domainCode} className="rounded-md border border-border px-2 py-1 text-[10px] text-secondary">PQF Level {mapping.pqfLevel} · {mapping.domainName} · {mapping.verificationStatus}</span>)}</div> : null}
          </section>

          <div className={`mt-8 ${textSize === "sm" ? "text-[13px]" : textSize === "lg" ? "text-[18px]" : "text-[15px]"}`}>
            {sections.map((section) => (
              <section key={section.heading} className="mt-8 scroll-mt-24"><h2 className="text-xl font-semibold text-primary">{section.heading}</h2><p className="mt-3 leading-7 text-secondary">{section.body}</p></section>
            ))}

            <section className="mt-8"><h2 className="text-xl font-semibold text-primary">Key terms</h2><dl className="mt-3 grid gap-3">{terms.map((term) => <div key={term.term} className="rounded-md border border-border/70 bg-background/30 px-4 py-3"><dt className="font-semibold text-primary">{term.term}</dt><dd className="mt-1 text-sm leading-6 text-secondary">{term.definition}</dd></div>)}</dl></section>

            <section className="mt-8"><h2 className="text-xl font-semibold text-primary">Board review points</h2><ul className="mt-3 grid gap-2">{reviewPoints.map((point) => <li key={point} className="rounded-md border-l-2 border-highlight bg-highlight/5 px-4 py-3 leading-6 text-secondary">{point}</li>)}</ul></section>

            <section className="mt-8"><h2 className="text-xl font-semibold text-primary">Lesson summary</h2><p className="mt-3 leading-7 text-secondary">{lesson.summary}</p></section>

            <section className="mt-8"><h2 className="text-xl font-semibold text-primary">Knowledge checks</h2><div className="mt-3 grid gap-3">{checks.map((check, index) => {
              const mapping = knowledgeCheckMappings.find((item) => item.checkIndex === index + 1);
              return <details key={check.prompt} className="rounded-md border border-border bg-background/30 p-4"><summary className="cursor-pointer font-medium text-primary">{check.prompt}</summary>{mapping ? <p className="mt-2 text-[11px] text-highlight">{mapping.levelName ?? "Unclassified"} · {mapping.status.replaceAll("_", " ")}</p> : null}{check.options ? <ul className="mt-3 list-disc pl-5 text-sm text-secondary">{check.options.map((option) => <li key={option}>{option}</li>)}</ul> : null}<p className="mt-3 text-sm text-secondary"><strong className="text-primary">Answer:</strong> {check.answer}. {check.explanation}</p></details>;
            })}</div></section>

            <section className="mt-8"><h2 className="text-xl font-semibold text-primary">References</h2><ul className="mt-3 grid gap-2">{references.map((reference) => <li key={reference.reference_code} className="text-sm text-secondary"><span className="font-medium text-primary">{reference.citation_label}</span>{reference.source_url ? <> - <a href={reference.source_url} target="_blank" rel="noreferrer" className="text-highlight underline underline-offset-2">{reference.title}</a></> : null}</li>)}</ul><p className="mt-3 text-xs text-secondary">Source version {lesson.source_version}. Verify amendments and current official texts before citation.</p></section>
          </div>

          <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-border pt-5">{previousHref ? <Link href={previousHref} className="h-10 rounded-md border border-border px-4 py-2 text-sm text-secondary">Previous lesson</Link> : <span />}{nextHref ? <Link href={nextHref} className="h-10 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-primary">Next lesson</Link> : null}</div>
        </article>

        <aside className="space-y-4">
          <section className="rounded-lg border border-border bg-card p-4"><h2 className="text-sm font-semibold text-primary">Reading</h2><button type="button" onClick={startPractice} className="mt-3 h-9 w-full rounded-md bg-accent text-xs font-semibold text-primary">Practice This Lesson</button>{practiceSessionId ? <Link href={`/review/${practiceSessionId}`} className="mt-2 flex h-9 w-full items-center justify-center rounded-md border border-border text-xs text-highlight">Open practice session</Link> : null}<button type="button" onClick={() => saveProgress(false)} className="mt-3 h-9 w-full rounded-md border border-border text-xs text-secondary">Save position</button><button type="button" onClick={() => saveProgress(true)} className="mt-2 h-9 w-full rounded-md bg-accent text-xs font-semibold text-primary">Mark completed</button></section>
          <section className="rounded-lg border border-border bg-card p-4"><label htmlFor="lesson-note" className="text-sm font-semibold text-primary">Private note</label><textarea id="lesson-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={10000} rows={7} className="mt-3 w-full resize-y rounded-md border border-border bg-background/40 p-3 text-sm text-primary outline-none focus:border-accent" placeholder="Write a private note..." /><button type="button" onClick={persistNote} className="mt-2 h-9 w-full rounded-md border border-border text-xs text-secondary">Save note</button></section>
          {message ? <p role="status" className="text-xs text-highlight">{message}</p> : null}
        </aside>
      </div>
    </main>
  );
}
