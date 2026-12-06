insert into public.academic_references
(reference_code,title,publisher,published_on,source_url,source_type,verification_status,verification_note,verified_at)
values
('ra-10592-sentencing','Republic Act No. 10592','Official Gazette','2013-05-24','https://www.officialgazette.gov.ph/2013/05/24/republic-act-no-10592-s-2013/','statute','verified','Good conduct time allowance amendment; verify implementing and judicial guidance.',timezone('utc',now())),
('ra-9344-juvenile-justice','Republic Act No. 9344, Juvenile Justice and Welfare Act','Official Gazette','2006-04-28','https://www.officialgazette.gov.ph/2006/04/28/republic-act-no-9344-s-2006/','statute','verified','Juvenile institutional and community corrections reference; verify RA 10630 amendments.',timezone('utc',now())),
('ra-10173-data-privacy','Republic Act No. 10173, Data Privacy Act','Official Gazette','2012-08-15','https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173-s-2012/','statute','verified','Correctional-record privacy reference.',timezone('utc',now())),
('1987-philippine-constitution','1987 Constitution of the Republic of the Philippines','Official Gazette','1987-02-02','https://www.officialgazette.gov.ph/constitutions/1987-constitution/','constitution','verified','Official constitutional text.',timezone('utc',now()))
on conflict(reference_code) do update set title=excluded.title,source_url=excluded.source_url,verification_status=excluded.verification_status,verification_note=excluded.verification_note,verified_at=excluded.verified_at;

insert into public.learning_modules (coverage_area_id,slug,title,summary,sort_order,status)
select c.id,c.slug||'-chapter-2','Treatment, Accountability, and Reintegration','A subject-specific chapter on lawful custody, support, continuity of care, and measured outcomes.',2,'published'
from public.learning_coverage_areas c where c.slug like 'ca-%'
on conflict(coverage_area_id,slug) do update set title=excluded.title,summary=excluded.summary,status=excluded.status,updated_at=timezone('utc',now());

