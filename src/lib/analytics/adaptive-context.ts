import "server-only";
import { z } from "zod";
import { createTrustedServerClient } from "@/lib/supabase/server";
import { analyzeAdaptive, type Target, type Evidence, type Activity, type PlanPreferences } from "./adaptive";
const id = z.string();
const evidenceSchema = z.object({ id, attemptId: id, identity: z.string(), revisionIds: z.array(id), at: z.string().datetime({ offset: true }), outcome: z.enum(["correct", "incorrect", "unanswered", "pending", "ungraded"]), subjectId: id.nullable(), coverageId: id.nullable(), competencyId: id.nullable(), bloomId: id.nullable(), lessonIds: z.array(id), synthetic: z.boolean(), mode: z.string(), source: z.string() });
type Catalog = {
    id: string;
    label: string;
    subjectId: string;
};
type Lesson = Catalog & {
    coverageId: string;
    competencyIds: string[];
    href: string;
};
export type StoredAdaptiveItem = {
    id: string;
    scheduled_on: string;
    minutes: number;
    status: string;
    activity: Activity;
    model_version: string;
};
export type AdaptiveBundle = {
    asOf: string;
    syntheticOwner: boolean;
    events: Evidence[];
    subjects: Array<{
        id: string;
        label: string;
        weight: number;
    }>;
    coverage: Catalog[];
    competencies: Catalog[];
    blooms: Array<{
        id: string;
        label: string;
    }>;
    lessons: Lesson[];
    flashcards: Array<{
        id: string;
        deckId: string;
        title: string;
        dueAt: string;
        outcome: string | null;
        lessonId: string | null;
    }>;
    flashcardHistory: Array<{
        id: string;
        cardId: string;
        outcome: string;
        at: string;
    }>;
    lessonProgress: Array<{
        lessonId: string;
        completed: boolean;
        at: string;
    }>;
    notes: Array<{
        id: string;
        title: string;
    }>;
    eligible: number;
    revision: number;
    plan: null | {
        daily_minutes: number;
        preferred_weekdays: number[];
        review_length_minutes: number;
        timezone: string;
    };
    items: StoredAdaptiveItem[];
    history: Array<{
        id: string;
        revision: number;
        action: string;
        occurred_at: string;
    }>;
};
export async function loadAdaptiveForOwner(ownerId: string) {
    const trusted = createTrustedServerClient();
    if (!trusted)
        throw new Error("Adaptive service unavailable");
    const { data, error } = await trusted.rpc("read_adaptive_bundle", { p_owner: ownerId });
    if (error || !data)
        throw new Error("Adaptive evidence could not be read completely");
    const bundle = data as AdaptiveBundle;
    bundle.events = z.array(evidenceSchema).parse(bundle.events);
    const weight = (subjectId: string | null) => bundle.subjects.find(s => s.id === subjectId)?.weight ?? 0;
    const targets: Target[] = [{ id: "overall", kind: "overall", label: "Overall objective practice", subjectId: null, weight: 0, lessonIds: [] },
        ...bundle.subjects.map(s => ({ id: s.id, kind: "subject" as const, label: s.label, subjectId: s.id, weight: Number(s.weight), lessonIds: bundle.lessons.filter(l => l.subjectId === s.id).map(l => l.id) })),
        ...bundle.coverage.map(c => ({ ...c, kind: "coverage" as const, weight: weight(c.subjectId), lessonIds: bundle.lessons.filter(l => l.coverageId === c.id).map(l => l.id) })),
        ...bundle.competencies.map(c => ({ ...c, kind: "competency" as const, weight: weight(c.subjectId), lessonIds: bundle.lessons.filter(l => l.competencyIds.includes(c.id)).map(l => l.id) })),
        ...bundle.blooms.map(b => ({ ...b, kind: "bloom" as const, subjectId: null, weight: 0, lessonIds: [] })),
        ...bundle.lessons.map(l => ({ ...l, kind: "lesson" as const, weight: weight(l.subjectId), lessonIds: [l.id] }))];
    const analysis = analyzeAdaptive(bundle.events, targets, bundle.asOf, bundle.syntheticOwner);
    const activities: Activity[] = [];
    const lessonSeen = new Set<string>();
    for (const a of analysis.analyses.filter(a => a.kind === "competency" || a.kind === "subject")) {
        const lesson = bundle.lessons.find(l => a.lessonIds.includes(l.id) && !lessonSeen.has(l.coverageId));
        if (!lesson)
            continue;
        lessonSeen.add(lesson.coverageId);
        activities.push({ key: `lesson:${lesson.id}`, kind: "lesson", resourceId: lesson.id, subjectId: lesson.subjectId, title: lesson.label, href: lesson.href, score: a.category === "observed" ? 100 + a.score : a.score, reason: `${a.state.replaceAll("_", " ")}: ${a.explanation} Heuristic priority ${a.score}/100 (${analysis.version}).` });
    }
    const decks = new Set<string>();
    for (const f of bundle.flashcards) {
        if (Date.parse(f.dueAt) > Date.parse(bundle.asOf) || decks.has(f.deckId))
            continue;
        decks.add(f.deckId);
        activities.push({ key: `flashcards:${f.deckId}`, kind: "flashcards", resourceId: f.deckId, subjectId: null, title: `Recall: ${f.title}`, href: `/flashcards?deck=${f.deckId}`, score: 110, reason: "Scheduled flashcards are due. Recall self-ratings do not establish objective mastery." });
    }
    for (const a of analysis.analyses.filter(a => a.kind === "subject")) {
        const mistake = a.mistakeIds[0];
        if (mistake)
            activities.push({ key: `mistake:${mistake}`, kind: "mistake", resourceId: mistake, subjectId: a.subjectId, title: `Mistake recovery: ${a.label}`, href: "/mistakes", score: 100 + a.score, reason: `${a.recurring} recurring mistake identities. Retrying an identical question does not add independent evidence.` });
    }
    for (const n of [...bundle.notes].sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id)).slice(0, 3))
        activities.push({ key: `note:${n.id}`, kind: "note", resourceId: n.id, subjectId: null, title: `Private note: ${n.title}`, href: "/notes", score: 5, reason: "Optional review of your own approved private note; not graded mastery evidence." });
    const preferences: PlanPreferences = bundle.plan ? { dailyMinutes: bundle.plan.daily_minutes, weekdays: bundle.plan.preferred_weekdays, sessionMinutes: Math.min(60, bundle.plan.review_length_minutes), timezone: bundle.plan.timezone } : { dailyMinutes: 30, weekdays: [1, 2, 3, 4, 5], sessionMinutes: 10, timezone: "Asia/Manila" };
    return { bundle, analysis, activities, preferences, trusted };
}
