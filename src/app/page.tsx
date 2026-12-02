import { ArrowRight, BookOpen, BrainCircuit, ShieldCheck } from "lucide-react";

export default function Home() {
  return (
    <main className="relative flex min-h-screen flex-1 items-center overflow-hidden px-6 py-16 sm:px-10 lg:px-16">
      <div className="ambient-grid absolute inset-0" aria-hidden="true" />
      <section className="relative mx-auto grid w-full max-w-6xl gap-10 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
        <div>
          <div className="mb-7 flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-lg border border-violet-400/30 bg-violet-500/10 text-violet-300">
              <ShieldCheck size={22} aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold tracking-[0.16em] text-highlight">CRIMPREP AI</span>
          </div>
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight text-primary sm:text-6xl">
            Learn with purpose.<br />Review with confidence.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-secondary">
            Adaptive learning and examination preparation for Philippine criminology reviewers, built around subjects, progress, and deliberate practice.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <a className="group inline-flex h-12 items-center gap-2 rounded-md bg-accent px-5 text-sm font-semibold text-primary transition-colors hover:bg-hover" href="#foundation">
              Explore the foundation
              <ArrowRight className="transition-transform group-hover:translate-x-0.5" size={17} aria-hidden="true" />
            </a>
            <span className="text-sm font-medium text-secondary">Learn. Adapt. Achieve.</span>
          </div>
        </div>

        <div id="foundation" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <article className="glass-card p-5">
            <BookOpen className="text-violet-300" size={20} aria-hidden="true" />
            <h2 className="mt-4 text-base font-semibold text-primary">Structured review</h2>
            <p className="mt-2 text-sm leading-6 text-secondary">Custom subjects, focused topics, and review materials organized for steady preparation.</p>
          </article>
          <article className="glass-card p-5">
            <BrainCircuit className="text-violet-300" size={20} aria-hidden="true" />
            <h2 className="mt-4 text-base font-semibold text-primary">Adaptive practice</h2>
            <p className="mt-2 text-sm leading-6 text-secondary">A foundation for quizzes, mock examinations, tutoring, flashcards, and mistake review.</p>
          </article>
        </div>
      </section>
    </main>
  );
}
