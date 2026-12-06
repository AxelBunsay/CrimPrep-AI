import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { MistakeRetryButton } from "@/components/review/mistake-retry-button";
type Evidence = {subjectName:string;subjectPercentage:number|null;weightPercentage:number;weightedContribution:number|null;incorrectAnswers:number;unansweredAnswers:number;minimumMet:boolean|null};
export async function MockResults({attemptId,ownerId}: {attemptId:string;ownerId:string}) {
 const db=await createClient(); if(!db) return null;
 const {data:mock}=await db.from("mock_examinations").select("policy_id").eq("attempt_id",attemptId).eq("owner_id",ownerId).maybeSingle(); if(!mock) return null;
 const {data:attempt}=await db.from("assessment_attempts").select("status").eq("id",attemptId).eq("owner_id",ownerId).maybeSingle(); if(!attempt||attempt.status==="in_progress") return null;
 const [{data:rating},{data:questions},{data:scores},{data:levels},{data:competencies}]=await Promise.all([
 db.from("assessment_rating_snapshots").select("complete,overall_rating,subject_evidence,rating_policies(overall_benchmark,subject_minimum,version)").eq("attempt_id",attemptId).eq("owner_id",ownerId).eq("policy_id",mock.policy_id).maybeSingle(),
 db.from("assessment_attempt_questions").select("id,question_payload,subject_label,competency_id,bloom_level_id").eq("attempt_id",attemptId).eq("owner_id",ownerId),
 db.from("assessment_objective_scores").select("attempt_question_id,answered,is_correct").eq("attempt_id",attemptId).eq("owner_id",ownerId),
 db.from("bloom_cognitive_levels").select("id,level_name"),
 db.from("exam_competencies").select("id,title"),
 ]);
 const policy=rating?.rating_policies as unknown as {overall_benchmark:number;subject_minimum:number;version:number}|null;
 const subjects=(rating?.subject_evidence??[]) as Evidence[];
 const rows=(questions??[]).map(q=>({...q,score:scores?.find(s=>s.attempt_question_id===q.id),payload:q.question_payload as Record<string,unknown>}));
 const groups=new Map<string,{label:string;total:number;correct:number;incorrect:number;unanswered:number}>();
 for(const q of rows) for(const [kind,label] of [["Subject",q.subject_label],["Coverage",String(q.payload.coverageTitle??"Unclassified")],["Competency",competencies?.find(c=>c.id===q.competency_id)?.title??"Unclassified"],["Lesson",String(q.payload.lessonTitle??"Unclassified")],["Bloom",levels?.find(l=>l.id===q.bloom_level_id)?.level_name??"Unclassified"]]) {
 const key=kind+": "+label;const g=groups.get(key)??{label:key,total:0,correct:0,incorrect:0,unanswered:0};g.total++;if(!q.score?.answered)g.unanswered++;else if(q.score.is_correct)g.correct++;else g.incorrect++;groups.set(key,g);
 }
 const mistakes=rows.filter(q=>q.score&&(!q.score.answered||q.score.is_correct===false));
 return <section className="mx-auto grid max-w-6xl gap-4 p-5"><h2 className="text-xl font-semibold">Mock examination analysis</h2><p>Practice simulation only; not official PRC grades or predictions.</p>
 {rating&&policy?<><p className="font-semibold">{rating.complete?`Simulated weighted rating: ${Number(rating.overall_rating).toFixed(2)}% ? Gap to ${policy.overall_benchmark}%: ${Math.max(0,Number(policy.overall_benchmark)-Number(rating.overall_rating)).toFixed(2)} percentage points` : "Comprehensive rating unavailable: all six subjects require evidence."}</p><p>Subjects below {policy.subject_minimum}%: {subjects.filter(s=>s.minimumMet===false).map(s=>s.subjectName).join(", ")||"None"}. Policy version {policy.version}.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Subject</th><th>Accuracy</th><th>Weight</th><th>Contribution</th></tr></thead><tbody>{subjects.map(s=><tr key={s.subjectName}><td>{s.subjectName}</td><td>{s.subjectPercentage===null?"No evidence":`${s.subjectPercentage.toFixed(2)}%`}</td><td>{s.weightPercentage}%</td><td>{s.weightedContribution===null?"?":s.weightedContribution.toFixed(2)}</td></tr>)}</tbody></table></div></>:<p>Rating snapshot unavailable. Original objective scores remain available below.</p>}
 <h3 className="font-semibold">Observed performance and mistake concentrations</h3><p className="text-sm text-secondary">Sorted by incorrect answers. Unanswered questions remain separate and do not establish lack of knowledge. Bloom classifications are suggested. These observations are evidence for future review, not an adaptive priority score.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Group</th><th>Total</th><th>Correct</th><th>Incorrect</th><th>Unanswered</th></tr></thead><tbody>{[...groups.values()].sort((a,b)=>b.incorrect-a.incorrect||a.label.localeCompare(b.label)).map(g=><tr key={g.label}><td>{g.label}</td><td>{g.total}</td><td>{g.correct}</td><td>{g.incorrect}</td><td>{g.unanswered}</td></tr>)}</tbody></table></div>
 <div className="flex flex-wrap gap-4 text-highlight underline"><Link href="/mock-exams">Examination history</Link><Link href="/mistakes">Mistake Review</Link><Link href="/flashcards">Flashcards</Link><Link href="/analytics">Smart Review evidence</Link></div>
 {mistakes.map(q=><article key={q.id} className="rounded border border-border p-3"><p>{String(q.payload.question)} ? {q.score?.answered?"Incorrect":"Unanswered"}</p>{typeof q.payload.lessonHref==="string"&&q.payload.lessonHref.startsWith("/library/")&&<Link className="text-highlight underline" href={q.payload.lessonHref}>Review relevant lesson</Link>}<MistakeRetryButton attemptQuestionId={q.id}/></article>)}
 </section>;
}
