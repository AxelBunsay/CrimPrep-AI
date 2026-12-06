"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { saveAssessmentResponse, submitAssessmentAttempt, type AssessmentActionState } from "@/app/actions/assessment";
import type { AssessmentAnswer } from "@/lib/assessments/scoring";

export type AssessmentPlayerQuestion = {
  id: string;
  questionOrder: number;
  questionType: string;
  questionPayload: Record<string, unknown>;
  subjectLabel: string;
  possiblePoints: number;
  responsePayload: AssessmentAnswer;
  isFlagged: boolean;
  isCorrect: boolean | null;
  revealedCorrectAnswer: unknown;
  explanation: string | null;
};

type QuestionFeedback = NonNullable<AssessmentActionState>["feedback"];

export function AssessmentPlayer({
  attemptId,
  mode,
  deadlineAt,
  questions,
  mockExam = false,
  serverNow,
}: {
  attemptId: string;
  mode: "learning" | "exam";
  deadlineAt: string | null;
  questions: AssessmentPlayerQuestion[];
  mockExam?: boolean;
  serverNow?: number;
}) {
  const [clockOffset] = useState(() => serverNow ? serverNow - Date.now() : 0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const [pendingMockSaves, setPendingMockSaves] = useState(0);
  const failedMockSaves = useRef(new Set<string>());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState(() => Object.fromEntries(questions.map((question) => [question.id, question.responsePayload])));
  const [flags, setFlags] = useState(() => Object.fromEntries(questions.map((question) => [question.id, question.isFlagged])));
  const [feedbackByQuestion, setFeedbackByQuestion] = useState<Record<string, QuestionFeedback>>(() => Object.fromEntries(
    questions.filter((question) => question.isCorrect !== null).map((question) => [question.id, {
      answered: true,
      isCorrect: question.isCorrect,
      correctAnswer: question.revealedCorrectAnswer,
      correctAnswers: null,
      acceptedAlternatives: null,
      explanation: question.explanation,
    }]),
  ));
  const [saveState, setSaveState] = useState<AssessmentActionState>(undefined);
  const [saving, startSaveTransition] = useTransition();
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(() => deadlineAt ? Math.max(0, Math.ceil((Date.parse(deadlineAt) - (Date.now() + clockOffset)) / 1000)) : null);
  const responseFormRef = useRef<HTMLFormElement>(null);
  const timeoutFormRef = useRef<HTMLFormElement>(null);
  const previousQuestionRef = useRef<string | null>(null);
  const timeoutSubmittedRef = useRef(false);
  const currentQuestion = questions[currentIndex];
  const currentResponse = responses[currentQuestion.id] ?? null;
  const currentFlag = Boolean(flags[currentQuestion.id]);
  const answeredCount = questions.filter((question) => {
    const response = responses[question.id];
    return typeof response === "string" ? response.trim().length > 0 : Array.isArray(response) && response.length > 0;
  }).length;
  const percentComplete = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;

  useEffect(() => {
    if (!deadlineAt || mode !== "exam") return;
    const updateClock = () => {
      const next = Math.max(0, Math.ceil((Date.parse(deadlineAt) - (Date.now() + clockOffset)) / 1000));
      setRemainingSeconds(next);
      if (next === 0 && !timeoutSubmittedRef.current) {
        timeoutSubmittedRef.current = true;
        timeoutFormRef.current?.requestSubmit();
      }
    };
    updateClock();
    const interval = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(interval);
  }, [deadlineAt, mode, clockOffset]);

  useEffect(() => {
    if (mockExam) return;
    if (previousQuestionRef.current === currentQuestion.id) {
      const timeout = window.setTimeout(() => responseFormRef.current?.requestSubmit(), 650);
      return () => window.clearTimeout(timeout);
    }
    previousQuestionRef.current = currentQuestion.id;
  }, [currentQuestion.id, currentResponse, currentFlag, mockExam]);

  function setCurrentResponse(value: AssessmentAnswer) {
    setResponses((current) => ({ ...current, [currentQuestion.id]: value }));
    if (mockExam) queueSave(value, currentFlag);
  }

  function queueSave(value: AssessmentAnswer, flagged: boolean) {
    const data = new FormData();
    data.set("attemptId",attemptId); data.set("attemptQuestionId",currentQuestion.id);
    data.set("responsePayload",value === null ? "" : JSON.stringify(value)); data.set("isFlagged",String(flagged));
    setPendingMockSaves(n=>n+1);
    setSaveState(undefined);
    saveQueue.current = saveQueue.current.then(async () => {
      try { const result=await saveAssessmentResponse(undefined,data); if(result?.error) failedMockSaves.current.add(String(data.get("attemptQuestionId"))); else failedMockSaves.current.delete(String(data.get("attemptQuestionId"))); setSaveState(result); }
      catch { failedMockSaves.current.add(String(data.get("attemptQuestionId"))); setSaveState({error:"Response not saved. Check your connection and use Save response to retry."}); }
      finally { setPendingMockSaves(n=>n-1); }
    });
  }
  async function submitMock(form: FormData) {
    await saveQueue.current;
    if(failedMockSaves.current.size > 0 && form.get("forceExpired")!=="true") { setSaveState({error:"Some responses are not saved. Revisit those questions and save again before submitting."}); setShowSubmitConfirmation(false); return; }
    await submitAssessmentAttempt(form);
  }
  function handleResponseSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mockExam) { queueSave(currentResponse,currentFlag); return; }
    const formData = new FormData(event.currentTarget);
    startSaveTransition(async () => {
      const result = await saveAssessmentResponse(saveState, formData);
      setSaveState(result);
      const questionId = result?.attemptQuestionId;
      if (!questionId) return;
      const feedback = result.feedback;
      if (feedback) {
        setFeedbackByQuestion((current) => ({ ...current, [questionId]: feedback }));
      } else if (mode === "learning" && !hasResponse(currentResponse)) {
        setFeedbackByQuestion((current) => {
          const next = { ...current };
          delete next[questionId];
          return next;
        });
      }
    });
  }

  function moveTo(index: number) {
    responseFormRef.current?.requestSubmit();
    setCurrentIndex(index);
  }

  function renderAnswerControl() {
    const payload = currentQuestion.questionPayload;
    const payloadOptions = Array.isArray(payload.options) ? payload.options.filter((option): option is string => typeof option === "string") : [];
    const options = currentQuestion.questionType === "true_false" && payloadOptions.length === 0
      ? ["True", "False"]
      : payloadOptions;
    if (currentQuestion.questionType === "multiple_choice" || currentQuestion.questionType === "true_false") {
      return <fieldset className="grid gap-2" aria-label="Answer options">
        {options.map((option) => <label key={option} className="flex min-h-12 items-center gap-3 rounded-md border border-border px-3 text-sm text-primary">
          <input type="radio" name={`answer-${currentQuestion.id}`} value={option} checked={currentResponse === option}
            onChange={() => setCurrentResponse(option)} className="size-4 accent-violet-500" />{option}
        </label>)}
      </fieldset>;
    }
    if (currentQuestion.questionType === "multiple_response") {
      const selected = Array.isArray(currentResponse) ? currentResponse : [];
      return <fieldset className="grid gap-2" aria-label="Select all correct answers">
        {options.map((option) => <label key={option} className="flex min-h-12 items-center gap-3 rounded-md border border-border px-3 text-sm text-primary">
          <input type="checkbox" checked={selected.includes(option)} onChange={(event) => {
            setCurrentResponse(event.target.checked ? [...selected, option] : selected.filter((item) => item !== option));
          }} className="size-4 accent-violet-500" />{option}
        </label>)}
      </fieldset>;
    }
    if (currentQuestion.questionType === "essay") {
      return <textarea value={typeof currentResponse === "string" ? currentResponse : ""}
        onChange={(event) => setCurrentResponse(event.target.value)} rows={8} maxLength={12000}
        aria-label="Essay response" className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-primary" />;
    }
    return <textarea value={typeof currentResponse === "string" ? currentResponse : ""}
      onChange={(event) => setCurrentResponse(event.target.value)} rows={3} maxLength={5000}
      aria-label="Answer" className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-primary" />;
  }

  const feedback = feedbackByQuestion[currentQuestion.id];
  const savedMessage = saveState?.attemptQuestionId === currentQuestion.id ? saveState.message : undefined;
  const timeLabel = remainingSeconds === null ? null : `${Math.floor(remainingSeconds / 60).toString().padStart(2, "0")}:${(remainingSeconds % 60).toString().padStart(2, "0")}`;

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_250px]">
      <section className="grid content-start gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div><p className="text-xs font-semibold uppercase text-highlight">{mode === "learning" ? "Learning Mode" : "Exam Mode"}</p><p className="mt-1 text-sm text-secondary">Question {currentIndex + 1} of {questions.length}</p></div>
          {timeLabel ? <p aria-live="off" aria-label={`Time remaining ${timeLabel}`} className={`rounded-md border px-3 py-2 font-mono text-lg font-semibold tabular-nums ${remainingSeconds !== null && remainingSeconds <= 60 ? "border-error text-error" : "border-border text-primary"}`}>{timeLabel}</p> : null}
        </header>
        <div className="h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-label="Assessment progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentComplete}>
          <div className="h-full bg-accent transition-[width]" style={{ width: `${percentComplete}%` }} />
        </div>
        <article className="grid gap-5 rounded-lg border border-border bg-card p-5 sm:p-7">
          <div><p className="text-xs text-highlight">{currentQuestion.subjectLabel} · {currentQuestion.questionType.replaceAll("_", " ")}</p>
            <h1 className="mt-2 text-xl font-semibold text-primary">{String(currentQuestion.questionPayload.question ?? currentQuestion.questionPayload.prompt ?? "Assessment question")}</h1></div>
          <form onSubmit={handleResponseSubmit} ref={responseFormRef} className="grid gap-4">
            <input type="hidden" name="attemptId" value={attemptId} />
            <input type="hidden" name="attemptQuestionId" value={currentQuestion.id} />
            <input type="hidden" name="responsePayload" value={currentResponse === null ? "" : JSON.stringify(currentResponse)} />
            <input type="hidden" name="isFlagged" value={String(currentFlag)} />
            {renderAnswerControl()}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-secondary"><input type="checkbox" checked={currentFlag} onChange={(event) => {setFlags((current) => ({ ...current, [currentQuestion.id]: event.target.checked })); if(mockExam) queueSave(currentResponse,event.target.checked);}} className="size-4 accent-violet-500" />Flag for later review</label>
              <button type="submit" disabled={saving || pendingMockSaves > 0} className="h-10 rounded-md border border-border px-4 text-sm font-semibold text-primary disabled:opacity-50">{saving || pendingMockSaves > 0 ? "Saving…" : "Save response"}</button>
            </div>
            {saveState?.error && (mockExam || saveState.attemptQuestionId === currentQuestion.id) ? <p role="alert" className="text-sm text-error">{saveState.error}</p> : null}
            {savedMessage && pendingMockSaves === 0 ? <p role="status" className="text-sm text-success">{savedMessage}</p> : null}
            {feedback ? <div role="status" aria-live="polite" className="grid gap-2 rounded-md border border-border bg-background/60 p-4 text-sm">
              <p className={feedback.isCorrect ? "font-semibold text-success" : feedback.answered ? "font-semibold text-error" : "font-semibold text-warning"}>{!feedback.answered ? "Not answered" : feedback.isCorrect ? "Correct" : "Not quite"}</p>
              {feedback.answered ? <p className="text-primary">Answer: {formatAnswer(feedback.correctAnswers ?? feedback.correctAnswer ?? feedback.acceptedAlternatives)}</p> : null}
              {feedback.answered && feedback.explanation ? <p className="text-secondary">{feedback.explanation}</p> : null}
            </div> : null}
          </form>
          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <button type="button" disabled={currentIndex === 0} onClick={() => moveTo(currentIndex - 1)} className="h-10 rounded-md border border-border px-4 text-sm text-primary disabled:opacity-40">Previous</button>
            {currentIndex < questions.length - 1
              ? <button type="button" onClick={() => moveTo(currentIndex + 1)} className="h-10 rounded-md bg-accent px-4 text-sm font-semibold text-primary">Next question</button>
              : <button type="button" onClick={() => setShowSubmitConfirmation(true)} className="h-10 rounded-md bg-accent px-4 text-sm font-semibold text-primary">Submit assessment</button>}
          </div>
        </article>
      </section>
      <aside className="h-fit rounded-lg border border-border bg-card p-4" aria-label="Question navigator">
        <div className="flex items-baseline justify-between"><h2 className="text-sm font-semibold text-primary">Questions</h2><span className="text-xs text-secondary">{answeredCount}/{questions.length} answered</span></div>
        {mockExam && <div className="mt-3 grid gap-2" aria-label="Subject sections">{[...new Set(questions.map(q=>q.subjectLabel))].map(label=><button type="button" key={label} onClick={()=>moveTo(questions.findIndex(q=>q.subjectLabel===label))} className="text-left text-xs text-highlight">{label}</button>)}<button type="button" onClick={()=>setShowSubmitConfirmation(true)} className="rounded border border-border p-2 text-sm">Submit examination</button></div>}
        <ol className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-4">
          {questions.map((question, index) => {
            const response = responses[question.id];
            const answered = typeof response === "string" ? response.trim().length > 0 : Array.isArray(response) && response.length > 0;
            return <li key={question.id}><button type="button" aria-label={`Question ${index + 1}${answered ? ", answered" : ", unanswered"}${flags[question.id] ? ", flagged" : ""}`} aria-current={index === currentIndex ? "step" : undefined}
              onClick={() => moveTo(index)} className={`relative grid size-10 place-items-center rounded-md border text-sm ${index === currentIndex ? "border-highlight bg-accent/20 text-primary" : "border-border text-secondary"}`}>
              {index + 1}{flags[question.id] ? <span className="absolute -right-1 -top-1 size-2 rounded-full bg-warning" /> : null}
            </button></li>;
          })}
        </ol>
        {mode === "exam" ? <form action={mockExam ? submitMock : submitAssessmentAttempt} ref={timeoutFormRef} className="mt-4">
          <input type="hidden" name="attemptId" value={attemptId} />
          <input type="hidden" name="forceExpired" value="true" />
        </form> : null}
      </aside>
      {showSubmitConfirmation ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="submit-title" className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-xl">
          <h2 id="submit-title" className="text-lg font-semibold text-primary">Submit this assessment?</h2>
          <p className="mt-2 text-sm text-secondary">{questions.length - answeredCount} unanswered questions will remain unanswered. Submitted responses cannot be changed.</p>
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" onClick={() => setShowSubmitConfirmation(false)} className="h-10 rounded-md border border-border px-4 text-sm text-primary">Continue assessment</button>
            <form action={mockExam ? submitMock : submitAssessmentAttempt}>
              <input type="hidden" name="attemptId" value={attemptId} />
              <input type="hidden" name="forceExpired" value="false" />
              <button type="submit" className="h-10 rounded-md bg-accent px-4 text-sm font-semibold text-primary">Confirm submission</button>
            </form>
          </div>
        </section>
      </div> : null}
    </main>
  );
}

function formatAnswer(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join("; ");
  if (typeof value === "string") return value;
  return "See the explanation and source material.";
}

function hasResponse(value: AssessmentAnswer): boolean {
  return typeof value === "string" ? value.trim().length > 0 : Array.isArray(value) && value.length > 0;
}