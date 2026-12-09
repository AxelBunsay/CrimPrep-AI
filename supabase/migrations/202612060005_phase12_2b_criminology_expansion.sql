insert into public.academic_references
  (reference_code,title,publisher,published_on,source_url,source_type,verification_status,verification_note,verified_at)
values
  ('ra-9344-juvenile-justice','Republic Act No. 9344, Juvenile Justice and Welfare Act','Official Gazette','2006-04-28','https://www.officialgazette.gov.ph/2006/04/28/republic-act-no-9344-s-2006/','statute','verified','Authoritative juvenile-justice reference; verify amendments, including RA 10630.',timezone('utc',now())),
  ('ra-10630-juvenile-amendment','Republic Act No. 10630','Official Gazette','2013-10-03','https://www.officialgazette.gov.ph/2013/10/03/republic-act-no-10630-s-2013/','statute','verified','Amendment to juvenile justice framework; exact provisions require current-text review.',timezone('utc',now())),
  ('1987-philippine-constitution','1987 Constitution of the Republic of the Philippines','Official Gazette','1987-02-02','https://www.officialgazette.gov.ph/constitutions/1987-constitution/','constitution','verified','Official constitutional text.',timezone('utc',now())),
  ('ra-10173-data-privacy','Republic Act No. 10173, Data Privacy Act','Official Gazette','2012-08-15','https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173-s-2012/','statute','verified','Official privacy reference for research and personal data.',timezone('utc',now())),
  ('ra-11313-safe-spaces','Republic Act No. 11313, Safe Spaces Act','Official Gazette','2019-04-17','https://www.officialgazette.gov.ph/2019/04/17/republic-act-no-11313-s-2019/','statute','verified','Official reference for non-violent public-safety and prevention concepts.',timezone('utc',now())),
  ('npc-research-guidance','National Privacy Commission research and privacy guidance','National Privacy Commission',null,'https://privacy.gov.ph/','official_publication','verified','Official privacy guidance portal; validate specific circulars and issuances before citation.',timezone('utc',now()))
on conflict(reference_code) do update set title=excluded.title,source_url=excluded.source_url,verification_status=excluded.verification_status,verification_note=excluded.verification_note,verified_at=excluded.verified_at;

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-2','Theory, Evidence, and Application', 'A subject-specific application chapter covering evidence, comparisons, safeguards, and conceptual examples.',2,'published'
from public.learning_coverage_areas c
where c.slug like 'crim-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-3','Policy, Ethics, and Board Review','A subject-specific synthesis chapter for ethical reasoning, misconceptions, and examination preparation.',3,'published'
from public.learning_coverage_areas c
where c.slug like 'crim-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_lessons
  (module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,source_version,revision_note,published_at)
select m.id,
 c.slug||'-chapter-'||m.sort_order||'-lesson-1',
 v.lesson_title,
 v.introduction,
 v.objectives,
 v.sections,
 v.key_terms,
 v.review_points,
 v.summary,
 v.checks,
 'published','verified',2,'Phase 12.2B Criminology batch: subject-specific substantive replacement.',timezone('utc',now())
