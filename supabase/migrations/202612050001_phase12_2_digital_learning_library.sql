create table if not exists public.learning_coverage_areas (
  id uuid primary key default gen_random_uuid(),
  blueprint_subject_id uuid not null references public.exam_blueprint_subjects(id) on delete restrict,
  slug text not null,
  title text not null,
  description text,
  sort_order smallint not null check (sort_order > 0),
  verification_status text not null default 'draft' check (verification_status in ('draft', 'pending_verification', 'verified')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (blueprint_subject_id, slug),
  unique (blueprint_subject_id, sort_order)
);

create table if not exists public.learning_modules (
  id uuid primary key default gen_random_uuid(),
  coverage_area_id uuid not null references public.learning_coverage_areas(id) on delete cascade,
  slug text not null,
  title text not null,
  summary text,
  sort_order smallint not null check (sort_order > 0),
  status text not null default 'draft' check (status in ('draft', 'pending_verification', 'published', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (coverage_area_id, slug)
);

create table if not exists public.learning_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.learning_modules(id) on delete cascade,
  slug text not null,
  title text not null,
  introduction text not null,
  learning_objectives jsonb not null default '[]'::jsonb,
  sections jsonb not null default '[]'::jsonb,
  key_terms jsonb not null default '[]'::jsonb,
  review_points jsonb not null default '[]'::jsonb,
  summary text not null,
  knowledge_checks jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'pending_verification', 'published', 'archived')),
  verification_status text not null default 'draft' check (verification_status in ('draft', 'pending_verification', 'verified')),
  source_version integer not null default 1 check (source_version >= 1),
  revision_note text,
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (module_id, slug)
);

