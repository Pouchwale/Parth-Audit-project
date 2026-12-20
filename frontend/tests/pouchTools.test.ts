// F/PRD/10A and 10B filled from F/STR/02's Pouch lines (REQUIREMENTS §454).
// Run: npm run test:unit -- pouchTools
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData, LogSheetRow, RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { paperTableFor, paperTableFits } from "../src/data/seed/qcPaperTables";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { POUCH_CUTTER_ID, POUCH_SCISSOR_ID } from "../src/data/seed/prdPouch10ab";
import { pouchStoreDays, syncPouchToolSheets } from "../src/engine/pouchTools";
import { STORE_REGISTER_ID, bladeLineFromIssue, prd10Cutters, storeDay } from "../src/engine/sharpTools";

const line = (date: string, tool: string, department: string, qtyIssued: number | string, returnQty: number | string) =>
  ({ id: `r${Math.random()}`, date, sharpToolDescription: tool, department, qtyIssued, returnQty, issuedTo: "Tushar Raval" }) as unknown as LogSheetRow;
const sheet = (id: string, status: RecordInstance["status"], rows: LogSheetRow[]): RecordInstance =>
  ({ id, documentId: STORE_REGISTER_ID, periodKey: `${STORE_REGISTER_ID}:${id}`, dueDate: "2026-11-01", status, isDemo: false, data: { header: {}, rows }, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" }) as RecordInstance;

test("only Pouch lines of the sheet's own tool count, added up by date; a rejected sheet does not", () => {
  const store = [
    sheet("a", "In Progress", [
      line("2026-11-03", "Scissor", "Pouch", 5, 5),
      line("2026-11-03", "Scissor", "Pouch", 2, 1),
      line("2026-11-03", "Scissor", "Label/Sleeves", 9, 9),
      line("2026-11-04", "Cutter blade", "Pouch", 9, 8),
      line("2026-11-04", "Razor Blade", "Pouch", 4, 4),
    ]),
    sheet("b", "Rejected", [line("2026-11-05", "Scissor", "Pouch", 3, 3)]),
  ];
  assert.deepEqual([...pouchStoreDays(store, POUCH_SCISSOR_ID)], [["2026-11-03", { issued: 7, returned: 6 }]]);
  assert.deepEqual([...pouchStoreDays(store, POUCH_CUTTER_ID)], [["2026-11-04", { issued: 9, returned: 8 }]]);
});

test("a sheet a month is made from F/STR/02, a person's line stays, a store change follows, a submitted sheet is left", () => {
  ensureDocumentsSeeded();
  ensureMasterSeeded();
  recordRepository.upsertMany([
    sheet("store-1", "Submitted", [line("2026-11-03", "Scissor", "Pouch", 5, 5), line("2026-11-10", "Scissor", "Pouch", 4, 4), line("2026-12-02", "Cutter blade", "Pouch", 9, 9), line("2026-12-30", "Scissor", "Pouch", 1, 1)]),
  ]);
  syncPouchToolSheets("2026-12-19");
  const of = (id: string) => recordRepository.queryUnscoped({ documentId: id, isDemo: false });
  const nov = of(POUCH_SCISSOR_ID).find((r) => r.dueDate === "2026-11-01")!;
  assert.ok(nov, "November's scissor sheet made");
  const rows = (nov.data as LogSheetData).rows;
  assert.deepEqual(rows.map((r) => [r.date, r.shift, r.qtyIssued, r.qtyReturned, r.brokenQty, r.newQtyIssued]), [
    ["2026-11-03", "A", 5, 5, "-", "-"],
    ["2026-11-10", "A", 4, 4, "-", "-"],
  ]);
  assert.equal(of(POUCH_SCISSOR_ID).some((r) => r.dueDate.startsWith("2026-12")), false, "a later date waits for its day");
  assert.equal(of(POUCH_CUTTER_ID).length, 1, "December's cutter sheet");
  // Run again: nothing changes.
  assert.equal(syncPouchToolSheets("2026-12-19").length, 0);

  // The supervisor signs the 3rd; the store then corrects both lines.
  recordRepository.upsertMany([{ ...nov, data: { header: {}, rows: rows.map((r, i) => (i === 0 ? { ...r, supervisorSign: "AM" } : r)) } }]);
  recordRepository.upsertMany([sheet("store-1", "Submitted", [line("2026-11-03", "Scissor", "Pouch", 6, 6), line("2026-11-10", "Scissor", "Pouch", 4, 3), line("2026-12-02", "Cutter blade", "Pouch", 9, 9)])]);
  syncPouchToolSheets("2026-12-19");
  const after = (recordRepository.getById(nov.id)!.data as LogSheetData).rows;
  assert.deepEqual(after.map((r) => [r.date, r.qtyIssued, r.qtyReturned, r.supervisorSign]), [
    ["2026-11-03", 5, 5, "AM"],
    ["2026-11-10", 4, 3, ""],
  ]);

  // Submitted: left as it is.
  recordRepository.upsertMany([{ ...recordRepository.getById(nov.id)!, status: "Submitted" }]);
  recordRepository.upsertMany([sheet("store-1", "Submitted", [line("2026-11-10", "Scissor", "Pouch", 2, 2)])]);
  assert.equal(syncPouchToolSheets("2026-12-19").filter((r) => r.id === nov.id).length, 0);
});

test("both papers fit A4 portrait and print his format numbers", () => {
  for (const [id, no, stock] of [[POUCH_SCISSOR_ID, "F/PRD/10A", "10 Nos."], [POUCH_CUTTER_ID, "F/PRD/10B", "20 Nos."]]) {
    const paper = paperTableFor(id)!;
    assert.ok(paper, id);
    assert.ok(paperTableFits(paper, getLogSheetLayout(id)!), `${id} fits`);
    const words = JSON.stringify(paper.head);
    assert.ok(words.includes(no) && words.includes(stock) && words.includes("(00/01.01.2026)"), id);
  }
});

test("F/PRD/10 no longer counts a Pouch scissor or cutter (§455); Label/Sleeves and no department still count", () => {
  const store = [sheet("c", "In Progress", [
    line("2026-12-02", "Scissor", "Pouch", 5, 5),
    line("2026-12-02", "Cutter blade", "Pouch", 9, 9),
    line("2026-12-02", "Scissor", "Label/Sleeves", 3, 2),
    line("2026-12-02", "Cutter blade", "", 4, 4),
  ])];
  const day = storeDay(store, "2026-12-02");
  assert.deepEqual(day.scissor, { issued: 3, returned: 2 });
  assert.deepEqual(day.cutter, { issued: 4, returned: 4 });
});

test("F/STR/02 by department: Pouch -> 10A/10B, Label/Sleeves -> F/PRD/10 -> F/PRD/12 (§455)", () => {
  const store = [sheet("d", "In Progress", [
    line("2026-12-19", "Scissor", "Pouch", 6, 6),
    line("2026-12-19", "Cutter blade", "Pouch", 7, 7),
    line("2026-12-19", "Scissor", "Label/Sleeves", 3, 2),
    line("2026-12-19", "Cutter blade", "Label/Sleeves", 2, 1),
  ])];
  assert.deepEqual(pouchStoreDays(store, POUCH_SCISSOR_ID).get("2026-12-19"), { issued: 6, returned: 6 });
  assert.deepEqual(pouchStoreDays(store, POUCH_CUTTER_ID).get("2026-12-19"), { issued: 7, returned: 7 });
  const day = storeDay(store, "2026-12-19");
  assert.deepEqual(day.scissor, { issued: 3, returned: 2 });
  assert.deepEqual(day.cutter, { issued: 2, returned: 1 });
  const cutters = prd10Cutters([], store, "2026-12-19");
  assert.deepEqual(cutters, { issued: 2, returned: 1 });
  const blade = bladeLineFromIssue("2026-12-19", cutters, { ok: 30, discarded: 0 })!;
  assert.equal(blade.newIssuedFromStore, 2);
  assert.equal(blade.discardedReturned, 1);
});
