import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BookOpen, ClipboardCheck } from "lucide-react";
import { TosMaterialMappingForm } from "@/components/review/tos-material-mapping-form";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { loadTosOverview } from "@/lib/tos/overview";
import { createClient } from "@/lib/supabase/server";

export default function TosCoveragePage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading PRC coverage...</p></main>}><TosCoverageContent /></Suspense>;
}

async function TosCoverageContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const overview = await loadTosOverview(supabase, user.id);
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";
  const mappedCount = overview.subjects.reduce((sum, subject) => sum + subject.mappedMaterialCount, 0);
  const questionCount = overview.subjects.reduce((sum, subject) => sum + subject.practiceQuestionCount, 0);

  return (
    <AppShell fullName={fullName} email={user.email}>
      <main className="min-h-[calc(100vh-80px)] w-full min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto w-full min-w-0 max-w-295">
          <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">Study coverage</p>
              <h1 className="mt-2 text-3xl font-semibold text-primary">PRC Table of Specifications</h1>
              <p className="mt-2 max-w-2xl text-sm text-secondary">Official relative subject weights guide practice allocation. Coverage shows mapped study materials and practice questions, not mastery or exam performance.</p>
            </div>
            {overview.blueprint ? <span className="rounded-md border border-border px-3 py-2 text-xs font-semibold text-highlight">{overview.blueprint.code} v{overview.blueprint.version}</span> : null}
          </header>

          {!overview.available ? (
            <section className="rounded-lg border border-warning/30 bg-warning/5 p-5" role="status">
              <h2 className="text-base font-semibold text-primary">Blueprint data is not installed</h2>
              <p className="mt-2 text-sm text-secondary">{overview.message} PRC reference data is unavailable in this database. Continue with Custom Review.</p>
              <Link href="/review" className="mt-4 inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-semibold text-primary">Continue with Custom Review</Link>
            </section>
          ) : (
            <>
              <section className="grid gap-3 sm:grid-cols-3" aria-label="Coverage summary">
                <Summary label="Official subject areas" value={String(overview.subjects.length)} detail={`Blueprint v${overview.blueprint?.version}`} />
                <Summary label="Mapped materials" value={String(mappedCount)} detail={`${overview.unmappedMaterialCount} unmapped in your library`} />
                <Summary label="Practice questions" value={String(questionCount)} detail="Generated across this blueprint version" />
              </section>

              <section className="mt-7" aria-labelledby="subject-coverage-heading">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div><h2 id="subject-coverage-heading" className="text-base font-semibold text-primary">Subject coverage</h2><p className="mt-1 text-xs text-secondary">Weights total 100%; materials are counted only when mapped by you to that area.</p></div>
                  <Link href="/review" className="text-sm font-semibold text-highlight underline underline-offset-4">Create TOS Review</Link>
                </div>
                <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-180 border-collapse text-left text-sm">
                    <thead className="bg-card text-xs uppercase text-secondary"><tr><th className="px-4 py-3">Official subject</th><th className="px-4 py-3">Weight</th><th className="px-4 py-3">Ready mapped materials</th><th className="px-4 py-3">Verified competency maps</th><th className="px-4 py-3">Practice questions</th><th className="px-4 py-3">Coverage</th></tr></thead>
                    <tbody className="divide-y divide-border">
                      {overview.subjects.map((subject) => <tr key={subject.id} className="bg-background/30">
                        <th scope="row" className="px-4 py-3 font-medium text-primary">{subject.name}</th>
                        <td className="px-4 py-3 tabular-nums text-secondary">{subject.weightPercentage}%</td>
                        <td className="px-4 py-3 tabular-nums text-secondary">{subject.availableMaterialCount} ready <span className="text-secondary/70">({subject.mappedMaterialCount} mapped)</span></td>
                        <td className="px-4 py-3 tabular-nums text-secondary">{subject.mappedCompetencyCount}</td>
                        <td className="px-4 py-3 tabular-nums text-secondary">{subject.practiceQuestionCount}</td>
                        <td className="px-4 py-3">{subject.availableMaterialCount ? <span className="text-success">Material available</span> : <span className="text-warning">Missing material</span>}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="mt-8" aria-labelledby="competency-heading">
                <div className="mb-3">
                  <h2 id="competency-heading" className="text-base font-semibold text-primary">Coverage areas and competencies</h2>
                  <p className="mt-1 text-xs text-secondary">Application-defined competencies are learning organization aids, not verified official PRC competency requirements.</p>
                </div>
                <div className="grid gap-3">
                  {overview.subjects.map((subject) => {
                    const areas = overview.coverageAreas.filter((area) => area.blueprintSubjectId === subject.id);
                    const competencies = overview.competencies.filter((competency) => competency.blueprintSubjectId === subject.id);
                    return <details key={subject.id} className="rounded-lg border border-border bg-card">
                      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-primary">{subject.name} · {subject.weightPercentage}%</summary>
                      <div className="grid gap-4 border-t border-border p-4">
                        {areas.map((area) => {
                          const areaCompetencies = competencies.filter((competency) => competency.coverageAreaId === area.id);
                          return <article key={area.id} className="rounded-md border border-border bg-background/30 p-3">
                            <h3 className="text-sm font-semibold text-primary">{area.title}</h3>
                            {areaCompetencies.length ? <div className="mt-3 grid gap-2">
                              {areaCompetencies.map((competency) => {
                                const performance = overview.competencyPerformance.find((item) => item.competencyId === competency.id);
                                const mappedLessons = overview.competencyLessonMappings.filter((mapping) => mapping.competencyId === competency.id).length;
                                return <div key={competency.id} className="rounded-md border border-border px-3 py-2">
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div><p className="text-xs font-semibold text-primary">{competency.title}</p><p className="mt-1 text-[11px] text-secondary">{competency.code} · {competency.competencyType.replaceAll("_", " ")}</p></div>
                                    <span className={competency.verificationStatus === "verified" ? "text-xs text-success" : "text-xs text-warning"}>{competency.verificationStatus === "verified" ? "Verified official" : "Application/unverified"}</span>
                                  </div>
                                  <p className="mt-2 text-[11px] text-secondary">{mappedLessons} linked lesson(s) · {performance?.attempted ?? 0} objective evidence · {performance?.status === "insufficient" ? "insufficient evidence" : `${performance?.accuracy ?? 0}% accuracy (${performance?.status})`}</p>
                                  {performance?.attempted ? <p className="mt-1 text-[10px] text-secondary">Correct {performance.correct} · Incorrect {performance.incorrect} · Unanswered {performance.unanswered}</p> : null}
                                </div>;
                              })}
                            </div> : <p className="mt-2 text-xs text-secondary">No competency mapping yet.</p>}
                          </article>;
                        })}
                        {areas.length === 0 ? <p className="text-xs text-secondary">No coverage areas mapped to this subject.</p> : null}
                      </div>
                    </details>;
                  })}
                </div>
              </section>

              <section className="mt-8 rounded-lg border border-border bg-card p-5" aria-labelledby="mapping-heading">
                <div className="mb-3 flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent/15 text-highlight"><BookOpen size={18} /></span><div><h2 id="mapping-heading" className="text-base font-semibold text-primary">Map your study materials</h2><p className="mt-1 text-xs text-secondary">Mappings are private to your account. Subject-level mapping is available while no competency descriptions are verified.</p></div></div>
                {overview.materials.length ? <div className="mt-2">{overview.materials.map((material) => <TosMaterialMappingForm key={material.id} material={material} overview={overview} />)}</div> : <div className="mt-4 grid min-h-32 place-items-center rounded-md border border-dashed border-border px-5 text-center"><div><ClipboardCheck className="mx-auto text-secondary" size={22} /><p className="mt-3 text-sm font-medium text-primary">No study materials yet</p><p className="mt-1 text-xs text-secondary">Add a ready PDF or text material in your library before mapping TOS coverage.</p></div></div>}
              </section>

              <section className="mt-8 rounded-lg border border-border bg-background/40 p-5" aria-labelledby="tos-sources-heading">
                <h2 id="tos-sources-heading" className="text-sm font-semibold text-primary">Blueprint sources and verification</h2>
                <ul className="mt-3 grid gap-2">
                  {overview.sourceReferences.map((source) => <li key={source.code} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {source.url ? <a href={source.url} target="_blank" rel="noreferrer" className="text-highlight underline underline-offset-2">{source.title}</a> : <span className="text-secondary">{source.title}</span>}
                    <span className={source.verificationStatus === "verified" ? "text-success" : "text-warning"}>{source.verificationStatus === "verified" ? "Verified source" : source.verificationStatus === "linked_unverified" ? "Linked; contents unverified" : "Unverified reference"}</span>
                  </li>)}
                </ul>
                <p className="mt-4 text-xs text-warning">No competency descriptions, subtopic weights, cognitive distributions, mastery scores, or passing predictions are included.</p>
              </section>
            </>
          )}
        </div>
      </main>
    </AppShell>
  );
}

function Summary({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="rounded-lg border border-border bg-card p-4"><p className="text-xs text-secondary">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-primary">{value}</p><p className="mt-1 text-xs text-secondary">{detail}</p></article>;
}