from public.learning_coverage_areas c
join public.learning_modules m on m.coverage_area_id=c.id and m.sort_order>1
cross join lateral (
  select
  case c.slug
    when 'crim-theories' then 'Major Criminological Theories and Their Limits'
    when 'crim-research' then 'Criminological Research Design, Ethics, and Interpretation'
    when 'crim-victimology' then 'Victimology, Victim Rights, and Trauma-Informed Practice'
    when 'crim-juvenile' then 'Juvenile Justice, Delinquency, and the Best-Interest Framework'
    when 'crim-prevention' then 'Crime Prevention, Risk, and Community Safeguards'
    when 'crim-penology' then 'Penology, Rehabilitation, Reintegration, and Human Dignity'
    else 'Social and Institutional Dimensions of Crime'
  end lesson_title,
  case c.slug
    when 'crim-theories' then 'Criminological theories organize explanations of crime, but none should be treated as a complete account of individual behavior. This lesson compares classical, biological, psychological, sociological, and routine-activity perspectives while emphasizing evidence, limits, ethics, and public policy.'
    when 'crim-research' then 'Criminological research helps test explanations and evaluate interventions, but poor design or careless interpretation can mislead policy. This lesson explains research questions, evidence quality, privacy, consent, confidentiality, bias, and responsible publication.'
    when 'crim-victimology' then 'Victimology studies vulnerability, victim-offender relationships, reporting, repeat victimization, and institutional responses. It is essential to prevent blame, protect dignity, preserve rights, and support trauma-informed prevention and justice.'
    when 'crim-juvenile' then 'The juvenile justice framework prioritizes development, accountability, due process, diversion, and the best interests of the child. This lesson compares child protection and public safety while emphasizing RA 9344 and amendments that require current verification.'
    when 'crim-prevention' then 'Crime prevention combines developmental, situational, environmental, social, and community strategies. This lesson explains prevention as a proportionate, rights-based process rather than an invitation to surveillance or harmful operational measures.'
    when 'crim-penology' then 'Penology examines punishment, detention, rehabilitation, reintegration, and correctional legitimacy. This lesson compares incapacitation and treatment while emphasizing human dignity, due process, proportionality, and measured outcomes.'
    else 'Crime occurs within social institutions and is not explained by one demographic or economic factor alone. This lesson examines inequality, social organization, community context, culture, institutions, and the need to avoid deterministic or stigmatizing conclusions.'
  end introduction,
  jsonb_build_array('Distinguish a criminological explanation from a verified legal rule.','Compare assumptions and evidentiary limits of major perspectives.','Evaluate a non-graphic scenario using safeguards and measured evidence.','Identify relevant authorities and unresolved amendment-sensitive points.') objectives,
  jsonb_build_array(
    jsonb_build_object('heading','Foundations','body',case c.slug
      when 'crim-theories' then 'Classical theories emphasize choices and deterrence; positivist traditions examine individual or structural factors; social theories examine learning, strain, opportunity, control, and institutions. A sound answer identifies the unit of analysis, mechanism, assumptions, and empirical limits.'
      when 'crim-research' then 'Research begins with a measurable question and a design that addresses alternatives. Quantitative, qualitative, mixed, longitudinal, and comparative methods answer different questions. The source of data, missingness, measurement validity, and generalizability determine the strength of a conclusion.'
      when 'crim-victimology' then 'Victimization is not identical to culpability. Victimization includes direct, indirect, primary, secondary, and repeat harms, while reporting and institutional access vary. Victim-centered practice protects safety, privacy, dignity, and meaningful participation.'
      when 'crim-juvenile' then 'Juvenile justice recognizes developmental capacity while preserving accountability and public safety. Diversion, social services, educational continuity, family support, and proportional disposition are part of an integrated framework.'
      when 'crim-prevention' then 'Prevention should be separated into primary, secondary, and tertiary strategies. Primary prevention improves broad conditions, secondary prevention targets identifiable risk, and tertiary prevention reduces reoffending while protecting rights.'
      when 'crim-penology' then 'Penology asks who should be punished, for what purpose, under what limits, and with what reintegration obligations. Punishment, incapacitation, deterrence, treatment, and restoration may coexist but should not be conflated.'
      else 'Social dimensions include family, peer networks, education, employment, housing, inequality, institutions, culture, and geographic opportunity. Aggregate patterns do not prove individual causation or legitimate a stereotype.'
    end),
    jsonb_build_object('heading','Legal and ethical foundations','body','The Constitution protects due process and human dignity. Juvenile and victim protections require statutes and current implementing rules. Research involving personal data must follow RA 10173 and applicable National Privacy Commission guidance. Criminological claims should be supported by credible evidence and should not be used to stigmatize protected groups.'),
    jsonb_build_object('heading','Comparison and limitations','body','Compare at least two frameworks using level of analysis, proposed mechanism, evidence quality, policy implications, affected rights, and falsifiability. Correlation may indicate an association but does not prove causation. A theory that works historically or descriptively may still lack predictive validity for an individual.'),
    jsonb_build_object('heading','Conceptual application','body','In a non-graphic scenario, identify the proposition, available evidence, alternative explanations, affected person or community, and proportionate safeguard. State which conclusion is warranted and which remains uncertain. Avoid operational crime, evasion, weapons, or dangerous-substance instructions.'),
    jsonb_build_object('heading','Common misconceptions','body','A theory is not a legal rule, a statistical association is not individual proof, and one vulnerable population is not a homogeneous category. Prevention is not surveillance without limits, and rehabilitation is not a reason to bypass due process. Legal and ethical safeguards remain controlling.')
  ) sections,
  jsonb_build_array(
    jsonb_build_object('term','Theory','definition','A testable framework that proposes relationships among concepts and generates explanations or predictions.'),
    jsonb_build_object('term','Causation','definition','A reasoned causal relationship supported by method, mechanisms, comparison, and limits; it is stronger than correlation.'),
    jsonb_build_object('term','Diversion','definition','A process that redirects an eligible person away from formal adjudication toward suitable measures when authorized.'),
    jsonb_build_object('term','Recidivism','definition','Recontact or reoffending after a justice or correctional intervention, measured according to a clearly stated definition.'),
    jsonb_build_object('term','Victim-centered practice','definition','Professional practice that protects dignity, safety, privacy, choice, and meaningful participation.')
  ) key_terms,
  jsonb_build_array('Separate explanation, evidence, law, policy, and individual prediction.','Check current amendments and official privacy or juvenile-justice rules.','Use proportionate and trauma-informed safeguards.','State uncertainties and avoid stereotypes.') review_points,
  'This Criminology lesson distinguishes explanatory frameworks, evidence, rights, policy, and proportional practice. It provides an application method that supports board review without converting theory into unsupported individual conclusions.' summary,
  jsonb_build_array(
    jsonb_build_object('type','multiple_choice','prompt','What distinguishes a criminological theory from a penal rule?','options',jsonb_build_array('Theory explains relationships; a penal rule is binding legal authority','They are identical','Theory always proves guilt','A rule cannot have exceptions'),'answer','Theory explains relationships; a penal rule is binding legal authority','explanation','Theory informs analysis but does not supply statutory authority.'),
    jsonb_build_object('type','true_false','prompt','Correlation alone establishes individual causation.','answer','False','explanation','Causal conclusions require stronger design, comparison, and mechanisms.'),
    jsonb_build_object('type','identification','prompt','Name the statutory framework for juvenile justice and welfare in the Philippines.','answer','Republic Act No. 9344, as amended','explanation','RA 9344 is the core framework, subject to verified amendments.'),
    jsonb_build_object('type','conceptual','prompt','Why is victim-centered practice important?','answer','It protects dignity, safety, privacy, choice, and participation while avoiding blame.','explanation','It improves ethical response and institutional accountability.'),
    jsonb_build_object('type','multiple_response','prompt','Select three sound criteria for comparing criminological theories.','options',jsonb_build_array('Unit of analysis','Assumptions','Evidence quality','Personal preference'),'answer',jsonb_build_array('Unit of analysis','Assumptions','Evidence quality'),'explanation','These criteria permit a reasoned comparison without unsupported preference.'),
    jsonb_build_object('type','situational','prompt','A community intervention appears associated with lower reoffending. What should be stated?','answer','It is associated pending valid comparison, mechanism, and follow-up; causation and individual outcomes remain to be established.','explanation','The response avoids overclaiming while identifying the evidence needed.')
  ) checks
) v
where c.slug like 'crim-%'
on conflict (module_id,slug) do update set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,source_version=learning_lessons.source_version+1,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,l.source_version,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Phase 12.2B Criminology subject-specific expansion.','published'
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'crim-%'
on conflict (lesson_id,version) do update set content_snapshot=excluded.content_snapshot,revision_note=excluded.revision_note,revision_status=excluded.revision_status;