create table if not exists public.lesson_revisions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  version integer not null check (version >= 1),
  content_snapshot jsonb not null,
  revision_note text,
  revision_status text not null default 'draft' check (revision_status in ('draft', 'pending_verification', 'published', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (lesson_id, version)
);

create table if not exists public.academic_references (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  title text not null,
  authors text,
  publisher text,
  published_on date,
  source_url text,
  source_type text not null check (source_type in ('constitution', 'statute', 'official_rule', 'official_publication', 'jurisprudence', 'academic_research')),
  verification_status text not null default 'unverified' check (verification_status in ('draft', 'unverified', 'verified')),
  verification_note text not null,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.lesson_references (
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  reference_id uuid not null references public.academic_references(id) on delete restrict,
  citation_label text not null,
  primary key (lesson_id, reference_id)
);

create table if not exists public.lesson_source_mappings (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  competency_id uuid references public.exam_competencies(id) on delete set null,
  coverage_area_id uuid not null references public.learning_coverage_areas(id) on delete cascade,
  source_kind text not null default 'built_in_lesson' check (source_kind in ('built_in_lesson', 'uploaded_material')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (lesson_id, competency_id, coverage_area_id)
);

create table if not exists public.user_lesson_progress (
  owner_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  completed boolean not null default false,
  last_position jsonb not null default '{}'::jsonb,
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  completed_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, lesson_id)
);

create table if not exists public.user_lesson_bookmarks (
  owner_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (owner_id, lesson_id)
);

create table if not exists public.user_lesson_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  note_text text not null check (char_length(note_text) between 1 and 10000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, lesson_id)
);

alter table public.learning_coverage_areas enable row level security;
alter table public.learning_modules enable row level security;
alter table public.learning_lessons enable row level security;
alter table public.lesson_revisions enable row level security;
alter table public.academic_references enable row level security;
alter table public.lesson_references enable row level security;
alter table public.lesson_source_mappings enable row level security;
alter table public.user_lesson_progress enable row level security;
alter table public.user_lesson_bookmarks enable row level security;
alter table public.user_lesson_notes enable row level security;

create policy "published learning catalog is readable"
  on public.learning_coverage_areas for select to authenticated
  using (exists (
    select 1 from public.learning_modules m
    join public.learning_lessons l on l.module_id = m.id
    where m.coverage_area_id = learning_coverage_areas.id
      and m.status = 'published' and l.status = 'published'
  ) or verification_status = 'verified');

create policy "published modules are readable"
  on public.learning_modules for select to authenticated
  using (status = 'published');

create policy "published lessons are readable"
  on public.learning_lessons for select to authenticated
  using (status = 'published' and verification_status = 'verified');

create policy "published revisions are readable"
  on public.lesson_revisions for select to authenticated
  using (revision_status = 'published');

create policy "academic references are readable"
  on public.academic_references for select to authenticated
  using (verification_status = 'verified');

create policy "lesson references are readable"
  on public.lesson_references for select to authenticated
  using (exists (
    select 1 from public.learning_lessons l
    where l.id = lesson_references.lesson_id
      and l.status = 'published' and l.verification_status = 'verified'
  ) and exists (
    select 1 from public.academic_references r
    where r.id = lesson_references.reference_id and r.verification_status = 'verified'
 ));

create policy "lesson source mappings are readable"
  on public.lesson_source_mappings for select to authenticated
  using (exists (
    select 1 from public.learning_lessons l
    where l.id = lesson_source_mappings.lesson_id
      and l.status = 'published' and l.verification_status = 'verified'
 ));

create policy "lesson progress is owner readable"
  on public.user_lesson_progress for select to authenticated using ((select auth.uid()) = owner_id);
create policy "lesson progress is owner insertable"
  on public.user_lesson_progress for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "lesson progress is owner updateable"
  on public.user_lesson_progress for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "lesson progress is owner deletable"
  on public.user_lesson_progress for delete to authenticated using ((select auth.uid()) = owner_id);

create policy "lesson bookmarks are owner readable"
  on public.user_lesson_bookmarks for select to authenticated using ((select auth.uid()) = owner_id);
create policy "lesson bookmarks are owner insertable"
  on public.user_lesson_bookmarks for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "lesson bookmarks are owner deletable"
  on public.user_lesson_bookmarks for delete to authenticated using ((select auth.uid()) = owner_id);

create policy "lesson notes are owner readable"
  on public.user_lesson_notes for select to authenticated using ((select auth.uid()) = owner_id);
create policy "lesson notes are owner insertable"
  on public.user_lesson_notes for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "lesson notes are owner updateable"
  on public.user_lesson_notes for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "lesson notes are owner deletable"
  on public.user_lesson_notes for delete to authenticated using ((select auth.uid()) = owner_id);

revoke all on table public.learning_coverage_areas, public.learning_modules, public.learning_lessons,
  public.lesson_revisions, public.academic_references, public.lesson_references,
  public.lesson_source_mappings, public.user_lesson_progress, public.user_lesson_bookmarks,
  public.user_lesson_notes from anon, authenticated;

grant select on public.learning_coverage_areas, public.learning_modules, public.learning_lessons,
  public.lesson_revisions, public.academic_references, public.lesson_references,
  public.lesson_source_mappings to authenticated;
grant select, insert, update, delete on public.user_lesson_progress,
  public.user_lesson_bookmarks, public.user_lesson_notes to authenticated;

insert into public.academic_references
  (reference_code, title, publisher, published_on, source_url, source_type, verification_status, verification_note, verified_at)
values
  ('1987-philippine-constitution', '1987 Constitution of the Republic of the Philippines', 'Official Gazette', '1987-02-02', 'https://www.officialgazette.gov.ph/constitutions/1987-constitution/', 'constitution', 'verified', 'Official constitutional text published by the Official Gazette.', timezone('utc', now())),
  ('revised-penal-code', 'Act No. 3815, Revised Penal Code', 'Official Gazette', '1930-12-08', 'https://lawphil.net/statutes/acts/act3815.html', 'statute', 'verified', 'Historical statutory text; readers should verify current amendments and prevailing implementing rules.', timezone('utc', now())),
  ('rule-110-rules-of-criminal-procedure', 'Rules of Court, Rule 110 - Prosecution of Offenses', 'Supreme Court of the Philippines', null, 'https://lawphil.net/courts/rules/rules_of_criminal_procedure.html', 'official_rule', 'verified', 'Official court rule reference; amendment status should be checked against the current Rules of Court.', timezone('utc', now())),
  ('rule-115-rules-of-criminal-procedure', 'Rules of Court, Rule 115 - Rights of the Accused', 'Supreme Court of the Philippines', null, 'https://lawphil.net/courts/rules/rules_of_criminal_procedure.html', 'official_rule', 'verified', 'Official court rule reference; amendment status should be checked against the current Rules of Court.', timezone('utc', now())),
  ('ra-7438-custodial-investigation', 'Republic Act No. 7438', 'Official Gazette', '1992-04-27', 'https://lawphil.net/statutes/repacts/ra7438.html', 'statute', 'verified', 'Statutory reference concerning rights of persons under custodial investigation.', timezone('utc', now())),
  ('ra-9745-antitorture', 'Republic Act No. 9745, Anti-Torture Act of 2009', 'Official Gazette', '2009-11-10', 'https://lawphil.net/statutes/repacts/ra9745.html', 'statute', 'verified', 'Statutory reference on torture and cruel, inhuman or degrading treatment or punishment.', timezone('utc', now()))
on conflict (reference_code) do update set
  title = excluded.title,
  source_url = excluded.source_url,
  verification_status = excluded.verification_status,
  verification_note = excluded.verification_note,
  verified_at = excluded.verified_at;

insert into public.learning_coverage_areas
  (blueprint_subject_id, slug, title, description, sort_order, verification_status)
select s.id, c.slug, c.title, c.description, c.sort_order, 'verified'
from public.exam_blueprint_subjects s
cross join (values
  ('human-rights-education', 'Human Rights Education', 'Foundations and Philippine protections for human rights in criminal justice.', 1),
  ('criminal-law-concepts', 'Criminal Law and Jurisprudence', 'General principles of Philippine criminal liability and legal interpretation.', 2),
  ('criminal-liability', 'Felonies and Criminal Liability', 'Elements of felonies, stages of execution, participants, and penalties.', 3),
  ('criminal-evidence', 'Evidence in Criminal Cases', 'Rules governing admissibility, proof, and evidentiary use in criminal proceedings.', 4),
  ('criminal-procedure', 'Criminal Procedure', 'Initiation of criminal proceedings and the procedural rights of the accused.', 5),
  ('special-penal-laws', 'Special Penal Laws', 'Statutes that create offenses outside the Revised Penal Code and their public-safety implications.', 6)
) as c(slug, title, description, sort_order)
where s.subject_code = 'criminal_law_jurisprudence'
on conflict (blueprint_subject_id, slug) do update
set title = excluded.title, description = excluded.description, sort_order = excluded.sort_order,
    verification_status = excluded.verification_status, updated_at = timezone('utc', now());

insert into public.learning_modules (coverage_area_id, slug, title, summary, sort_order, status)
select c.id,
       c.slug || '-foundations',
       'Foundations of ' || c.title,
       'A textbook-style chapter covering the core principles, legal foundations, and board-review priorities for ' || c.title || '.',
       1,
       'published'
from public.learning_coverage_areas c
where c.slug in ('human-rights-education','criminal-law-concepts','criminal-liability','criminal-evidence','criminal-procedure','special-penal-laws')
on conflict (coverage_area_id, slug) do update
set title = excluded.title, summary = excluded.summary, status = excluded.status, updated_at = timezone('utc', now());

insert into public.learning_lessons
  (module_id, slug, title, introduction, learning_objectives, sections, key_terms, review_points, summary, knowledge_checks, status, verification_status, revision_note, published_at)
select m.id,
       c.slug || '-lesson-1',
       case c.slug
         when 'human-rights-education' then 'Meaning and Constitutional Protection of Human Rights'
         when 'criminal-law-concepts' then 'General Principles of Philippine Criminal Law'
         when 'criminal-liability' then 'Felonies, Participants, and Criminal Liability'
         when 'criminal-evidence' then 'Evidence and Proof in Criminal Cases'
         when 'criminal-procedure' then 'Rights and Procedure in Criminal Proceedings'
         else 'Using Special Penal Laws Responsibly in Criminal Justice'
       end,
       case c.slug
         when 'human-rights-education' then 'Human rights are enforceable ethical and legal standards that shape the exercise of state power. This lesson explains their meaning, constitutional setting, and importance in policing and criminal justice.'
         when 'criminal-law-concepts' then 'Criminal law defines conduct that the State punishes and the principles that limit its application. This lesson introduces legality, construction, retroactivity, and jurisdiction.'
         when 'criminal-liability' then 'Criminal liability depends on the elements of a crime, the conduct of the accused, and the stage of execution. This lesson organizes those concepts for accurate legal analysis.'
         when 'criminal-evidence' then 'Criminal evidence must satisfy rules of admissibility and proof before it may support a finding. This lesson distinguishes relevance, admissibility, direct evidence, circumstantial evidence, and burden concepts.'
         when 'criminal-procedure' then 'Criminal procedure gives structure to investigation and prosecution while protecting the accused from arbitrary or abusive state action.'
         else 'Special penal laws supplement the Revised Penal Code by creating offenses for specific regulated conduct. This lesson explains statutory construction and the need to verify current text and amendments.'
       end,
       jsonb_build_array('Explain the central idea of the coverage area.', 'Distinguish foundational concepts and related exceptions.', 'Apply the principle to a non-graphic criminal-justice scenario.', 'Identify an authoritative source for further verification.'),
       jsonb_build_array(
         jsonb_build_object('heading','Core principles','body',case c.slug
           when 'human-rights-education' then 'Human rights are inherent rights, but the Constitution and statutes organize how they are recognized and protected. In criminal justice, rights constrain arrest, investigation, detention, prosecution, and punishment. The Constitutional Bill of Rights is therefore both a limit on government and a guide for professional conduct.'
           when 'criminal-law-concepts' then 'The principle of legality requires a valid penal law, clear conduct, and a specified penalty. Courts construe penal laws strictly against the State and favorably to the accused when ambiguity exists. These principles protect predictable liberty interests and do not prevent a good-faith legal interpretation.'
           when 'criminal-liability' then 'A completed felony generally includes a criminal act, the required mental element, and absence of a valid defense, while the exact requirements depend on the provision at issue. Participants are classified according to their contribution. The stages of execution distinguish consummated, frustrated, and attempted crimes.'
           when 'criminal-evidence' then 'Relevance asks whether evidence tends to make a fact more or less probable. Admissibility asks whether an otherwise relevant item may lawfully be presented under the Rules of Court and applicable constitutional protections. Direct evidence proves a fact by its own terms; circumstantial evidence proves facts from which the ultimate fact may reasonably be inferred.'
           when 'criminal-procedure' then 'Criminal procedure is not merely a sequence of forms. It allocates state power, gives the accused notice and a fair opportunity to respond, and protects constitutional liberties. The specific stage determines which rights, notifications, motions, and remedies apply.'
           else 'A special penal law is usually a statute defining a specific offense and penalty outside the Revised Penal Code. Its elements must be read with the text, amendments, implementing rules, and relevant jurisprudence. An offense should not be expanded by analogy.'
         end),
         jsonb_build_object('heading','Legal and professional foundations','body',case c.slug
           when 'human-rights-education' then 'The Constitution protects due process, presumption of innocence, privacy, counsel, and protection against torture or cruel and degrading treatment. Statutes and court rules add operational safeguards, including custodial-investigation rights and evidentiary protections.'
           when 'criminal-law-concepts' then 'Article III of the Constitution is central to fair criminal process, while the Revised Penal Code supplies the principal general penal framework. Amendments and special statutes must be verified before conclusions are taught or applied.'
           when 'criminal-liability' then 'The Revised Penal Code distinguishes principals, accomplices, accessories, and the stages of execution. The exact effect of the classification depends on the provision and circumstances; learners should compare the text rather than rely on memorized labels.'
           when 'criminal-evidence' then 'The Rules of Court govern admissibility and proof. Constitutional protections also exclude or restrict evidence obtained through unlawful searches, compelled statements, or violations of the accused’s rights. Applying a rule requires the procedural context and the stage of the case.'
           when 'criminal-procedure' then 'Rule 110 governs prosecution of offenses, while Rule 115 identifies basic rights of the accused. Constitutional due process and custodial-investigation safeguards also apply. Procedure varies across stages, so learners must identify the stage before selecting a rule.'
           else 'Special penal statutes may change elements, penalties, covered persons, or procedure. Republic Acts and implementing rules must be checked because legislative amendment and regulatory details can materially change the answer.'
         end),
         jsonb_build_object('heading','Illustrative application','body','Use a fact pattern involving ordinary rights or procedure only. Identify the governing principle, classify the relevant facts, compare alternatives, and explain the need to verify the current statute or rule. Do not use the example to infer an actual case outcome.'),
         jsonb_build_object('heading','Common misconceptions','body','A familiar concept is not a substitute for the exact statutory or constitutional text. Passing a course, obtaining a confession, or finding a clue does not by itself prove a legal conclusion. Learners should separate protected rights, evidentiary proof, and institutional policy.')
       ),
       jsonb_build_array(
         jsonb_build_object('term','Due process','definition','Fair legal procedure required before a person is deprived of liberty or another protected interest.'),
         jsonb_build_object('term','Presumption of innocence','definition','The accused is presumed innocent until proven guilty under the applicable standard.'),
         jsonb_build_object('term','Elements','definition','The statutory and factual components that must be established for a criminal charge.'),
         jsonb_build_object('term','Admissibility','definition','Whether evidence may be received and considered under the governing constitutional and procedural rules.')
       ),
       jsonb_build_array('Separate definitions, elements, rights, and remedies before answering a problem.', 'Verify amendment status and the applicable Rules of Court before citing a rule.', 'In board-review analysis, state why a principle applies, not only its name.'),
       case c.slug
         when 'human-rights-education' then 'Human rights shape the limits of public power and the professional duties of law-enforcement and justice personnel. Constitutional and statutory protections must be applied at each stage of a case.'
         when 'criminal-law-concepts' then 'Criminal liability begins with a penal provision and a fair reading of conduct, intent, defenses, and jurisdiction. Strict construction protects the accused without eliminating principled interpretation.'
         when 'criminal-liability' then 'Criminal liability requires careful separation of the acts, mental state, participant role, and stage of execution. Analysis should follow the statutory elements rather than assume a label.'
         when 'criminal-evidence' then 'Evidence analysis requires relevance, admissibility, constitutional validity, and the sufficiency of proof to be considered separately.'
         when 'criminal-procedure' then 'Criminal procedure should be timed to the case stage and anchored in constitutional and statutory rights.'
         else 'Special penal laws require textually faithful analysis and continuous verification of amendments and implementing rules.'
       end,
       jsonb_build_array(
         jsonb_build_object('type','multiple_choice','prompt','Which approach best protects predictable criminal liability?','options',jsonb_build_array('Expanding a penal text by analogy','Applying clear statutory text and strict construction','Using only institutional custom','Ignoring amendments'),'answer','Applying clear statutory text and strict construction','explanation','The principle of legality and fair notice make statutory text and verified amendments central.'),
         jsonb_build_object('type','true_false','prompt','A concept may be discussed even if its underlying source is not verified.','answer','False','explanation','Published lessons should identify and trace claims to verified legal or academic sources.')
       ),
       'published',
       'verified',
       'Phase 12.2 initial CLJ batch; source-backed application-generated lesson, not an official PRC syllabus or prediction.',
       timezone('utc', now())
from public.learning_modules m
join public.learning_coverage_areas c on c.id = m.coverage_area_id
where c.slug in ('human-rights-education','criminal-law-concepts','criminal-liability','criminal-evidence','criminal-procedure','special-penal-laws');

insert into public.lesson_revisions (lesson_id, version, content_snapshot, revision_note, revision_status)
select l.id, 1,
       jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),
       'Initial published Phase 12.2 revision.', 'published'