insert into public.learning_lessons
(module_id,slug,title,introduction,learning_objectives,sections,key_terms,review_points,summary,knowledge_checks,status,verification_status,source_version,revision_note,published_at)
select m.id,c.slug||'-chapter-'||m.sort_order||'-lesson-1',v.title,v.introduction,
jsonb_build_array('Explain institutional or community correction objectives.','Compare custody, supervision, treatment, and reintegration.','Apply constitutional and statutory safeguards.','Evaluate outcomes with dignity, rights, and evidence.'),
jsonb_build_array(
 jsonb_build_object('heading','Foundations','body',v.foundation),
 jsonb_build_object('heading','Legal and human-rights foundations','body','Correctional practice is bounded by due process, dignity, equal protection, privacy, health, and applicable sentencing or juvenile-justice provisions. The Constitution applies alongside statutes, court rules, administrative guidance, and verified implementing measures.'),
 jsonb_build_object('heading','Comparison and continuity','body','Institutional, community, and treatment approaches differ in liberty restriction, supervision, resources, and reintegration needs. No approach should be selected solely by the alleged offense or convenience. Individual assessment, proportionality, records, review, and continuity of services are essential.'),
 jsonb_build_object('heading','Conceptual application','body','Consider a non-graphic correctional scenario involving a person, a lawful disposition, a support need, and an institution or community supervisor. Identify the controlling rule, affected right, proportional plan, record, and review mechanism. Do not provide evasion or harmful operational guidance.'),
 jsonb_build_object('heading','Common misconceptions','body','Punishment and accountability do not require inhuman treatment; community supervision is not simply release; and rehabilitation does not permit arbitrary deprivation. Outcome improvement must be measured while preserving legal rights and individual assessment.')
),
jsonb_build_array(
 jsonb_build_object('term','Correctional classification','definition','A lawful individualized process for assigning custody, service, risk, and support needs under applicable rules.'),
 jsonb_build_object('term','Continuity of care','definition','Coordination among health, education, supervision, family, and community supports across custody transitions.'),
 jsonb_build_object('term','Reintegration','definition','A rights-based process that reconnects a person with lawful supports, services, and stable participation.'),
 jsonb_build_object('term','Community supervision','definition','Court- or institution-authorized monitoring and support in the community under defined conditions.'),
 jsonb_build_object('term','Institutional accountability','definition','The duty to protect rights, maintain lawful custody, document decisions, and permit review.')
),
jsonb_build_array('Separate custody, treatment, supervision, and reintegration.','Use individual assessment rather than categorical assumptions.','Verify current sentencing or juvenile rules.','Measure outcomes while protecting dignity and privacy.'),v.summary,
jsonb_build_array(
 jsonb_build_object('type','multiple_choice','prompt','What should guide correctional classification?','options',jsonb_build_array('Convenience only','Verified individual needs and lawful criteria','Public stereotypes','Rank alone'),'answer','Verified individual needs and lawful criteria','explanation','Classification should be individualized and authorized.'),
jsonb_build_object('type','true_false','prompt','Community supervision is always equivalent to unrestricted release.','answer','False','explanation','Community supervision remains court- or institution-authorized and condition-based.'),
jsonb_build_object('type','identification','prompt','Name the constitutional protection that requires fair treatment and process in correctional administration.','answer','Due process under the 1987 Constitution','explanation','Correctional decisions remain subject to constitutional safeguards.'),
jsonb_build_object('type','conceptual','prompt','Why is continuity of care important?','answer','It prevents support, treatment, and supervision from breaking at custody transitions.','explanation','Continuity supports safe and measurable reintegration.'),
jsonb_build_object('type','multiple_response','prompt','Select three lawful reintegration principles.','options',jsonb_build_array('Individual assessment','Proportional support','Arbitrary restriction','Reviewed continuity'),'answer',jsonb_build_array('Individual assessment','Proportional support','Reviewed continuity'),'explanation','Reintegration requires individualized, proportionate, and reviewable support.'),
jsonb_build_object('type','situational','prompt','A person is ready for community support but lacks essential services. What is appropriate?','answer','Coordinate verified community services, lawful supervision, records, and review rather than assuming automatic success or failure.','explanation','The plan should address continuity and accountability.')
),'published','verified',2,'Phase 12.2B Correctional Administration expansion.',timezone('utc',now())
from public.learning_coverage_areas c
join public.learning_modules m on m.coverage_area_id=c.id and m.sort_order>1
cross join lateral (
 select
 case c.slug
 when 'ca-institutions' then 'Institutional Corrections and the Lawful Custody Framework'
 when 'ca-community' then 'Community-Based Corrections and Supervision'
 else 'Correctional Treatment and Reintegration' end title,
 case c.slug
 when 'ca-institutions' then 'Institutional corrections combine custody, safety, health, discipline, programming, and rights. They require clear authority and humane, reviewable administration.'
 when 'ca-community' then 'Community-based corrections use authorized supervision and support outside closed custody. It may include probation, parole, diversion, or structured reintegration according to the disposition.'
 else 'Correctional treatment identifies health, education, family, employment, and behavioral support needs while preserving dignity, privacy, and lawful accountability.' end introduction,
 case c.slug
 when 'ca-institutions' then 'Institutional administration should not confuse control with legitimacy. Safety, health, due process, classification, and remedy must operate together.'
 when 'ca-community' then 'Community supervision should be proportionate, measurable, transparent, and connected to services rather than used as unrestricted surveillance.'
 else 'Treatment should be individualized and evidence-informed, with informed participation and continuity across custody transitions.' end foundation,
 case c.slug
 when 'ca-institutions' then 'This correctional model is compared with community and treatment approaches using restriction, need, safety, rehabilitation, cost, and reintegration continuity.'
 when 'ca-community' then 'Community-based measures are compared with institutional custody using risk, rights, family and employment continuity, supervision, and verified outcomes.'
 else 'Treatment is compared with purely punitive or custodial approaches using dignity, evidence, recidivism definitions, health, and reintegration.' end summary
) v
where c.slug like 'ca-%'
on conflict (module_id,slug) do update set title=excluded.title,introduction=excluded.introduction,learning_objectives=excluded.learning_objectives,sections=excluded.sections,key_terms=excluded.key_terms,review_points=excluded.review_points,summary=excluded.summary,knowledge_checks=excluded.knowledge_checks,status=excluded.status,verification_status=excluded.verification_status,source_version=learning_lessons.source_version+1,revision_note=excluded.revision_note,updated_at=timezone('utc',now());

insert into public.lesson_revisions (lesson_id,version,content_snapshot,revision_note,revision_status)
select l.id,l.source_version,jsonb_build_object('title',l.title,'introduction',l.introduction,'objectives',l.learning_objectives,'sections',l.sections,'key_terms',l.key_terms,'review_points',l.review_points,'summary',l.summary,'knowledge_checks',l.knowledge_checks),'Phase 12.2B Correctional Administration expansion.','published'
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
where c.slug like 'ca-%'
on conflict (lesson_id,version) do update set content_snapshot=excluded.content_snapshot,revision_note=excluded.revision_note,revision_status=excluded.revision_status;

insert into public.lesson_references (lesson_id,reference_id,citation_label)
select l.id,r.id,
 case r.reference_code
  when '1987-philippine-constitution' then '1987 Constitution, due-process and dignity provisions'
  when 'ra-10592-sentencing' then 'Republic Act No. 10592'
  when 'ra-9344-juvenile-justice' then 'Republic Act No. 9344, as amended'
  else r.title
 end
from public.learning_lessons l join public.learning_modules m on m.id=l.module_id join public.learning_coverage_areas c on c.id=m.coverage_area_id
cross join lateral (
 select id,reference_code,title from public.academic_references
 where reference_code in ('1987-philippine-constitution','ra-10592-sentencing','ra-9344-juvenile-justice','ra-10173-data-privacy')
) r
on conflict (lesson_id,reference_id) do nothing;