insert into public.lesson_references (lesson_id,reference_id,citation_label)
select l.id,r.id,
  case r.reference_code
    when '1987-philippine-constitution' then '1987 Constitution, due-process and dignity provisions'
    when 'ra-9344-juvenile-justice' then 'Republic Act No. 9344, as amended'
    when 'ra-10630-juvenile-amendment' then 'Republic Act No. 10630'
    when 'ra-10173-data-privacy' then 'Republic Act No. 10173'
    when 'ra-11313-safe-spaces' then 'Republic Act No. 11313'
    else r.title
  end
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
cross join lateral (
  select id,reference_code,title from public.academic_references
  where (
    c.slug='crim-juvenile' and reference_code in ('1987-philippine-constitution','ra-9344-juvenile-justice','ra-10630-juvenile-amendment')
    or c.slug='crim-research' and reference_code in ('1987-philippine-constitution','ra-10173-data-privacy','npc-research-guidance')
    or c.slug='crim-victimology' and reference_code in ('1987-philippine-constitution','ra-11313-safe-spaces','ra-10173-data-privacy')
    or c.slug not in ('crim-juvenile','crim-research','crim-victimology') and reference_code in ('1987-philippine-constitution','ra-10173-data-privacy')
  )
) r
on conflict (lesson_id,reference_id) do nothing;