from public.learning_lessons l
on conflict (lesson_id, version) do nothing;

insert into public.lesson_references (lesson_id, reference_id, citation_label)
select l.id, r.id,
       case r.reference_code
         when '1987-philippine-constitution' then '1987 Constitution, applicable Bill of Rights provisions'
         when 'revised-penal-code' then 'Revised Penal Code, Act No. 3815'
         when 'rule-110-rules-of-criminal-procedure' then 'Rules of Court, Rule 110'
         when 'rule-115-rules-of-criminal-procedure' then 'Rules of Court, Rule 115'
         when 'ra-7438-custodial-investigation' then 'Republic Act No. 7438'
         when 'ra-9745-antitorture' then 'Republic Act No. 9745'
       end
from public.learning_lessons l
join public.learning_modules m on m.id = l.module_id
join public.learning_coverage_areas c on c.id = m.coverage_area_id
cross join lateral (
  select id, reference_code
  from public.academic_references
  where (
    c.slug = 'human-rights-education' and reference_code in ('1987-philippine-constitution','ra-7438-custodial-investigation','ra-9745-antitorture')
    or c.slug = 'criminal-law-concepts' and reference_code in ('1987-philippine-constitution','revised-penal-code')
    or c.slug = 'criminal-liability' and reference_code = 'revised-penal-code'
    or c.slug = 'criminal-evidence' and reference_code in ('1987-philippine-constitution','rule-110-rules-of-criminal-procedure','rule-115-rules-of-criminal-procedure')
    or c.slug = 'criminal-procedure' and reference_code in ('1987-philippine-constitution','rule-110-rules-of-criminal-procedure','rule-115-rules-of-criminal-procedure','ra-7438-custodial-investigation')
    or c.slug = 'special-penal-laws' and reference_code in ('revised-penal-code','ra-7438-custodial-investigation','ra-9745-antitorture')
  )
) r
on conflict (lesson_id, reference_id) do nothing;

insert into public.lesson_source_mappings (lesson_id, coverage_area_id, source_kind)
select l.id, c.id, 'built_in_lesson'
from public.learning_lessons l
join public.learning_modules m on m.id = l.module_id
join public.learning_coverage_areas c on c.id = m.coverage_area_id
on conflict do nothing;
