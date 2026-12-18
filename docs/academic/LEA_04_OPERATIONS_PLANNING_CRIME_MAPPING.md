# Topic 4 — Law Enforcement Operations and Planning with Crime Mapping

> **UNAPPROVED ACADEMIC DRAFT.** This lesson teaches planning and aggregate data interpretation at a conceptual level. It excludes tactical deployment, patrol optimization, surveillance, geographic profiling methods, identifying target vulnerabilities and evasion.

## Official TOS map and measurable objectives

Annex A assigns 30 items: **[3,9,15,2,1,0]** in R/U/Ap/An/E/C order. Cells were visually checked on the rendered PRC Annex A, p. 3.

| Outcome | Exact official outcome wording | Cells / items | Measurable objective |
|---|---|---:|---|
| 4.1 | Articulate the principles and elements of planning, types of plans, classification of plan, and the law enforcement plans. Patrol Plan 2030, PGS | [3,3,0,0,0,0] / 6 | Explain strategic, administrative and resource plans; distinguish goals, objectives, activities, outputs and outcomes; identify where a plan needs a named owner, resources, legal authority, community input and review. |
| 4.2 | Discuss the key application in crime mapping and crime analysis (thematic mapping, non-graphical indicators, hotspots, spatial regression, and geographic profiling), and the geographic information of crimes | [0,3,0,0,0,0] / 3 | Explain aggregate map concepts, rates and denominators, data-quality limits, underreporting, aggregation effects and privacy safeguards; distinguish descriptive mapping from causal inference. The named geographic-profiling outcome is retained but methods are excluded. |
| 4.3 | Apply the steps in law enforcement planning and operations of PNP, BFP, PCG, NBI, PDEA and BID | [0,3,5,0,0,0] / 8 | Apply a high-level plan-review sequence to a synthetic cross-agency public-service case: mandate, outcome, responsible agency, partners, resources, rights safeguards, measures and review. This is not an operational sequence. |
| 4.4 | Assess the skills on place and environmental design, and crime incidence situation as applied to GIS | [0,0,7,0,0,0] / 7 | Apply inclusive environmental-design principles to a generic diagram and critique an aggregate synthetic map without locating real incidents or exposed persons. |
| 4.5 | Evaluate the constitutional and statutory rights of persons affected by law enforcement operations. | [0,0,3,2,1,0] / 6 | Identify and evaluate due-process, equality, privacy, expression, assembly and accountability questions in neutral public-safety planning hypotheticals, referring case-specific legal questions to authorized counsel. |

## 1. Public-service planning: from mandate to review (4.1, 4.3)

**Planning** is a reasoned process for choosing a lawful public objective, deciding how an institution will pursue it, assigning resources and reviewing results. A **strategic plan** sets an institution's longer-term direction and intended public outcomes. An **administrative plan** aligns roles, timelines, records and internal processes. A **resource plan** estimates staffing, budget, facilities, information and partner support needed for a defined service. These plan types interact, but they do not confer new powers.

A useful high-level logic model is:

| Element | Planning question | Example (synthetic) |
|---|---|---|
| Public need | What service problem do affected residents describe? | Residents report difficulty obtaining timely disaster-related public-safety information. |
| Goal | What broad public value should improve? | More accessible and reliable information service. |
| Objective | What observable change is expected, for whom, and by when? | Increase successful access to the published information channel over a stated term. |
| Activity | What lawful and proportionate service change will be tried? | Provide accessible multilingual guidance with LGU and response-agency coordination. |
| Output | What was delivered? | Number of information sessions and materials made accessible. |
| Outcome | What changed for users? | Increased rate of users able to identify the correct service channel. |
| Review | What limitations or unintended effects appeared? | Check language access, missed communities, privacy, cost and changed reporting. |

**Strategic planning** asks whether the priority addresses a real public need and fits the agency mandate. **Implementation planning** allocates responsible owners, milestones and resources. **Monitoring** checks progress and compliance. **Evaluation** asks whether the plan produced its intended result, fairly and lawfully. Confusing outputs with outcomes can make an active program appear successful even if access or safety did not improve.

The PNP's Patrol Plan 2030 and Performance Governance System (PGS) are named in the PRC outcome. This draft does not invent their current pillars, scorecards or required processes. Faculty should use current, officially issued PNP materials to explain their authorized content. The cross-agency plan-review lens remains: identify each institution's mandate, lead/support roles, lawful decision boundaries, information-sharing basis, resources, measures and oversight. A local plan must align with national law and valid local powers; a memorandum of agreement can coordinate work but cannot expand authority.

### Resource stewardship and accountability

Resource planning involves choices among staffing, time, facilities, training, technology and community-service needs. Decisions should state assumptions, alternatives, expected public benefit, distributional effects, risks and the official responsible. Budget approval, procurement and audit follow applicable law and administrative rules. A performance measure should not reward unlawful or unfair activity merely because it is easy to count. Public-service plans should include complaint routes, recordkeeping, accessible communication, data protection and after-action learning.

