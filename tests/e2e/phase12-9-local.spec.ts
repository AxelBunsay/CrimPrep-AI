import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { analyzeAdaptive, localDate, type Evidence, type Target } from "../../src/lib/analytics/adaptive";
test.skip(process.env.PHASE129_LOCAL_TEST !== "true", "Authorized local instance A only");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = () => createClient("http://127.0.0.1:56001", process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
const client = () => createClient("http://127.0.0.1:56001", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
async function login(page: Page, email: string, password: string) { await page.goto("/login"); await page.getByLabel("Email address").fill(email); await page.getByLabel("Password", { exact: true }).fill(password); await page.getByRole("button", { name: "Sign in", exact: true }).click(); await page.waitForURL(/dashboard/); }
async function finish(page: Page) { await page.getByRole("button", { name: /^Question \d+,/ }).last().click(); await page.getByRole("button", { name: "Submit assessment", exact: true }).click(); await page.getByRole("button", { name: "Confirm submission" }).click(); await page.waitForURL(/results$/); }
async function bundle(db: SupabaseClient, id: string) { const r = await db.rpc("read_adaptive_bundle", { p_owner: id }); expect(r.error).toBeNull(); return r.data; }
async function start(db: SupabaseClient, id: string, session: string) { const r = await db.rpc("start_assessment_attempt", { p_owner_id: id, p_review_session_id: session, p_mode_code: "learning" }); expect(r.error).toBeNull(); expect(r.data.ok).toBe(true); return r.data.attemptId as string; }
test("adaptive feedback, targeted review, safe planning and owner isolation", async ({ page, browser }) => {
    const db = admin(), owner = client(), other = client(), created: string[] = [];
    const tag = crypto.randomUUID(), password = `Synthetic-${tag}-A1!`, email = `adaptive-${tag}@example.test`, otherEmail = `adaptive-empty-${tag}@example.test`;
    const outsiderPage = await browser.newPage();
    try {
        for (const address of [email, otherEmail]) {
            const r = await db.auth.admin.createUser({ email: address, password, email_confirm: true });
            expect(r.error).toBeNull();
            created.push(r.data.user!.id);
        }
        const [id, otherId] = created;
        expect((await db.from("adaptive_test_owners").insert({ owner_id: id })).error).toBeNull();
        expect((await owner.auth.signInWithPassword({ email, password })).error).toBeNull();
        expect((await other.auth.signInWithPassword({ email: otherEmail, password })).error).toBeNull();
        await login(page, email, password);
        await login(outsiderPage, otherEmail, password);
        await outsiderPage.goto("/adaptive");
        await expect(outsiderPage.getByText("No finalized objective evidence yet.", { exact: false })).toBeVisible();
        await expect(outsiderPage.getByText("unassessed coverage", { exact: true }).first()).toBeVisible();
        await expect(outsiderPage.getByText("Synthetic test workspace.", { exact: false })).toHaveCount(0);
        await page.goto("/adaptive");
        await expect(page.getByRole("status").filter({ hasText: "Synthetic test workspace" })).toBeVisible();
        await expect(page.getByText("No academically approved and published mock questions are available.", { exact: false })).toBeVisible();
        const empty = await bundle(db, id);
        expect(empty.eligible).toBe(0);
        expect(empty.events).toEqual([]);
        const subj = empty.subjects.find((s: {
            weight: number;
        }) => Number(s.weight) === 20);
        expect(subj).toBeTruthy();
        const lesson = empty.lessons.find((l: {
            subjectId: string;
            competencyIds: string[];
        }) => l.subjectId === subj.id && l.competencyIds.length);
        expect(lesson).toBeTruthy();
        const practice = await owner.rpc("create_lesson_practice", { p_lesson_id: lesson.id });
        expect(practice.error).toBeNull();
        expect(practice.data.ok).toBe(true);
        const session = practice.data.sessionId;
        const seed = await db.from("generated_questions").select("*").eq("owner_id", id).eq("review_session_id", session).eq("question_type", "true_false").limit(1).single();
        expect(seed.error).toBeNull();
        // Isolated private snapshots, explicitly synthetic. No shared question or academic approval is created.
        expect((await db.from("generated_questions").delete().eq("owner_id", id).eq("review_session_id", session)).error).toBeNull();
        const { id: seedId, created_at: seedDate, ...template } = seed.data!;
        expect(seedId).toBeTruthy();
        expect(seedDate).toBeTruthy();
        for (let i = 0; i < 4; i++) {
            const q = await db.from("generated_questions").insert({ ...template, question_payload: { ...template.question_payload, question: `Synthetic software fixture ${i}: the test label is Alpha.`, prompt: undefined, synthetic: true }, created_at: new Date(Date.now() + i).toISOString() }).select("id").single();
            expect(q.error).toBeNull();
            expect((await db.from("generated_question_answers").insert({ owner_id: id, question_id: q.data!.id, answer_payload: { correctAnswer: true, explanation: "Synthetic software assertion only." } })).error).toBeNull();
        }
        const unfinished = await start(db, id, session);
        expect((await bundle(db, id)).events).toEqual([]);
        const finalized: string[] = [];
        for (let n = 0; n < 2; n++) {
            const attempt = n === 0 ? unfinished : await start(db, id, session);
            finalized.push(attempt);
            const qs = await owner.from("assessment_attempt_questions").select("id,question_order,competency_id").eq("attempt_id", attempt).order("question_order");
            expect(qs.error).toBeNull();
            expect(qs.data).toHaveLength(4);
            expect(qs.data![0].competency_id).toBeTruthy();
            for (const q of qs.data!.slice(0, 3)) {
                const r = await db.rpc("save_assessment_response", { p_owner_id: id, p_attempt_id: attempt, p_attempt_question_id: q.id, p_response_payload: "false", p_is_flagged: false });
                expect(r.error).toBeNull();
                expect(r.data.ok).toBe(true);
            }
            await page.goto(`/assessments/${attempt}`);
            await finish(page);
        }
        const baseline = await bundle(db, id);
        expect(baseline.events).toHaveLength(8);
        expect(baseline.events.filter((e: Evidence) => e.outcome === "unanswered")).toHaveLength(2);
        expect(baseline.events.every((e: Evidence) => e.synthetic)).toBe(true);
        const t: Target = { id: subj.id, kind: "subject", label: subj.label, subjectId: subj.id, weight: 20, lessonIds: [lesson.id] };
        const before = analyzeAdaptive(baseline.events, [t], baseline.asOf, true).analyses[0];
        expect(before.score).toBe(78.13);
        expect(before.unique).toBe(3);
        expect(before.recurring).toBe(3);
        expect(before.state).toBe("demonstrated_weakness");
        expect(analyzeAdaptive(baseline.events, [t], baseline.asOf).evidence).toEqual([]);
        await page.goto("/adaptive");
        const subjectRow = page.getByTestId(`adaptive-subject-${subj.id}`);
        await expect(subjectRow).toContainText("demonstrated weakness");
        await expect(subjectRow).toContainText("78.13");
        await subjectRow.locator("summary").click();
        await expect(subjectRow).toContainText("error 35, recurrence 25");
        await expect(subjectRow).toContainText("2 unanswered are excluded");
        const competency = baseline.events[0].competencyId;
        await expect(page.getByTestId(`adaptive-competency-${competency}`)).toContainText("demonstrated weakness");
        // Historical snapshots must survive reading, planning and new performance evidence unchanged.
        const historical = await owner.from("assessment_objective_scores").select("*").in("attempt_id", finalized).order("attempt_question_id");
        expect(historical.error).toBeNull();
        const ratings = await owner.from("assessment_rating_snapshots").select("*").in("attempt_id", finalized).order("id");
        expect(ratings.error).toBeNull();
        expect(ratings.data).toHaveLength(2);
        const snapshots = await owner.from("assessment_attempt_questions").select("*").in("attempt_id", finalized).order("id");
        expect(snapshots.error).toBeNull();
        // Recommendations navigate to real curriculum resources and owner-selected due decks.
        await page.getByRole("link", { name: "Open lesson", exact: true }).first().click();
        await expect(page).toHaveURL(/\/library\//);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.goto("/adaptive");
        await page.getByRole("button", { name: "Start learning practice", exact: true }).first().click();
        await expect(page).toHaveURL(/\/review\/[a-f0-9-]+$/);
        await expect(page.getByRole("button", { name: "Start Learning Mode" })).toBeVisible();
        await page.goto("/flashcards");
        await page.getByLabel("New deck").fill("Adaptive due deck");
        await page.getByRole("button", { name: "Create deck", exact: true }).click();
        await page.getByRole("textbox", { name: "Front", exact: true }).fill("Synthetic adaptive recall prompt");
        await page.getByRole("textbox", { name: "Back", exact: true }).fill("Synthetic adaptive recall answer");
        await page.getByRole("button", { name: "Add card", exact: true }).click();
        await expect(page.getByText("Flashcard saved.", { exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Reveal answer", exact: true })).toBeVisible();
        await page.goto("/adaptive");
        await page.getByRole("link", { name: "Review due flashcards", exact: true }).first().click();
        await expect(page).toHaveURL(/\/flashcards\?deck=/);
        await expect(page.getByText("Synthetic adaptive recall prompt", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Reveal answer" }).click();
        await page.getByRole("button", { name: "Good", exact: true }).click();
        await expect(page.getByRole("status")).toContainText("Scheduled for");
        await page.goto("/adaptive");
        await page.getByLabel("Daily study minutes", { exact: true }).fill("30");
        await page.getByLabel("Activity minutes", { exact: true }).fill("10");
        for (const name of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])
            await page.getByLabel(name, { exact: true }).check();
        await page.getByRole("button", { name: "Generate weekly plan" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Review plan updated" })).toBeVisible();
        await expect.poll(async () => (await bundle(db, id)).revision).toBe(1);
        let planned = await bundle(db, id);
        const today = localDate(planned.asOf, "Asia/Manila");
        const first = planned.items.find((i: {
            scheduled_on: string;
        }) => i.scheduled_on === today);
        expect(first).toBeTruthy();
        await page.getByTestId(`plan-${first.id}`).getByRole("button", { name: "Mark completed" }).click();
        await expect(page.getByTestId(`plan-${first.id}`)).toContainText("Status: completed");
        await expect.poll(async () => (await bundle(db, id)).revision).toBe(2);
        planned = await bundle(db, id);
        const pending = planned.items.find((i: {
            status: string;
        }) => i.status === "planned");
        const moved = new Date(today + "T12:00:00Z");
        moved.setUTCDate(moved.getUTCDate() + 8);
        const moveDate = moved.toISOString().slice(0, 10);
        const item = page.getByTestId(`plan-${pending.id}`);
        await item.getByLabel("Review date").fill(moveDate);
        await item.getByLabel("Minutes", { exact: true }).fill("15");
        await item.getByRole("button", { name: "Postpone / reschedule" }).click();
        await expect(page.getByTestId(`plan-${pending.id}`)).toContainText(`${moveDate} · 15 minutes`);
        await expect(page.getByTestId(`plan-${pending.id}`)).toContainText("Status: postponed");
        await expect.poll(async () => (await bundle(db, id)).revision).toBe(3);
        await page.getByRole("button", { name: "Generate weekly plan" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Review plan updated" })).toBeVisible();
        await expect.poll(async () => (await bundle(db, id)).revision).toBe(4);
        planned = await bundle(db, id);
        expect(planned.items.find((i: {
            id: string;
        }) => i.id === first.id).status).toBe("completed");
        expect(planned.items.find((i: {
            id: string;
        }) => i.id === pending.id).status).toBe("postponed");
        expect(planned.events).toEqual(baseline.events);
        expect(planned.flashcardHistory).toHaveLength(1);
        for (const date of new Set<string>(planned.items.filter((i: {
            status: string;
        }) => ["planned", "postponed", "completed"].includes(i.status)).map((i: {
            scheduled_on: string;
        }) => i.scheduled_on))) {
            const day = planned.items.filter((i: {
                scheduled_on: string;
                status: string;
            }) => i.scheduled_on === date && ["planned", "postponed", "completed"].includes(i.status));
            expect(day.reduce((n: number, i: {
                minutes: number;
            }) => n + i.minutes, 0) + (day.length - 1) * 5).toBeLessThanOrEqual(30);
        }
        const concurrent = planned.items.find((i: {
            status: string;
        }) => i.status === "planned");
        const races = await Promise.all([1, 2].map(() => db.rpc("mutate_adaptive_plan", { p_owner: id, p_expected: planned.revision, p_action: "skip", p_item: concurrent.id })));
        expect(races.every(r => !r.error)).toBe(true);
        expect(races.filter(r => r.data.ok)).toHaveLength(1);
        expect(races.filter(r => r.data.error === "stale_plan")).toHaveLength(1);
        for (const table of ["adaptive_plan_state", "adaptive_plan_items", "adaptive_plan_history", "adaptive_test_owners"]) {
            expect((await other.from(table).select("*").eq("owner_id", id)).data).toEqual([]);
            expect((await owner.from(table).insert({ owner_id: id })).error).not.toBeNull();
        }
        expect((await owner.rpc("read_adaptive_bundle", { p_owner: otherId })).error).not.toBeNull();
        expect((await owner.rpc("mutate_adaptive_plan", { p_owner: id, p_expected: 5, p_action: "skip", p_item: pending.id })).error).not.toBeNull();
        expect((await other.from("assessment_attempt_answer_keys").select("*").eq("owner_id", id)).data ?? []).toEqual([]);
        expect((await other.from("assessment_objective_scores").update({ is_correct: true }).eq("owner_id", id)).error).not.toBeNull();
        expect((await db.rpc("mutate_adaptive_plan", { p_owner: otherId, p_expected: 0, p_action: "complete", p_item: first.id })).error).not.toBeNull();
        await outsiderPage.goto("/adaptive");
        await expect(outsiderPage.getByText("No finalized objective evidence yet.", { exact: false })).toBeVisible();
        await expect(outsiderPage.getByText("Adaptive due deck", { exact: false })).toHaveCount(0);
        expect((await db.rpc("create_mock_examination", { p_owner: id, p_count: 6, p_minutes: 30 })).data.error).toBe("insufficient_questions");
        expect((await owner.from("question_quality_reviewers").insert({ user_id: id, scope: "academic" })).error).not.toBeNull();
        // Three distinct mistakes, through the existing targeted retry workflow. Each retry has
        // a fresh generated UUID but must retain the original content identity.
        for (let i = 0; i < 3; i++) {
            await page.goto("/adaptive");
            await page.getByRole("button", { name: "Retry this mistake", exact: true }).first().click();
            await page.getByRole("button", { name: "Start Learning Mode", exact: true }).click();
            await page.waitForURL(/assessments\/[a-f0-9-]+$/);
            await page.getByRole("radio", { name: /^true$/i }).check();
            await page.getByRole("button", { name: "Save response", exact: true }).click();
            await expect(page.getByText("Correct", { exact: true })).toBeVisible();
            await finish(page);
        }
        const after = await bundle(db, id);
        const improved = analyzeAdaptive(after.events, [t], after.asOf, true).analyses[0];
        expect(improved.score).toBe(43.13);
        expect(improved.state).toBe("demonstrated_improvement");
        expect(improved.unique).toBe(3);
        expect(improved.confidence).toBe("limited evidence");
        expect(improved.change).toBe(1);
        await page.goto("/adaptive");
        await expect(page.getByTestId(`adaptive-subject-${subj.id}`)).toContainText("demonstrated improvement");
        await expect(page.getByTestId(`adaptive-subject-${subj.id}`)).toContainText("43.13");
        await expect(page.getByText("100.0 percentage-point improvement", { exact: false })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Today\'s recommended activities", exact: true }).locator("..").getByRole("button", { name: "Retry this mistake", exact: true })).toHaveCount(0);
        await page.reload();
        await page.reload();
        expect((await bundle(db, id)).events).toEqual(after.events);
        const eventCounts = await owner.from("learning_events").select("attempt_question_id").eq("event_type", "objective_answer");
        expect(eventCounts.error).toBeNull();
        expect(new Set(eventCounts.data!.map(e => e.attempt_question_id)).size).toBe(eventCounts.data!.length);
        expect((await owner.from("assessment_objective_scores").select("*").in("attempt_id", finalized).order("attempt_question_id")).data).toEqual(historical.data);
        expect((await owner.from("assessment_rating_snapshots").select("*").in("attempt_id", finalized).order("id")).data).toEqual(ratings.data);
        expect((await owner.from("assessment_attempt_questions").select("*").in("attempt_id", finalized).order("id")).data).toEqual(snapshots.data);
        await page.goto("/analytics");
        await expect(page.getByText("demonstrated improvement", { exact: true })).toBeVisible();
        await expect(page.getByRole("link", { name: "Open Adaptive Review" })).toBeVisible();
        expect((await db.from("question_quality_reviewers").select("user_id").in("user_id", created)).data).toEqual([]);
        expect((await db.from("question_quality_versions").select("id").in("test_owner", created)).data).toEqual([]);
    }
    finally {
        await page.close();
        await outsiderPage.close();
        await owner.auth.signOut();
        await other.auth.signOut();
        for (const id of created.reverse()) {
            let r = await db.auth.admin.deleteUser(id);
            for (let retry = 0; r.error && retry < 2; retry++) {
                await new Promise(resolve => setTimeout(resolve, 200));
                r = await db.auth.admin.deleteUser(id);
            }
            if (r.error)
                throw r.error;
        }
    }
});
