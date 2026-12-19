#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const output = resolve(process.argv[2] ?? join(root, "docs/academic/review_packet"));
const subjects = [
  ["CLJ", 6, 33, [11, 19, 50, 18, 2, 0], "https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CLJ.pdf", "CLJ-RULE"],
  ["CRIMINOLOGY", 7, 29, [0, 31, 51, 15, 2, 1], "https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Criminology.pdf", "CRIM-2025"],
  ["CDI", 8, 27, [0, 30, 50, 16, 3, 1], "https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CDI.pdf", "CDI-STATUTE"],
  ["LEA", 6, 23, [5, 26, 49, 13, 7, 0], "https://www.prc.gov.ph/sites/default/files/ANNEX%20A_LEA.pdf", "LEA-PRINT"],
  ["FS", 7, 22, [9, 21, 51, 16, 2, 1], "https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Forensic%20Science.pdf", "FS-AGGREGATE"],
  ["CA", 3, 12, [10, 20, 50, 10, 10, 0], "https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Corad_0.pdf", "CA-AGGREGATE"],
];
const bloomNames = ["Remembering", "Understanding", "Applying", "Analyzing", "Evaluating", "Creating"];
const bloomIndex = new Map(bloomNames.map((name, index) => [name, index]));
for (const [abbr, index] of [["R", 0], ["U", 1], ["Ap", 2], ["An", 3], ["E", 4], ["C", 5]]) bloomIndex.set(abbr, index);
const read = (relative) => readFileSync(join(root, relative), "utf8");
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const cells = (line) => line.slice(1, -1).split("|").map((value) => value.trim());
const csv = (rows, columns) => [columns.join(","), ...rows.map((row) => columns.map((column) => `"${String(row[column] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n") + "\n";
const relativeLesson = (subject, topic) => {
  if (subject === "CRIMINOLOGY" && topic === 4) return "docs/LEARNING_CONTENT_PILOT_PROFESSIONAL_ETHICS_REVISION.md";
  const prefix = `${subject}_${String(topic).padStart(2, "0")}_`;
  const match = readdirSync(join(root, "docs/academic")).filter((name) => name.startsWith(prefix) && name.endsWith(".md"));
  assert(match.length === 1, `Expected one lesson for ${prefix}; got ${match.length}`);
  return `docs/academic/${match[0]}`;
};

const draftRows = [], outcomeRows = [], slotRows = [], sampleRows = [];
const sourceCache = new Map();
function lessonMeta(path) {
  if (sourceCache.has(path)) return sourceCache.get(path);
  const content = read(path);
  assert(/UNAPPROVED ACADEMIC DRAFT/i.test(content), `${path} lacks unapproved-draft label`);
  const sourceIds = [...new Set([...content.matchAll(/^\|\s*(S\d+)\s*\|/gm)].map((match) => match[1]))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  assert(sourceIds.length > 0 || path === "docs/LEARNING_CONTENT_PILOT_PROFESSIONAL_ETHICS_REVISION.md", `${path} has no source matrix IDs`);
  const value = { content, sourceIds, hash: sha256(content) };
  sourceCache.set(path, value);
  return value;
}
function parseCrosswalk(subject, path) {
  const rows = new Map();
  for (const line of read(path).split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const parts = cells(line);
    const position = parts.slice(0, 3).findIndex((part) => /^\d\.\d+$/.test(part));
    if (position < 0) continue;
    const outcome = parts[position];
    let count, vector;
    if (/^\[\s*\d+(?:\s*,\s*\d+){5}\s*\]$/.test(parts.at(-1))) {
      vector = parts.at(-1).match(/\d+/g).map(Number);
      count = Number(parts.at(-2));
    } else if (parts.slice(-7).every((part) => /^\d+$/.test(part))) {
      count = Number(parts.at(-7));
      vector = parts.slice(-6).map(Number);
    } else continue;
    assert(!rows.has(outcome), `${subject} duplicate outcome ${outcome}`);
    assert(vector.reduce((sum, value) => sum + value, 0) === count, `${subject} outcome ${outcome} count/vector mismatch`);
    rows.set(outcome, { wording: parts[position + 1], count, vector });
  }
  return rows;
}
function parseSlots(subject, path) {
  const prefix = subject === "CRIMINOLOGY" ? "CRIM" : subject;
  const register = new Map();
  for (const line of read(path).split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const parts = cells(line);
    const first = parts[0].split(" / ")[0];
    const range = new RegExp(`^${prefix}-(\\d{3})(?:[\\u2013\\u002d](?:${prefix}-)?(\\d{3}))?$`).exec(first);
    if (!range) continue;
    const start = Number(range[1]), end = Number(range[2] ?? range[1]);
    const outcome = parts.slice(1, 4).map((value) => /^(\d\.\d+)/.exec(value)?.[1]).find(Boolean);
    if (!outcome) continue;
    const vectorCell = parts.find((value) => /^\[\s*\d+(?:\s*,\s*\d+){5}\s*\]$/.test(value));
    const bloomCell = parts.find((value) => bloomIndex.has(value));
    let levels;
    if (vectorCell) levels = vectorCell.match(/\d+/g).flatMap((value, index) => Array(Number(value)).fill(index));
    else if (bloomCell) levels = Array(end - start + 1).fill(bloomIndex.get(bloomCell));
    else continue;
    assert(levels.length === end - start + 1, `${subject} slot range ${first} has invalid Bloom count`);
    for (let id = start; id <= end; id++) {
      const old = register.get(id), next = { outcome, level: levels[id - start] };
      assert(!old || (old.outcome === next.outcome && old.level === next.level), `${subject} conflicting slot ${id}`);
      register.set(id, next);
    }
  }
  return register;
}
function sampleBlocks(subject, path) {
  const lines = read(path).split(/\r?\n/);
  const starts = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const match = subject === "CLJ" ? /^### Sample (\d+)\b/.exec(line)
      : subject === "CRIMINOLOGY" ? /^\*\*(T\d-S\d+)\b/.exec(line)
      : subject === "CDI" ? /^\*\*(CDI-\d\d-S\d+)\b/.exec(line)
      : subject === "LEA" ? /^\*\*(LEA-S\d+)\b/.exec(line)
      : subject === "ETH" ? /^#### Item (\d+)\b/.exec(line)
      : /^### Sample ((?:FS|CA)-S\d+-(?:MCQ|CR))\b/.exec(line);
    if (match) starts.push({ index, id: subject === "CLJ" ? `CLJ-S${match[1]}` : subject === "ETH" ? `ETH-${match[1].padStart(2, "0")}` : match[1] });
  }
  return starts.map((start, position) => {
    let end = starts[position + 1]?.index ?? lines.length;
    for (let line = start.index + 1; line < end; line++) {
      if (/^#{2,3} /.test(lines[line]) || subject === "ETH" && /^### /.test(lines[line])) { end = line; break; }
    }
    const body = lines.slice(start.index, end).map((line) => line.trimEnd()).join("\n").trim();
    const key = /\*\*(?:Key|Answer):?\*\*\s*([ABCD])\b|\*\*(?:Key|Answer):\s*([ABCD])\b/.exec(body);
    const outcome = /(?:Outcome(?:\/Bloom)?|TOS|Map(?:ping)?):?[^\n]*?\b([1-8]\.\d+)\b/i.exec(body)?.[1] ?? "";
    const sourceReferenceText = body.split("\n").filter((line) => /\b(?:source|sources|citation|mapping|matrix)\b/i.test(line)).join("\n");
    const citedText = sourceReferenceText.replace(start.id, "");
    const expandedRanges = citedText.replace(/\bS(\d+)\s*[-–]\s*S(\d+)\b/g, (whole, first, last) => {
      const startNumber = Number(first), endNumber = Number(last);
      assert(endNumber >= startNumber && endNumber - startNumber <= 30, `${subject} ${start.id} has invalid source-ID range ${whole}`);
      return Array.from({ length: endNumber - startNumber + 1 }, (_, index) => `S${startNumber + index}`).join(" ");
    });
    const sourceIds = [...new Set([...expandedRanges.matchAll(/\bS\d+\b/g)].map((match) => match[0]))].join(";");
    const answer = key?.[1] ?? key?.[2] ?? "";
    assert(answer || /rubric|scoring guide/i.test(body), `${subject} ${start.id} lacks a key or scoring rubric`);
    return { id: start.id, line: start.index + 1, body, key: answer, outcome, sourceIds, sourceReferenceText };
  });
}
const expectedSamples = { CLJ: 6, CRIMINOLOGY: 12, CDI: 16, LEA: 12, FS: 14, CA: 6, ETH: 15 };
for (const [subject, topicCount, outcomeCount, vector, prcUrl, discrepancy] of subjects) {
  const crosswalkPath = `docs/academic/${subject}_OUTCOME_CROSSWALK.md`;
  const blueprintPath = `docs/academic/${subject}_ASSESSMENT_BLUEPRINT.md`;
  const outcomes = parseCrosswalk(subject, crosswalkPath);
  const slots = parseSlots(subject, blueprintPath);
  assert(outcomes.size === outcomeCount, `${subject}: expected ${outcomeCount} outcomes, got ${outcomes.size}`);
  assert(slots.size === 100 && [...slots.keys()].every((id) => id >= 1 && id <= 100), `${subject}: slots must be 001-100`);
  const actual = new Map([...outcomes.keys()].map((id) => [id, [0, 0, 0, 0, 0, 0]]));
  for (const [id, slot] of slots) {
    assert(actual.has(slot.outcome), `${subject}: slot ${id} has unknown outcome ${slot.outcome}`);
    actual.get(slot.outcome)[slot.level]++;
    const topic = Number(slot.outcome.split(".")[0]);
    const lessonPath = relativeLesson(subject, topic);
    const meta = lessonMeta(lessonPath);
    const sampleId = subject === "CRIMINOLOGY" && id >= 36 && id <= 50 ? `ETH-${String(id - 35).padStart(2, "0")}` : "";
    slotRows.push({ subject, slot_id: `${subject === "CRIMINOLOGY" ? "CRIM" : subject}-${String(id).padStart(3, "0")}`, outcome_id: slot.outcome, bloom: bloomNames[slot.level], draft_file: lessonPath, draft_sha256: meta.hash, source_matrix_ids: meta.sourceIds.join(";"), item_id: sampleId, item_status: sampleId ? "UNAPPROVED_DRAFT_ITEM" : "ALLOCATION_ONLY_NOT_AUTHORED", answer_key: "", reviewer_status: "UNREVIEWED", discrepancy_id: discrepancy });
  }
  for (const [id, record] of outcomes) {
    assert(actual.get(id).every((value, index) => value === record.vector[index]), `${subject}: ${id} slot/crosswalk mismatch`);
    const topic = Number(id.split(".")[0]);
    const lessonPath = relativeLesson(subject, topic);
    outcomeRows.push({ subject, outcome_id: id, official_wording_draft_transcription: record.wording, items: record.count, bloom_vector: record.vector.join(";"), draft_file: lessonPath, prc_source: prcUrl, review_status: "UNREVIEWED", discrepancy_id: discrepancy });
  }
  assert(vector.every((value, index) => [...actual.values()].reduce((sum, cells) => sum + cells[index], 0) === value), `${subject}: subject vector mismatch`);
  for (let topic = 1; topic <= topicCount; topic++) {
    const draftFile = relativeLesson(subject, topic), meta = lessonMeta(draftFile);
    draftRows.push({ subject, topic, draft_file: draftFile, sha256: meta.hash, outcome_ids: [...outcomes.keys()].filter((id) => Number(id.split(".")[0]) === topic).join(";"), source_matrix_ids: meta.sourceIds.join(";"), database_lesson_id: "UNMAPPED", active_revision: "UNKNOWN", author_identity: "UNVERIFIED", review_status: "UNAPPROVED_DRAFT", discrepancy_id: discrepancy });
  }
  const samples = sampleBlocks(subject, blueprintPath);
  assert(samples.length === expectedSamples[subject], `${subject}: expected ${expectedSamples[subject]} samples, got ${samples.length}`);
  for (const item of samples) {
    assert(outcomes.has(item.outcome), `${subject} ${item.id} has an unknown outcome ${item.outcome}`);
    const lesson = lessonMeta(relativeLesson(subject, Number(item.outcome.split(".")[0])));
    assert(item.sourceIds.split(";").filter(Boolean).every((id) => lesson.sourceIds.includes(id)), `${subject} ${item.id} has an unmatched source ID`);
    sampleRows.push({ subject, sample_id: item.id, source_file: blueprintPath, line: item.line, draft_text: item.body, outcome_id: item.outcome, source_ids_in_item: item.sourceIds, cited_source_text: item.sourceReferenceText, answer_key: item.key || "RUBRIC", review_status: "UNREVIEWED", discrepancy_id: discrepancy });
  }
}
const ethicsPath = "docs/LEARNING_CONTENT_PILOT_PROFESSIONAL_ETHICS_REVISION.md";
const ethicsSamples = sampleBlocks("ETH", ethicsPath);
assert(ethicsSamples.length === 15, `ETH: expected 15 samples, got ${ethicsSamples.length}`);
for (const item of ethicsSamples) {
  assert(item.key, `${item.id} missing draft key`);
  assert(outcomeRows.some((row) => row.subject === "CRIMINOLOGY" && row.outcome_id === item.outcome), `${item.id} has an unknown outcome ${item.outcome}`);
  sampleRows.push({ subject: "CRIMINOLOGY", sample_id: item.id, source_file: ethicsPath, line: item.line, draft_text: item.body, outcome_id: item.outcome, source_ids_in_item: item.sourceIds, cited_source_text: item.sourceReferenceText, answer_key: item.key, review_status: "UNREVIEWED", discrepancy_id: "CRIM-2025" });
  const slot = slotRows.find((row) => row.item_id === item.id);
  assert(slot, `${item.id} has no blueprint slot`);
  slot.answer_key = item.key;
}
assert(draftRows.length === 37 && outcomeRows.length === 146 && slotRows.length === 600 && sampleRows.length === 81, "Packet inventory counts changed");
mkdirSync(output, { recursive: true });
for (const [name, rows, columns] of [
  ["DRAFT_INVENTORY.csv", draftRows, ["subject", "topic", "draft_file", "sha256", "outcome_ids", "source_matrix_ids", "database_lesson_id", "active_revision", "author_identity", "review_status", "discrepancy_id"]],
  ["OUTCOME_REGISTER.csv", outcomeRows, ["subject", "outcome_id", "official_wording_draft_transcription", "items", "bloom_vector", "draft_file", "prc_source", "review_status", "discrepancy_id"]],
  ["SLOT_REGISTER.csv", slotRows, ["subject", "slot_id", "outcome_id", "bloom", "draft_file", "draft_sha256", "source_matrix_ids", "item_id", "item_status", "answer_key", "reviewer_status", "discrepancy_id"]],
  ["FORMATIVE_SAMPLE_REGISTER.csv", sampleRows, ["subject", "sample_id", "source_file", "line", "draft_text", "outcome_id", "source_ids_in_item", "cited_source_text", "answer_key", "review_status", "discrepancy_id"]],
]) writeFileSync(join(output, name), csv(rows, columns), "utf8");
console.log(JSON.stringify({ drafts: draftRows.length, outcomes: outcomeRows.length, allocationSlots: slotRows.length, formativeSamples: sampleRows.length, published: 0, output }));
