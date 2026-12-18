// F/HR/06: started by hand only, with a From - To date range on the form; the daily schedule's blank sheets go (REQUIREMENTS §450).
// Run: npm run test:unit -- hr06ByHand
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData, RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { createRecordForDocument } from "../src/engine/recordCrud";
import { paperTableFor, paperTableFits } from "../src/data/seed/qcPaperTables";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { hr06SheetsCleaned, HR06_ID } from "../src/data/hr06Cleanup";

test("F/HR/06 never falls due, even with a Daily frequency set", () => {
  ensureDocumentsSeeded();
  ensureMasterSeeded();
  const m = masterRepository.get();
  masterRepository.update({ scheduleOverrides: { ...(m.scheduleOverrides ?? {}), [HR06_ID]: { schedule: { type: "daily" }, frequency: "Daily", since: "2026-11-01" } as never } });
  const doc = documentRepository.getById(HR06_ID)!;
  assert.deepEqual(doc.schedule, { type: "as-required" });
  assert.equal(doc.frequency, "As Required");
});

test("its form carries From and To on the paper; From is the day it is started", () => {
  const layout = getLogSheetLayout(HR06_ID)!;
  assert.deepEqual(layout.headerFields.map((f) => f.key), ["fromDate", "toDate"]);
  assert.ok(paperTableFits(paperTableFor(HR06_ID)!, layout));
  const r = createRecordForDocument(documentRepository.getById(HR06_ID)!, { isDemo: false }).record as RecordInstance<LogSheetData>;
  assert.equal(r.data.header.fromDate, r.dueDate);
  assert.ok(!String(r.data.header.toDate ?? "").trim());
});

test("the old schedule's blank sheets go; a written, signed or hand-started one stays", () => {
  const at = "2026-12-01T05:00:00.000Z";
  const sheet = (id: string, status: RecordInstance["status"], name = "", extra: Partial<RecordInstance> = {}): RecordInstance => ({
    id, documentId: HR06_ID, periodKey: `${HR06_ID}:${id}`, dueDate: "2026-12-10", status, isDemo: false,
    data: { header: {}, rows: [{ id: `${id}-1`, name }] }, createdAt: at, updatedAt: at, ...extra,
  });
  recordRepository.upsertMany([
    sheet("hr06-blank-due", "Due"),
    sheet("hr06-written", "Due", "Ramesh"),
    sheet("hr06-signed", "Submitted", "", { submittedAt: at }),
    sheet("hr06-by-hand", "In Progress", "", { createdAt: "2026-12-18T11:00:00.000Z" }),
  ]);
  hr06SheetsCleaned();
  const left = new Set(recordRepository.queryUnscoped({ documentId: HR06_ID, isDemo: false }).map((r) => r.id));
  assert.ok(!left.has("hr06-blank-due"));
  for (const id of ["hr06-written", "hr06-signed", "hr06-by-hand"]) assert.ok(left.has(id), id);
});
