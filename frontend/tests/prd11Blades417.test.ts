// F/PRD/11 filled like the other razor blade sheets: one sheet a month, a line for each shift of every date (REQUIREMENTS §417).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { LogSheetData, RecordInstance } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { masterRepository, ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { ensureSeeded as ensureHr } from "../src/data/repositories/hrMasterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { settingsRepository } from "../src/data/repositories/settingsRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { paperTableFor } from "../src/data/seed/qcPaperTables";
import { prepareRecordOnOpen } from "../src/engine/assistantPrepare";
import { ensureRecordsGeneratedForMonth } from "../src/engine/recordGenerator";
import { bladeOwnKeys, RAZOR_BLADE_DOCS, SHARP_TOOL_DOCS } from "../src/engine/sharpTools";
import { sharpDailyFrequencyLifted, sharpDaySheetsFolded } from "../src/data/sharpMonthMigration";

ensureDocumentsSeeded();
ensureMasterSeeded();
ensureHr();
const ID = "prd-surgical-blade";
const filled = (r: Record<string, unknown>) => String(r.openingOkStock ?? "").trim() !== "";

test("F/PRD/11 is a razor blade sheet, monthly, printed on two pages, its own columns kept", () => {
  assert.ok((RAZOR_BLADE_DOCS as readonly string[]).includes(ID) && SHARP_TOOL_DOCS.includes(ID));
  const doc = documentRepository.getByIdUnscoped(ID)!;
  assert.equal(doc.frequency, "Monthly");
  assert.deepEqual(doc.schedule, { type: "monthly", dayOfMonth: 31 });
  assert.equal(getLogSheetLayout(ID)!.printPages, 2);
  assert.deepEqual(bladeOwnKeys(ID, { openingStock: 3, replacedNos: 1, closingOkStock: 2 }), { openingOkStock: 3, replacedNewBladeNos: 1, closingOkStock: 2 });
  assert.deepEqual(bladeOwnKeys("prd-slitting-blade", { openingStock: 3 }), { openingStock: 3 });
  const lines = paperTableFor(ID)!.lines!;
  assert.equal(lines.h, 4.6);
  assert.ok(lines.cells.every((c) => c.pt === 10));
});

test("the plant's Daily (set when it was made Automatic) is lifted, its blank day sheets folded, a typed one kept and laid on its date", () => {
  settingsRepository.update({ liveStartDate: "2026-09-01" } as never);
  const m = masterRepository.get();
  masterRepository.update({ scheduleOverrides: { ...(m.scheduleOverrides ?? {}), [ID]: { schedule: { type: "daily" }, frequency: "Daily", since: "2026-11-24", by: "owner" } } });
  assert.equal(documentRepository.getByIdUnscoped(ID)!.frequency, "Daily");
  ensureRecordsGeneratedForMonth(2026, 10);
  ensureRecordsGeneratedForMonth(2026, 11);
  const days = recordRepository.queryUnscoped({ documentId: ID, isDemo: false });
  assert.ok(days.length > 20, "a sheet each working day");
  const typed = days.find((r) => r.dueDate === "2026-11-25")!;
  const d = typed.data as LogSheetData;
  const line = { ...d.rows[0], date: "2026-11-25", openingOkStock: 13, newIssuedFromStore: 0, totalStock: 13, replacedShift: "I", replacedNewBladeNos: 1, replacedOperator: "Ramesh", closingOkStock: 12, closingDiscarded: 3, discardedReturned: 0 };
  recordRepository.upsertMany([{ ...typed, status: "In Progress", updatedAt: "2026-11-25T10:00:00.000Z", data: { ...d, rows: [line] } } as RecordInstance]);

  assert.equal(sharpDailyFrequencyLifted(), 1);
  assert.equal(documentRepository.getByIdUnscoped(ID)!.frequency, "Monthly");
  sharpDaySheetsFolded();
  ensureRecordsGeneratedForMonth(2026, 10);
  ensureRecordsGeneratedForMonth(2026, 11);
  const left = recordRepository.queryUnscoped({ documentId: ID, isDemo: false });
  assert.deepEqual(left.map((r) => r.dueDate).sort(), ["2026-11-25", "2026-11-30", "2026-12-30"]);

  const sheetOf = (month: string) => left.find((r) => r.dueDate.startsWith(month) && r.id !== typed.id)!;
  const nov = (prepareRecordOnOpen(sheetOf("2026-11").id, "2026-12-02")!.data as LogSheetData).rows;
  assert.equal(nov.length, 60, "a line for each shift of every date");
  const laid = nov.find((r) => r.date === "2026-11-25" && r.replacedShift === "I")!;
  assert.equal(laid.replacedOperator, "Ramesh");
  assert.equal(Number(laid.openingOkStock), 13, "the line before it led into the stock the person wrote");
  for (const r of nov.filter(filled)) {
    assert.equal(Number(r.closingOkStock) + Number(r.closingDiscarded) + 5, 20, `${r.date}: the note's 20, five on the machine`);
    assert.equal(Number(r.totalStock), Number(r.openingOkStock) + Number(r.newIssuedFromStore));
    if (r !== laid) assert.equal(String(r.replacedOperator ?? ""), "", "the operator's name is the person's");
    assert.equal(String(r.verifiedBy ?? ""), "", "the Production Manager signs");
    if (r.replacedShift === "II") assert.equal(Number(r.replacedNewBladeNos), 0, "nothing in shift II");
  }
  const dec = (prepareRecordOnOpen(sheetOf("2026-12").id, "2026-12-02")!.data as LogSheetData).rows;
  assert.equal(dec.length, 62);
  const last = nov[nov.length - 1];
  assert.equal(Number(dec[0].openingOkStock), Number(last.closingOkStock), "December opens with November's close");
  assert.deepEqual(dec.filter(filled).map((r) => r.date), ["2026-12-01", "2026-12-01", "2026-12-02", "2026-12-02"], "nothing before its day");
});
