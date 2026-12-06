import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { RatingSimulator } from "@/components/rating/rating-simulator";

export default function RatingPage() {
  return <Suspense fallback={<main className="grid min-h-[calc(100vh-80px)] place-items-center"><p className="text-sm text-secondary">Loading rating simulator...</p></main>}><RatingContent /></Suspense>;
}

async function RatingContent() {
  await connection();
  const user=await getAuthenticatedUser();
  if(!user) redirect("/login");
  const supabase=await createClient();
  if(!supabase) redirect("/login?auth_error=configuration");
  const [{data:profile},{data:policy},{data:weights},{data:history}] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id",user.id).maybeSingle(),
    supabase.from("rating_policies").select("id,policy_code,version,overall_benchmark,subject_minimum,deferred_retake_minimum").eq("status","active").maybeSingle(),
    policyQuery(supabase),
    supabase.from("manual_rating_simulations").select("id,subject_scores,overall_rating,status,calculated_at,policy_id").eq("owner_id", user.id).order("calculated_at", {ascending:false}).limit(20),
  ]);
  const fullName=profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const subjects=(weights??[]).map((weight)=>{
    const subject = weight.exam_blueprint_subjects as unknown as { id: string; subject_code: string; official_name: string } | null;
    return { id: subject?.id ?? "", code: subject?.subject_code ?? "", name: subject?.official_name ?? "", weight: Number(weight.weight_percentage) };
  });
  return <AppShell fullName={fullName} email={user.email}>
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Application-defined practice</p><h1 className="mt-2 text-3xl font-semibold text-primary">Weighted Examination Rating Simulator</h1><p className="mt-2 text-sm text-secondary">Hypothetical scores only. This does not claim an official PRC pass/fail conversion or professional eligibility.</p></header>
      <div className="mt-6"><RatingSimulator subjects={subjects} policy={policy ? {id:policy.id,code:policy.policy_code,version:policy.version,overallBenchmark:Number(policy.overall_benchmark),subjectMinimum:Number(policy.subject_minimum),deferredRetakeMinimum:Number(policy.deferred_retake_minimum)} : {id:"",code:"PH_LEC_RATING",version:1,overallBenchmark:75,subjectMinimum:60,deferredRetakeMinimum:80}} initialResult={null} history={(history ?? []).map((item) => ({...item, subject_scores: item.subject_scores as Record<string, number>}))} /></div>
      <section className="mt-6 rounded-lg border border-border bg-card p-5"><h2 className="font-semibold text-primary">Saved hypothetical simulations</h2><p className="mt-1 text-xs text-secondary">These entries are separate from assessment and mastery evidence.</p>{(history ?? []).length === 0 ? <p className="mt-3 text-sm text-secondary">No saved simulations.</p> : <ul className="mt-3 space-y-3">{(history ?? []).map((item) => <li key={item.id} className="rounded border border-border p-3 text-sm text-secondary"><p>{new Date(item.calculated_at).toLocaleString()} ? {item.overall_rating === null ? "Incomplete" : `${Number(item.overall_rating).toFixed(2)}%`} ? {String(item.status).replaceAll("_", " ")}</p><p className="mt-1 text-xs">{subjects.map((subject) => `${subject.name}: ${String((item.subject_scores as Record<string, number>)[subject.id] ?? "unavailable")}%`).join(" ? ")}</p></li>)}</ul>}</section>
      <section className="mt-6 rounded-lg border border-border bg-card p-5">
        <h2 className="text-sm font-semibold text-primary">Regulatory status</h2>
        <p className="mt-2 text-xs leading-5 text-secondary">RA 11131 Section 17 is recorded as the verified source for the 75% weighted average and no subject grade below 60%, plus the deferred-retake and three-or-more-failed-subject provisions. The official raw-score conversion, transmutation, and exact subject-failure definition remain unverified.</p>
      </section>
    </main>
  </AppShell>;
}

async function policyQuery(supabase: Awaited<ReturnType<typeof createClient>>) {
  if(!supabase)return {data:[]};
  const {data:policy}=await supabase.from("rating_policies").select("id").eq("status","active").maybeSingle();
  if(!policy)return {data:[]};
  return supabase.from("rating_policy_subject_weights").select("weight_percentage,exam_blueprint_subjects(id,subject_code,official_name)").eq("policy_id",policy.id).order("sort_order");
}
