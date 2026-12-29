// ONE SEARCH FOR FG CODE OR PO NUMBER (the owner, 29-Dec-2026, REQUIREMENTS §467) across F/QC/13, 34, 35, 36 and 37.
// Held to it: a part of the FG code or PO number finds the record whatever the spaces, dashes or capitals; F/QC/13's
// item code counts as its FG code; nothing typed finds nothing; the newest record comes first.
// Run: npm run test:unit -- jobSearch467
import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "../src/types";
import { findJobs, jobKey, JOB_SEARCH_DOCUMENT_IDS } from "../src/engine/jobSearch";

function rec(id: string, documentId: string, dueDate: string, header: Record<string, string>): RecordInstance {
  return { id, documentId, periodKey: dueDate, dueDate, status: "Verified", isDemo: false, data: { header, rows: [] }, createdAt: dueDate, updatedAt: dueDate } as RecordInstance;
}

const records = [
  rec("a", "qc-inspection-pouching", "2026-12-01", { fgCode: "FGLA 19377", poNumber: "89480", jobName: "Pouch job" }),
  rec("b", "qc-inprocess-printing", "2026-12-20", { itemCode: "FGLA-19377", poNumber: "90011" }),
  rec("c", "qc-inspection-slitting", "2026-12-10", { fgCode: "FGXY 55", poNumber: "12345" }),
];

test("§467 the five formats are the owner's picture's", () => {
  assert.deepEqual([...JOB_SEARCH_DOCUMENT_IDS].sort(), ["qc-inprocess-printing", "qc-inspection-pouching", "qc-inspection-printed-film", "qc-inspection-sb-lamination", "qc-inspection-slitting"]);
});

test("§467 FG code found whatever the spaces, dashes and capitals; item code counts; newest first", () => {
  assert.deepEqual(findJobs(records, "fgla19377").map((h) => h.record.id), ["b", "a"]);
  assert.deepEqual(findJobs(records, "FGLA 19377").map((h) => h.record.id), ["b", "a"]);
  assert.deepEqual(findJobs(records, "19377").map((h) => h.record.id), ["b", "a"]);
});

test("§467 PO number found, part of it too", () => {
  assert.deepEqual(findJobs(records, "12345").map((h) => h.record.id), ["c"]);
  assert.deepEqual(findJobs(records, "8948").map((h) => h.record.id), ["a"]);
  assert.equal(findJobs(records, "89480")[0].job, "Pouch job");
});

test("§467 nothing typed, or no match, finds nothing", () => {
  assert.equal(findJobs(records, "").length, 0);
  assert.equal(findJobs(records, "  - ").length, 0);
  assert.equal(findJobs(records, "99999").length, 0);
  assert.equal(jobKey(" Fg-La 1 "), "fgla1");
});