## 2. Crime statistics and aggregate geographic analysis (4.2)

**Crime analysis** is systematic interpretation of recorded information to describe patterns, understand uncertainty and inform lawful prevention or service decisions. **Crime mapping** displays geographically referenced information. A **thematic map** uses visual categories to show a selected attribute (such as synthetic incident counts by district). A **non-graphical indicator** is a numerical summary without map rendering, such as a count, rate, ratio, median response time or percentage of records with an unknown location. A **hotspot** is a spatial concentration relative to a defined comparison and method; it is not proof that a specific person or community is dangerous. **Spatial regression** is a family of statistical methods that examine modeled relationships among geographic observations; association is not causation. The PRC also names **geographic profiling**. This draft only identifies it as a sensitive analytical concept about inferred spatial relationships; it teaches no method, target-location inference or investigative use.

### Data quality before interpretation

Administrative records describe events that came to a system's attention and were counted under its rules. They are not a complete census of all harm. Counts can change when public trust, reporting access, definitions, staffing, recording practice, policy, jurisdiction or data systems change. The UNODC police-statistics guidelines explain that administrative-data concepts and recording points vary and that data quality and reporting practices affect comparability. Therefore, a map must disclose its source, time period, unit, definition, missingness, geocoding quality, boundary version and denominator.

Key distinctions:

- **Count vs. rate:** a larger population or more visitors can produce a larger count without a higher per-person rate. Rates require a defensible denominator matching the event and population exposure.
- **Reported vs. experienced:** recorded reports depend on awareness, willingness, access and institutional recording. Underreporting varies by type of harm and population.
- **Location vs. cause:** where a report was recorded does not establish why the event occurred.
- **Area pattern vs. individual behavior:** an aggregate district value cannot prove an individual's conduct (ecological fallacy).
- **Hotspot vs. danger label:** concentration is a description conditional on a method, scale and observation period; it is not an inherent property of residents.
- **Map change vs. real change:** new boundaries, data collection or geocoding can create apparent movement or increase.

Changing spatial units can change a pattern—the **modifiable areal unit problem**. A district map, barangay map and grid can look different because the boundaries and aggregation differ. Analysts should show multiple reasonable scales where appropriate, avoid presenting tiny counts as stable, state uncertainty and consider non-police explanations. A map is a decision aid, not a finding of guilt, a constitutional predicate or proof of causality.

### Privacy-preserving synthetic visualization

For public teaching examples, use wholly synthetic data and broad administrative units. Do not plot actual addresses, victims, complainants, named businesses or sensitive service locations. Suppress or combine small cells that could reidentify a person; remove direct identifiers and unnecessary time precision; document that the records are synthetic; restrict access to any nonpublic source data; and review the disclosure risk before publication. Aggregation reduces some risk but does not automatically anonymize data: rare events and combinations of time/place/category may still identify a person. The Data Privacy Act's principles of transparency, legitimate purpose and proportionality, together with security and data-subject protections, remain relevant to personal-information processing.

## 3. Rights-based place design and community prevention (4.4, 4.5)

Place and environmental design can improve public use through legible wayfinding, accessible paths, maintenance, appropriate lighting, safe public transport links, inclusive seating and community stewardship. These measures are not a license to exclude people considered unfamiliar or to treat poverty, age, disability, ethnicity or presence in a public place as suspicious. Consult diverse users and evaluate whether the change improves access and safety without displacement or privacy harm.

The Constitution supplies non-negotiable limits: Article III protects due process, equal protection, privacy, expression, peaceful assembly and security against unreasonable searches and seizures, subject to the text and controlling law. Public-authority planning must distinguish service design from coercive legal powers. A map cannot create reasonable suspicion, probable cause, a warrant, arrest authority or permission to collect personal information. RA 10173 governs processing of personal information, subject to its text and exceptions. Community-oriented prevention uses accessible communication, local knowledge, services and accountable feedback; it does not delegate state power to a majority or replace the rights of marginalized residents.

## Neutral classroom examples

1. **Planning case:** A fictional local government and public-safety agencies want to improve residents' access to storm-closure notices. Learners identify a lawful lead, support roles, resource needs, an accessibility measure and an outcome measure. The case includes no patrol or enforcement assignment.
2. **Synthetic map:** A made-up dataset contains monthly reports by six fictional districts. Two districts have counts 15 and 9; estimated exposure is 30,000 and 8,000 visitor-days respectively. Learners explain why counts and rates may tell different stories, identify missing information, and avoid labeling either district.
3. **Environmental design:** A generic civic-center diagram shows confusing signs and an inaccessible public route. Learners propose universal-design and maintenance improvements and a non-identifying feedback method.

## Four formative exercises with feedback

