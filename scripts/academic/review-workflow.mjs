#!/usr/bin/env node
// Offline editorial worksheet and synthetic-only lifecycle rehearsal. Never imports or publishes.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const packet = join(root, "docs/academic/review_packet");
const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const read = (path) => readFileSync(join(root, path), "utf8");

export function parseCsv(input) {
  const records = [];
  let row = [], cell = "", quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') { cell += '"'; index++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); records.push(row); row = []; cell = ""; }
    else cell += char;
  }
  assert(!quoted, "Unclosed CSV field");
  if (cell || row.length) { row.push(cell); records.push(row); }
  const [headers, ...values] = records;
  return values.filter((row) => row.length > 1).map((row) => {
    assert(row.length === headers.length, "CSV column mismatch");
    return Object.fromEntries(headers.map((header, index) => [header, row[index]]));
  });
}
const csv = (rows, headers) => [headers.join(","), ...rows.map((row) => headers.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n") + "\n";
const packetCsv = (name) => parseCsv(read(`docs/academic/review_packet/${name}`));
const urls = (text) => [...new Set([...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((match) => match[1]))];

export function buildWorksheet() {
  const samples = packetCsv("FORMATIVE_SAMPLE_REGISTER.csv");
  const outcomes = packetCsv("OUTCOME_REGISTER.csv");
  const direct = packetCsv("DIRECT_SOURCE_MAP.csv");
  const directById = new Map(direct.map((row) => [row.sample_id, row]));
  assert(samples.length === 81 && direct.length === 21 && directById.size === 21, "Sample/source map count mismatch");
  const outcomeByKey = new Map(outcomes.map((row) => [`${row.subject}:${row.outcome_id}`, row]));
  assert(outcomeByKey.size === 146, "Outcome register mismatch");
  const rowById = new Map();
  const mapped = [], rows = [];
  for (const sample of samples) {
    if (!sample.source_ids_in_item) {
      const source = directById.get(sample.sample_id);
      assert(source && source.primary_pinpoints && source.primary_urls && source.mapping_status, `Unmapped direct citation ${sample.sample_id}`);
      assert(source.primary_urls.split(";").every((url) => /^https:\/\//.test(url)), `Non-HTTPS source ${sample.sample_id}`);
      mapped.push({ ...sample, ...source, content_sha256: sha256(sample.draft_text) });
      continue;
    }
    const outcome = outcomeByKey.get(`${sample.subject}:${sample.outcome_id}`);
    assert(outcome, `Missing outcome ${sample.sample_id}`);
    const lesson = read(outcome.draft_file);
    const references = sample.source_ids_in_item.split(";").map((id) => {
      const line = lesson.split(/\r?\n/).find((text) => new RegExp(`^\\|\\s*${id}\\s*\\|`).test(text));
      assert(line, `Missing lesson source ${sample.sample_id}:${id}`);
      const doiLinks = [...line.matchAll(/\bdoi:(10\.\d{4,9}\/[^\s;,|]+)/gi)].map((match) => `https://doi.org/${match[1].replace(/[.)]+$/, "")}`);
      const links = [...new Set([...urls(line), ...doiLinks])];
      return { id, line, links };
    });
    const body = sample.draft_text;
    const marker = /\*\*(?:Key|Answer|Feedback|Rationale|Scoring guide|Rubric)/i.exec(body);
    assert(marker, `Missing rationale/scoring marker ${sample.sample_id}`);
    const question = body.slice(0, marker.index).trim();
    const explanation = body.slice(marker.index).split(/\*\*Map(?:ping)?:/i)[0].trim();
    assert(question && explanation, `Incomplete worksheet text ${sample.sample_id}`);
    rows.push({
      item_id: sample.sample_id, origin: "EXISTING_FORMATIVE_SAMPLE", subject: sample.subject,
      outcome_id: sample.outcome_id, competency: outcome.official_wording_draft_transcription,
      question, draft_answer_or_rubric: sample.answer_key, draft_rationale_or_feedback: explanation,
      source_pinpoints: references.map(({ id, line }) => `${id}: ${line.split("|")[2]?.trim() ?? ""}`).join("; "),
      source_urls: [...new Set(references.flatMap(({ links }) => links))].join(";"),
      source_status: references.every(({ links }) => links.length > 0)
        ? "LESSON_MATRIX_LINKED_NOT_INDEPENDENTLY_CHECKED" : "BIBLIOGRAPHIC_SOURCE_LOCATOR_PENDING",
      source_gate: sample.discrepancy_id,
      content_sha256: sha256(body), content_version: `sha256:${sha256(body).slice(0, 12)}`,
      source_file: sample.source_file, source_file_sha256: sha256(read(sample.source_file)),
      author_id: "UNVERIFIED", reviewer_id: "", reviewer_decision: "", reviewer_note: "", reviewed_sha256: "", decided_at: "",
    });
    assert(!rowById.has(sample.sample_id), `Duplicate sample ${sample.sample_id}`);
    rowById.set(sample.sample_id, true);
  }
  assert(mapped.length === 21 && rows.length === 60, "Direct/source-ID sample partition mismatch");
  assert(new Set(mapped.map((row) => row.sample_id)).size === 21, "Duplicate mapped item");

  const candidateFile = "docs/academic/NEW_ASSESSMENT_DRAFTS_V1.md";
  const candidateText = read(candidateFile);
  const sections = [...candidateText.matchAll(/^## (CAD-V1-[A-Z]+-\d+) — ([A-Z]+-\d{3}); outcome (\d\.\d+); ([^\n]+)\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)];
  assert(sections.length === 6, `Expected six candidate sections; got ${sections.length}`);
  const subjectFor = { CRIM: "CRIMINOLOGY" };
  for (const section of sections) {
    const [, id, slot, outcomeId, bloom, body] = section;
    const subject = subjectFor[slot.split("-")[0]] ?? slot.split("-")[0];
    const outcome = outcomeByKey.get(`${subject}:${outcomeId}`);
    assert(outcome, `Unknown candidate outcome ${id}`);
    const text = section[0].trim();
    const prompt = /\*\*Prompt:\*\*\s*([\s\S]*?)(?=\*\*Draft (?:key|scoring guide))/i.exec(body)?.[1]?.trim();
    const rationale = /\*\*Draft (?:key|scoring guide)[\s\S]*?(?=\*\*Sources?:\*\*)/i.exec(body)?.[0]?.trim();
    const answer = /\*\*Draft key:\s*([A-D])\./i.exec(body)?.[1] ?? (body.includes("**Draft scoring guide") ? "RUBRIC" : "");
    const sourceSection = /\*\*Sources?:\*\*\s*([\s\S]*?)(?=\*\*Review note:)/i.exec(body)?.[1] ?? "";
    assert(prompt && rationale && answer && urls(sourceSection).length > 0, `Incomplete candidate ${id}`);
    assert(bloom && slot, `Missing cognitive placement ${id}`);
    rows.push({
      item_id: id, origin: "NEW_UNAPPROVED_CANDIDATE", subject, outcome_id: outcomeId,
      competency: outcome.official_wording_draft_transcription, question: prompt,
      draft_answer_or_rubric: answer, draft_rationale_or_feedback: rationale,
      source_pinpoints: sourceSection.replace(/\]\([^)]*\)/g, "").trim(), source_urls: urls(sourceSection).join(";"),
      source_status: "DIRECT_PRIMARY_LINKS_NOT_INDEPENDENTLY_CHECKED",
      source_gate: { CLJ: "CLJ-RULE", CDI: "CDI-STATUTE", LEA: "LEA-PRINT", CRIMINOLOGY: "CRIM-2025", FS: "FS-AGGREGATE", CA: "CA-AGGREGATE" }[subject],
      content_sha256: sha256(text), content_version: `sha256:${sha256(text).slice(0, 12)}`,
      source_file: candidateFile, source_file_sha256: sha256(candidateText),
      author_id: "UNVERIFIED", reviewer_id: "", reviewer_decision: "", reviewer_note: "", reviewed_sha256: "", decided_at: "",
    });
  }
  assert(rows.length === 66 && new Set(rows.map((row) => row.item_id)).size === 66, "Worksheet inventory mismatch");
  for (const row of rows) row.review_bundle_sha256 = sha256(JSON.stringify([
    row.item_id, row.content_sha256, row.competency, row.source_pinpoints, row.source_urls,
    row.source_status, row.source_gate, row.source_file_sha256,
  ]));
  return { rows, mapped };
}

export function validateDecision(item, decision) {
  assert(["APPROVE", "REJECT", "REQUEST_REVISION"].includes(decision.decision), "Invalid decision");
  assert(decision.item_id === item.item_id && decision.reviewed_sha256 === item.content_sha256, "Decision does not match exact item version");
  assert(decision.reviewed_bundle_sha256 === item.review_bundle_sha256, "Decision does not match exact review bundle");
  assert(typeof decision.reviewer_id === "string" && decision.reviewer_id.trim(), "Reviewer identity required");
  assert(typeof decision.note === "string" && decision.note.trim(), "Review reason required");
  assert(typeof decision.decided_at === "string" && /^\d{4}-\d\d-\d\dT/.test(decision.decided_at) && !Number.isNaN(Date.parse(decision.decided_at)), "ISO decision date required");
  if (decision.decision === "APPROVE") {
    assert(item.author_id && item.author_id !== "UNVERIFIED", "Cannot approve with unverified author attribution");
    assert(item.author_id !== decision.reviewer_id, "Author cannot approve own work");
    assert(decision.reviewer_qualification_evidence?.trim(), "Reviewer qualification evidence required");
    assert(decision.source_review_evidence?.trim(), "Source review evidence required");
    assert(!/HOLD|UNRESOLVED|MISMATCH|PENDING/.test(item.source_status), "Unresolved source issue blocks approval");
    if (item.source_gate) assert(decision.curriculum_resolution_ref?.trim(), "Curriculum discrepancy resolution reference required");
  }
  return { item_id: item.item_id, reviewed_sha256: item.content_sha256, reviewed_bundle_sha256: item.review_bundle_sha256, decision: decision.decision,
    workflow_status: decision.decision === "APPROVE" ? "OFFLINE_APPROVAL_RECOMMENDATION_ONLY" : decision.decision,
    reviewer_id: decision.reviewer_id, decided_at: decision.decided_at };
}

export function attachAttributions(rows, attributions) {
  assert(Array.isArray(attributions), "Attributions must be an array");
  const byId = new Map(rows.map((row) => [row.item_id, row]));
  const seen = new Set();
  for (const attribution of attributions) {
    const row = byId.get(attribution.item_id);
    assert(row && !seen.has(attribution.item_id), `Unknown or duplicate attribution ${attribution.item_id}`);
    assert(row.content_sha256 === attribution.content_sha256, `Stale attribution ${attribution.item_id}`);
    assert(row.review_bundle_sha256 === attribution.review_bundle_sha256, `Stale attribution bundle ${attribution.item_id}`);
    assert(typeof attribution.author_id === "string" && attribution.author_id.trim()
      && attribution.author_id !== "UNVERIFIED" && attribution.evidence_ref?.trim(), `Unverified author ${attribution.item_id}`);
    row.author_id = attribution.author_id;
    seen.add(attribution.item_id);
  }
  return rows;
}

export function rehearseSyntheticDraftImport() {
  const text = "Synthetic civic-learning question: compare two privacy-safe school outreach summaries.";
  const item = { item_id: "SYNTHETIC-ONLY-001", author_id: "synthetic_author", source_status: "SYNTHETIC_SOURCE_REVIEWED",
    content_sha256: sha256(text), review_bundle_sha256: sha256(`synthetic-bundle:${text}`) };
  const base = { item_id: item.item_id, reviewed_sha256: item.content_sha256, reviewed_bundle_sha256: item.review_bundle_sha256, reviewer_id: "synthetic_reviewer",
    decided_at: "2026-12-19T00:00:00Z", note: "Synthetic workflow rehearsal only", reviewer_qualification_evidence: "synthetic fixture",
    source_review_evidence: "synthetic fixture" };
  for (const decision of ["APPROVE", "REJECT", "REQUEST_REVISION"]) validateDecision(item, { ...base, decision });
  const failures = [
    { ...base, decision: "APPROVE", reviewed_sha256: sha256("changed") },
    { ...base, decision: "APPROVE", reviewer_id: item.author_id },
    { ...base, decision: "APPROVE", source_review_evidence: "" },
  ];
  for (const decision of failures) {
    let rejected = false;
    try { validateDecision(item, decision); } catch { rejected = true; }
    assert(rejected, "Synthetic negative decision unexpectedly accepted");
  }
  // Rehearsal ends at the draft boundary. There is no database or learner-facing transition.
  const simulated = { item_id: item.item_id, import_state: "DRAFT", learner_visible: false,
    published: false, source_version: item.content_sha256, database_id: null };
  assert(!simulated.learner_visible && !simulated.published && simulated.database_id === null, "Draft isolation failed");
  return { synthetic_item: 1, decisions_exercised: 3, negative_decisions_rejected: failures.length,
    simulated_import_state: simulated.import_state, learner_visible: false, database_operations: 0 };
}

const worksheetHeaders = ["item_id", "origin", "subject", "outcome_id", "competency", "question", "draft_answer_or_rubric",
  "draft_rationale_or_feedback", "source_pinpoints", "source_urls", "source_status", "source_gate", "content_sha256", "content_version",
  "source_file", "source_file_sha256", "review_bundle_sha256", "author_id", "reviewer_id", "reviewer_decision", "reviewer_note", "reviewed_sha256", "decided_at"];
const mappedHeaders = ["sample_id", "outcome_id", "primary_pinpoints", "primary_urls", "mapping_status", "remaining_review_issue", "content_sha256"];
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] ?? "build";
  if (mode === "build") {
    const { rows, mapped } = buildWorksheet();
    writeFileSync(join(packet, "REVIEWER_WORKSHEET.csv"), csv(rows, worksheetHeaders), "utf8");
    writeFileSync(join(packet, "DIRECT_SOURCE_REVIEW.csv"), csv(mapped, mappedHeaders), "utf8");
    console.log(JSON.stringify({ reviewerWorksheet: rows.length, directSourceReview: mapped.length, decisionsRecorded: 0 }));
  } else if (mode === "validate") {
    assert(process.argv[3], "Usage: review-workflow.mjs validate <decisions.json> [attributions.json]");
    const { rows } = buildWorksheet();
    if (process.argv[4]) attachAttributions(rows, JSON.parse(readFileSync(resolve(process.argv[4]), "utf8")));
    const items = new Map(rows.map((row) => [row.item_id, row]));
    const decisionBytes = readFileSync(resolve(process.argv[3]), "utf8");
    const decisions = JSON.parse(decisionBytes);
    assert(Array.isArray(decisions), "Decisions must be an array");
    const seen = new Set();
    const results = decisions.map((decision) => {
      const item = items.get(decision.item_id);
      assert(item, `Unknown item ${decision.item_id}`);
      const key = `${decision.item_id}:${decision.reviewed_bundle_sha256}`;
      assert(!seen.has(key), `Duplicate decision ${key}`);
      seen.add(key);
      return validateDecision(item, decision);
    });
    console.log(JSON.stringify({ validated: results.length, decision_file_sha256: sha256(decisionBytes),
      note: "Offline recommendations only; no academic or publication state changed" }));
  } else if (mode === "rehearse") console.log(JSON.stringify(rehearseSyntheticDraftImport()));
  else throw new Error("Unknown mode");
}
