// F/STR/02 STARTED BY HAND ONLY (the owner, 16-Dec-2026, REQUIREMENTS §446): "remove dates from this ... there is data which
// has to come in february month so by mistake my user has filled it on 15-12-2026 so move that data to february month".
// Held to it: the old daily schedule's blank sheets go (into the deleted records); a sheet with anything written on it, and a
// sheet handed in, stay; the 15-12-2026 sheet of February's lines is dated 18-02-2026, its lines and sign-off unchanged.
// Run: npm run test:unit -- str02Cleanup446
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData, RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { str02SheetsCleaned } from "../src/data/str02Cleanup";

ensureDocumentsSeeded();
ensureMasterSeeded();

const ID = "str-sharp-metal-objects";
const OLD = "2026-12-10T05:00:00.000Z";
const blankRow = (date = "") => ({ id: `row-${Math.random()}`, date, sharpToolDescription: "", qtyIssued: null, issuedTo: "", department: "", receiversSignature: "", returnQty: null, storeKeeperSign: "", remarks: "" });
const sheet = (id: string, due: string, rows: Record<string, unknown>[], over: Partial<RecordInstance> = {}): RecordInstance => {
  const r: RecordInstance = { id, documentId: ID, periodKey: `${ID}:${due}`, dueDate: due, status: "Due", isDemo: false, data: { header: {}, rows } as unknown as LogSheetData, createdAt: OLD, updatedAt: OLD, ...over };
  recordRepository.upsert(r);
  return r;
};
const febLine = (date: string) => ({ ...blankRow(date), sharpToolDescription: "Cutter blade", qtyIssued: 10, issuedTo: "JASVANTBHAI", department: "Pouch", returnQty: 10 });

test("the daily blank sheets go; written, handed-in and new sheets stay; February's sheet is dated in February", () => {
  sheet("s-blank-due", "2026-12-20", [blankRow("2026-12-20")]);
  sheet("s-blank-open", "2026-11-22", [blankRow(), blankRow()], { status: "In Progress" });
  sheet("s-written", "2026-12-01", [{ ...blankRow("2026-12-10"), sharpToolDescription: "cutter", qtyIssued: 4 }], { status: "In Progress" });
  sheet("s-handed-in", "2026-12-03", [blankRow()], { status: "Pending Verification", submittedAt: OLD });
  sheet("s-new-today", "2026-12-16", [blankRow()], { status: "In Progress", createdAt: "2026-12-16T06:00:00.000Z" });
  sheet("s-demo", "2026-12-21", [blankRow()], { isDemo: true });
  sheet("rec-mwztpdty-242-d2as2x", "2026-12-15", [febLine("2026-02-18"), febLine("2026-02-28")], { status: "Verified", submittedAt: OLD, verifiedAt: OLD });

  assert.equal(str02SheetsCleaned(), 3, "two blank sheets removed, one sheet re-dated");
  const left = new Set(recordRepository.getAll().filter((r) => r.documentId === ID).map((r) => r.id));
  assert.ok(!left.has("s-blank-due") && !left.has("s-blank-open"), "the blank sheets are gone");
  for (const id of ["s-written", "s-handed-in", "s-new-today", "s-demo", "rec-mwztpdty-242-d2as2x"]) assert.ok(left.has(id), `${id} stays`);
  const feb = recordRepository.getById("rec-mwztpdty-242-d2as2x")!;
  assert.equal(feb.dueDate, "2026-02-18");
  assert.equal(feb.status, "Verified");
  assert.equal((feb.data as LogSheetData).rows.length, 2, "its lines are kept");
  assert.match(feb.history?.at(-1)?.note ?? "", /February 2026/);
  assert.equal(str02SheetsCleaned(), 0, "a second start does nothing");
});
