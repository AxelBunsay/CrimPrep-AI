#!/usr/bin/env node
// Offline editorial registers. No database, network, learner or publication access.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const packet = join(root, "docs/academic/review_packet");
const read = (name) => readFileSync(join(packet, name), "utf8");
const assert = (condition, message) => { if (!condition) throw new Error(message); };

function parseCsv(input) {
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
const formatCsv = (rows, headers) => [headers.join(","), ...rows.map((row) => headers.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n") + "\n";

const slots = parseCsv(read("SLOT_REGISTER.csv"));
const samples = parseCsv(read("FORMATIVE_SAMPLE_REGISTER.csv"));
const outcomes = parseCsv(read("OUTCOME_REGISTER.csv"));
assert(slots.length === 600 && samples.length === 81 && outcomes.length === 146, "Unexpected packet baseline");
const outcomeKeys = new Set(outcomes.map(({ subject, outcome_id }) => `${subject}:${outcome_id}`));
assert(outcomeKeys.size === 146, "Duplicate outcome identity");
const candidates = new Map([
  ["CLJ-006", "CAD-V1-CLJ-01"], ["CDI-011", "CAD-V1-CDI-01"],
  ["LEA-054", "CAD-V1-LEA-01"], ["CRIM-060", "CAD-V1-CRIM-01"],
  ["FS-099", "CAD-V1-FS-01"], ["CA-005", "CAD-V1-CA-01"],
]);
const candidateText = readFileSync(join(root, "docs/academic/NEW_ASSESSMENT_DRAFTS_V1.md"), "utf8");
for (const [slot, id] of candidates) assert(candidateText.includes(`## ${id} — ${slot};`), `Candidate ${id} not mapped to ${slot}`);
const sourceHold = new Set(["LEA:2.2", "LEA:2.3", "FS:1.1", "CA:1.3", "CA:3.1", "CDI:4.4"]);
const priorityTopics = new Set(["CLJ:2", "CLJ:6", "CRIMINOLOGY:4", "CRIMINOLOGY:5", "CDI:1", "CDI:3", "LEA:5", "FS:7", "CA:1", "CA:2"]);
const sourceDecision = { CLJ: "CLJ-RULE", CRIMINOLOGY: "CRIM-2025", CDI: "CDI-STATUTE", LEA: "LEA-PRINT", FS: "FS-AGGREGATE", CA: "CA-AGGREGATE" };

const plans = slots.filter((row) => row.item_status === "ALLOCATION_ONLY_NOT_AUTHORED").map((row) => {
  assert(outcomeKeys.has(`${row.subject}:${row.outcome_id}`), `Unknown slot outcome ${row.slot_id}`);
  const topic = row.outcome_id.split(".")[0];
  const priority = sourceHold.has(`${row.subject}:${row.outcome_id}`) ? "P0_SOURCE_RESOLUTION"
    : priorityTopics.has(`${row.subject}:${topic}`) ? "P1_RIGHTS_ETHICS_FOUNDATIONS" : "P2_BREADTH_AND_BALANCE";
  return {
    subject: row.subject, slot_id: row.slot_id, outcome_id: row.outcome_id, bloom: row.bloom,
    priority, source_gate: sourceDecision[row.subject],
    candidate_id: candidates.get(row.slot_id) ?? "", candidate_status: candidates.has(row.slot_id) ? "UNREVIEWED_PROPOSAL_NOT_FILLED" : "NO_CANDIDATE",
    difficulty: "UNCALIBRATED", item_status: row.item_status, draft_file: row.draft_file,
  };
});
assert(plans.length === 585, `Expected 585 allocation-only slots, got ${plans.length}`);
assert(plans.filter((row) => row.candidate_id).length === 6, "Expected six unreviewed candidate links");

const triage = samples.map((row) => {
  assert(outcomeKeys.has(`${row.subject}:${row.outcome_id}`), `Unknown sample outcome ${row.sample_id}`);
  assert(row.answer_key === "RUBRIC" || /^[A-D]$/.test(row.answer_key), `Invalid sample key ${row.sample_id}`);
  const sourceMode = row.source_ids_in_item ? "LOCAL_SOURCE_IDS_PRESENT" : "DIRECT_CITATION_NEEDS_EXACT_PINPOINT_MAPPING";
  return {
    subject: row.subject, sample_id: row.sample_id, outcome_id: row.outcome_id,
    response_format: row.answer_key === "RUBRIC" ? "CONSTRUCTED_RESPONSE" : "MCQ",
    structural_triage: row.source_ids_in_item ? "REUSABLE_FOR_INDEPENDENT_REVIEW" : "INCOMPLETE_LOCAL_SOURCE_MAPPING",
    source_mode: sourceMode, source_ids_in_item: row.source_ids_in_item,
    source_file: row.source_file, source_line: row.line,
    blueprint_link: row.sample_id.startsWith("ETH-") ? "UNAPPROVED_ETHICS_SLOT_LINK" : "SEPARATE_SAMPLE_NO_SLOT_LINK",
    key_status: "DRAFT_NOT_INDEPENDENTLY_SOLVED", review_status: "UNREVIEWED", discrepancy_id: row.discrepancy_id,
  };
});
assert(triage.filter((row) => row.structural_triage === "INCOMPLETE_LOCAL_SOURCE_MAPPING").length === 21, "Source mapping count changed");
assert(triage.filter((row) => row.response_format === "MCQ").length === 62, "MCQ count changed");
assert(triage.filter((row) => row.response_format === "CONSTRUCTED_RESPONSE").length === 19, "Rubric count changed");

writeFileSync(join(packet, "SLOT_DEVELOPMENT_PLAN.csv"), formatCsv(plans, ["subject", "slot_id", "outcome_id", "bloom", "priority", "source_gate", "candidate_id", "candidate_status", "difficulty", "item_status", "draft_file"]), "utf8");
writeFileSync(join(packet, "FORMATIVE_SAMPLE_TRIAGE.csv"), formatCsv(triage, ["subject", "sample_id", "outcome_id", "response_format", "structural_triage", "source_mode", "source_ids_in_item", "source_file", "source_line", "blueprint_link", "key_status", "review_status", "discrepancy_id"]), "utf8");
console.log(JSON.stringify({ allocationOnlySlots: plans.length, unreviewedCandidates: candidates.size, triagedSamples: triage.length, directCitationSamples: 21 }));