1. **Plan-component sort (concept map, 4.1/U):** Sort goal, objective, activity, output, outcome and review statements from the fictional notice-service case. **Feedback:** A delivered leaflet is an output; residents' improved ability to find the correct channel is an outcome. Each should have an accountable owner and measure.
2. **Mandate and coordination scenario (case card, 4.3/Ap):** For a fictional storm-information gap, identify a lead institution, two support roles and one limit on information sharing. **Feedback:** Apply actual statutory mandates; coordination does not transfer authority. Use only information necessary for the defined service purpose.
3. **Map interpretation audit (synthetic dataset, 4.2/U):** Compare counts and visitor-day rates and list three caveats before presenting the map. **Feedback:** Explain denominator, missing reports, boundary/time definitions and uncertainty; do not infer an individual's conduct or cause.
4. **Rights and design review (rubric-scored memo, 4.4/Ap and 4.5/E):** Assess the generic civic-center proposal against access, equality, privacy, lawful authority and a measurable public outcome; recommend one change and one review safeguard. **Feedback:** Strong work weighs competing goals, cites the relevant right/policy principle and shows how the recommendation will be evaluated without exposing identities. (4 points: legal boundary, inclusive design, privacy safeguard, outcome measure.)

## Common misconceptions

- A map is a neutral picture of all crime that occurred.
- A high count proves a high individual risk or a causal neighborhood trait.
- Hotspot identification automatically justifies a police deployment or intrusive measure.
- Spatial regression establishes why crime occurs.
- Geographic profiling is a general classroom mapping skill; this draft excludes its operational methods.
- A larger geographic unit always protects privacy, or an aggregate dataset can never reidentify someone.
- A plan is effective if it completes activities on schedule, regardless of outcomes or unequal effects.

## Key takeaways

1. Plans connect lawful public objectives, assigned responsibility, resources, measures and accountability.
2. Administrative statistics reflect reporting and recording systems, not all experienced harm.
3. Counts, rates, maps and models answer different questions; association is not causation.
4. Synthetic aggregate visualization and disclosure review reduce privacy risk, but do not make every dataset anonymous.
5. Design and prevention should improve accessible public service while preserving constitutional rights and equal treatment.

## Objective-level assessment map

| Exercise | Objective | Outcome | Practice level | Evidence |
|---|---:|---|---|---|
| 1 | 1 | 4.1 | Understanding | Correctly distinguishes plan components |
| 2 | 3 | 4.3 | Applying | Applies mandate/coordination boundaries |
| 3 | 2 | 4.2 | Understanding | Interprets synthetic aggregate data with caveats |
| 4 | 4–5 | 4.4 / 4.5 | Applying / Evaluating | Recommends a rights-based design with criteria and safeguard |

## Source-to-claim verification matrix

| ID | Claim / pinpoint | Authoritative source |
|---|---|---|
| S1 | Exact outcome wording, item totals and individual cells, visually rendered p. 3 | [PRC LEA Annex A](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_LEA.pdf) |
| S2 | Civilian policing framework, agency statutory baseline and institutional accountability | [RA 6975](https://lawphil.net/statutes/repacts/ra1990/ra_6975_1990.html); [RA 8551](https://lawphil.net/statutes/repacts/ra1998/ra_8551_1998.html) |
| S3 | Public planning, decentralized accountability and consultation principles | [RA 7160, Local Government Code](https://lawphil.net/statutes/repacts/ra1991/ra_7160_1991.html), §§2–3 |
| S4 | Disaster-risk planning, community participation, human-rights and local coordination principles | [RA 10121](https://lawphil.net/statutes/repacts/ra2010/ra_10121_2010.html), §§2–3, 15 |
| S5 | Personal-data principles, lawful basis, rights and security | [RA 10173, Data Privacy Act](https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html), §§11–13, 16, 20 |
| S6 | Philippine geographic administrative units and standard geographic coding | [Philippine Statistics Authority, PSGC](https://psa.gov.ph/classification/psgc) |
| S7 | Police administrative-statistics production, data-quality dimensions and comparability limits | UNODC, [Guidelines for the Production of Statistical Data by the Police](https://unodc.org/documents/data-and-analysis/statistics/Statistical_guideline_Police_Forces.pdf), esp. scope and quality sections |
| S8 | Official crime-map sharing and privacy/disclosure risks; mapping methodological limitations | U.S. National Institute of Justice, [Privacy in the Information Age: A Guide for Sharing Crime Maps and Spatial Data](https://nij.ojp.gov/library/publications/privacy-information-age-guide-sharing-crime-maps-and-spatial-data); [Effects of Data Quality on Predictive Hotspot Mapping](https://nij.ojp.gov/library/publications/effects-data-quality-predictive-hotspot-mapping). U.S. studies are methodological references, not Philippine law or local validation. |
| S9 | Due process, equal protection, privacy, expression, assembly and search/seizure limits | [1987 Constitution, Lawphil](https://lawphil.net/consti/cons1987.html), Art. III §§1–4, 8, 12 |

**Review limits:** Current Patrol Plan 2030/PGS issuances, agency planning circulars, local data definitions, and Philippine jurisprudence must be checked by qualified faculty/legal reviewers before formal teaching. This lesson makes no claim of operational mapping or planning competence.
