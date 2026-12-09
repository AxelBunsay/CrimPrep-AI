import { z } from "zod";
export const ADAPTIVE_MODEL = { version: "adaptive-v1", windowDays: 90, recentDays: 30, minimumIdentities: 3, minimumAttempts: 2, proficiencyIdentities: 8, proficiencyDays: 7, weights: { error: 35, recurrence: 25, overdue: 20, importance: 15, coverage: 5 } } as const;
export const priorityWeightsSchema = z.object({ error: z.number().min(0).max(100), recurrence: z.number().min(0).max(100), overdue: z.number().min(0).max(100), importance: z.number().min(0).max(100), coverage: z.number().min(0).max(100) }).refine(w => Object.values(w).reduce((a, b) => a + b, 0) === 100, "Weights must total 100");
export type Evidence = {
    id: string;
    attemptId: string;
    identity: string;
    revisionIds: string[];
    at: string;
    outcome: "correct" | "incorrect" | "unanswered" | "pending" | "ungraded";
    subjectId: string | null;
    coverageId: string | null;
    competencyId: string | null;
    bloomId: string | null;
    lessonIds: string[];
    synthetic: boolean;
    mode: string;
    source: string;
};
export type Target = {
    id: string;
    kind: "overall" | "subject" | "coverage" | "competency" | "bloom" | "lesson";
    label: string;
    subjectId: string | null;
    weight: number;
    lessonIds: string[];
};
export type PracticeState = "demonstrated_weakness" | "developing_competency" | "demonstrated_improvement" | "established_practice_proficiency" | "insufficient_evidence" | "unassessed_coverage";
const DAY = 86400000;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const round = (v: number) => Math.round(v * 100) / 100;
export function canonicalEvidence(events: Evidence[], asOf: string, syntheticContext = false) {
    const now = Date.parse(asOf);
    if (!Number.isFinite(now))
        throw new Error("Invalid evidence clock");
    const byId = new Map<string, Evidence>();
    for (const e of [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
        const time = Date.parse(e.at);
        if (!Number.isFinite(time) || time > now || now - time > ADAPTIVE_MODEL.windowDays * DAY || (!syntheticContext && e.synthetic))
            continue;
        if (!byId.has(e.id))
            byId.set(e.id, e);
    }
    return [...byId.values()];
}
export function analyzeTarget(target: Target, events: Evidence[], asOf: string, weights: Record<keyof typeof ADAPTIVE_MODEL.weights, number> = ADAPTIVE_MODEL.weights) {
    priorityWeightsSchema.parse(weights);
    const matches = (e: Evidence) => target.kind === "overall" ? true : target.kind === "lesson" ? e.lessonIds.includes(target.id) : e[({ subject: "subjectId", coverage: "coverageId", competency: "competencyId", bloom: "bloomId" } as const)[target.kind]] === target.id;
    const related = events.filter(matches), answered = related.filter(e => e.outcome === "correct" || e.outcome === "incorrect");
    const groups = new Map<string, Evidence[]>();
    for (const e of answered) {
        const list = groups.get(e.identity) ?? [];
        list.push(e);
        groups.set(e.identity, list);
    }
    const lists = [...groups.values()].map(es => es.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)));
    const latest = lists.map(es => es.at(-1)!);
    const unique = latest.length;
    const accuracy = unique ? latest.filter(e => e.outcome === "correct").length / unique : null;
    const attempts = new Set(answered.map(e => e.attemptId)).size;
    const days = new Set(answered.map(e => e.at.slice(0, 10))).size;
    const recent = latest.filter(e => Date.parse(asOf) - Date.parse(e.at) <= ADAPTIVE_MODEL.recentDays * DAY);
    const recentAccuracy = recent.length ? recent.filter(e => e.outcome === "correct").length / recent.length : null;
    const recurring = lists.filter(es => new Set(es.filter(e => e.outcome === "incorrect").map(e => e.attemptId)).size >= 2);
    const pairs = lists.filter(es => es[0].attemptId !== es.at(-1)!.attemptId);
    const change = pairs.length >= 3 ? pairs.reduce((n, es) => n + Number(es.at(-1)!.outcome === "correct") - Number(es[0].outcome === "correct"), 0) / pairs.length : null;
    const delayed = lists.filter(es => Date.parse(es.at(-1)!.at) - Date.parse(es[0].at) >= 7 * DAY);
    const retention = delayed.length >= 3 ? delayed.filter(es => es.at(-1)!.outcome === "correct").length / delayed.length : null;
    const latestAt = latest.map(e => e.at).sort().at(-1) ?? null;
    const ageDays = latestAt ? (Date.parse(asOf) - Date.parse(latestAt)) / DAY : null;
    const spread = answered.length ? (Date.parse(answered.map(e => e.at).sort().at(-1)!) - Date.parse(answered.map(e => e.at).sort()[0])) / DAY : 0;
    const sufficient = unique >= 3 && attempts >= 2 && recent.length >= 3;
    let state: PracticeState = related.length ? "insufficient_evidence" : "unassessed_coverage";
    if (sufficient) {
        if (recentAccuracy! < 0.6)
            state = "demonstrated_weakness";
        else if (change !== null && change >= 0.2)
            state = "demonstrated_improvement";
        else if (recentAccuracy! >= 0.85 && unique >= 8 && days >= 3 && spread >= 7)
            state = "established_practice_proficiency";
        else
            state = "developing_competency";
    }
    const components = { error: recent.length >= 3 ? 1 - recentAccuracy! : null, recurrence: unique >= 3 ? recurring.length / unique : null, overdue: ageDays === null ? null : clamp((ageDays - 7) / 21), importance: clamp(target.weight / 20), coverage: 1 - clamp(unique / 8) };
    const contributions = Object.fromEntries(Object.entries(components).map(([key, value]) => [key, value === null ? 0 : round(value * weights[key as keyof typeof weights])])) as Record<keyof typeof components, number>;
    const score = round(Object.values(contributions).reduce((a, b) => a + b, 0));
    return { ...target, state, unique, attempts, days, accuracy, recentAccuracy, recentUnique: recent.length, recurring: recurring.length, change, pairedIdentities: pairs.length, retention, retentionIdentities: delayed.length, latestAt,
        unanswered: related.filter(e => e.outcome === "unanswered").length, pending: related.filter(e => e.outcome === "pending").length, ungraded: related.filter(e => e.outcome === "ungraded").length,
        observedAnswers: answered.length, confidence: unique >= 8 && days >= 3 && spread >= 7 ? "broader practice evidence" : "limited evidence", components, contributions, score,
        category: sufficient ? "observed" : "exploratory", mistakeIds: latest.filter(e => e.outcome === "incorrect").map(e => e.id),
        explanation: `${unique} distinct answered question identities across ${attempts} finalized attempts. ${related.filter(e => e.outcome === "unanswered").length} unanswered are excluded from accuracy. Repeated identities update observations but do not add independent evidence.`,
    };
}
export type Analysis = ReturnType<typeof analyzeTarget>;
export function analyzeAdaptive(events: Evidence[], targets: Target[], asOf: string, syntheticContext = false) {
    const evidence = canonicalEvidence(events, asOf, syntheticContext);
    const analyses = targets.map(t => analyzeTarget(t, evidence, asOf)).sort((a, b) => Number(b.category === "observed") - Number(a.category === "observed") || b.score - a.score || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
    return { version: ADAPTIVE_MODEL.version, evidence, analyses, observed: analyses.filter(a => a.category === "observed"), exploratory: analyses.filter(a => a.category === "exploratory") };
}
export const planPreferencesSchema = z.object({ dailyMinutes: z.coerce.number().int().min(10).max(240), weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine(a => new Set(a).size === a.length), sessionMinutes: z.coerce.number().int().min(5).max(60), timezone: z.string().max(100).refine(s => { try {
        new Intl.DateTimeFormat("en", { timeZone: s });
        return true;
    }
    catch {
        return false;
    } }) });
export type PlanPreferences = z.infer<typeof planPreferencesSchema>;
export type Activity = {
    key: string;
    kind: "lesson" | "flashcards" | "mistake" | "note";
    resourceId: string;
    subjectId: string | null;
    title: string;
    href: string;
    reason: string;
    score: number;
};
export type PlanItem = Activity & {
    date: string;
    minutes: number;
};
export function localDate(asOf: string, timezone: string) { return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(asOf)); }
export function generateAdaptiveWeek(activities: Activity[], preferences: PlanPreferences, asOf: string, reserved: Array<{
    date: string;
    minutes: number;
    key: string;
}> = []): PlanItem[] {
    const p = planPreferencesSchema.parse(preferences), today = localDate(asOf, p.timezone), items: PlanItem[] = [];
    const unique = [...new Map(activities.map(a => [a.key, a])).values()];
    const used = new Map<string, number>();
    const end = new Date(today + "T12:00:00Z");
    end.setUTCDate(end.getUTCDate() + 6);
    for (const booked of reserved.filter(r => r.date >= today && r.date <= end.toISOString().slice(0, 10)))
        used.set(booked.key, (used.get(booked.key) ?? 0) + 1);
    for (let offset = 0; offset < 7; offset++) {
        const day = new Date(today + "T12:00:00Z");
        day.setUTCDate(day.getUTCDate() + offset);
        if (!p.weekdays.includes(day.getUTCDay()))
            continue;
        const date = day.toISOString().slice(0, 10), booked = reserved.filter(r => r.date === date);
        let remaining = p.dailyMinutes - booked.reduce((n, r) => n + r.minutes, 0) - Math.max(0, booked.length - 1) * 5;
        let count = booked.length;
        const choices = [...unique].sort((a, b) => (used.get(a.key) ?? 0) - (used.get(b.key) ?? 0) || b.score - a.score || a.key.localeCompare(b.key));
        for (const activity of choices) {
            if ((used.get(activity.key) ?? 0) >= 2 || booked.some(r => r.key === activity.key))
                continue;
            const minutes = Math.min(p.sessionMinutes, remaining - (count ? 5 : 0));
            if (minutes < 5)
                break;
            items.push({ ...activity, date, minutes });
            used.set(activity.key, (used.get(activity.key) ?? 0) + 1);
            remaining -= minutes + (count ? 5 : 0);
            count++;
        }
    }
    return items;
}
