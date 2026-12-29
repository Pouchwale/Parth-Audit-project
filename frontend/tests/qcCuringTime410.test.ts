// F-QC-41 SB LAMINATES - CURING TIME DURATION MONITORING RECORD (REQUIREMENTS §410): added from the owner's Drive, drawn as his sheet.
// Run: npm run test:unit -- qcCuringTime410
import test from "node:test";
import assert from "node:assert/strict";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { lineRow, paperTableFits, paperTableFor, paperTablePrint } from "../src/data/seed/qcPaperTables";
import { originalFileOf } from "../src/data/seed/originalFiles";
import { QC_GROUPS } from "../src/data/seed/qcModule";
import { findDocument } from "../src/engine/mitraTools";
import { RETIRED_DOCUMENT_IDS } from "../src/data/seed/documentDefinitions";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { bootstrap } from "../src/data/bootstrap";
import type { RecordInstance } from "../src/types";
import { mayDo, setAccessScope } from "../src/engine/departmentScope";
import { matchDocuments } from "../src/engine/assistantLocal";

ensureDocumentsSeeded();
ensureMasterSeeded();

const ID = "qc-curing-time";

test("F-QC-41 is kept with F-QC-30, 32 and 40.C, with its paper's number and revision, made only when it is needed", () => {
  const d = documentRepository.getById(ID);
  assert.ok(d);
  assert.deepEqual([d!.formatNo, d!.revisionNo, d!.revisionDate], ["F-QC-41", "00", "2025-02-28"]);
  assert.equal(d!.module, "Lamination — Quality Control");
  assert.equal(d!.schedule.type, "as-required");
  assert.ok(QC_GROUPS.some((g) => g.documentIds.includes(ID)), "listed on QC Records");
  for (const q of ["F-QC-41", "F/QC/41", "qc 41"]) assert.equal(findDocument(q)?.id, ID, q);
  assert.deepEqual(matchDocuments("open the curing time record"), [ID]);
});

test("it is drawn as his sheet: his logo, title, recommendation, number, fourteen headings and 35 lines", () => {
  const p = paperTableFor(ID)!;
  const l = getLogSheetLayout(ID)!;
  assert.equal(p.ownWords, true);
  assert.equal(p.frame, "heavy");
  // The logo, the title on the page's middle, and the same room again: one box to the eye, as his.
  assert.deepEqual(p.head[0].cells.map((c) => [c.t, c.edges]), [["", "ltb"], ["SB LAMINATES - CURING TIME DURATION MONITORING RECORD", "tb"], ["", "trb"]]);
  assert.equal(p.head[0].cells[0].w, p.head[0].cells[2].w);
  assert.equal(p.head[0].cells[0].img?.src, "brand/gpp-logo-fqc32.png");
  assert.deepEqual(p.head[1].cells[0].at?.map((a) => a.t), ["RECOMMENDED TEMPERATURE : 60⁰C ± 2⁰C", "CURING TIME DURATION : 20HRS TO 28HRS."]);
  assert.equal(p.head[1].cells[1].t, "F-QC-41 (00/28.02.25)");
  assert.deepEqual(p.head[2].cells.map((c) => c.t), [
    "SR NO", "FG CODE", "PO NO.", "L-1 OR L-2", "IN TIME", "IN - DATE", "NO. OF ROLL -IN", "SIGN",
    "OUT TIME", "OUT -DATE", "NO. OF ROLL-OUT", "SIGN", "REMARK", "VERIFIED BY",
  ]);
  assert.ok(paperTableFits(p, l), "every column has its place on the paper");
  assert.equal(p.lines!.count, 35);
  assert.deepEqual(p.lines!.cells.flatMap((c) => (c.col ? [c.col] : [])), l.columns.map((c) => c.key));
  // The headings over the boxes are the layout's own: the two signatures keep names of their own.
  assert.deepEqual(l.columns.map((c) => c.printedLabel ?? c.label), p.head[2].cells.slice(1).map((c) => c.t));
  assert.equal(new Set(l.columns.map((c) => c.label)).size, l.columns.length);
});

test("it fills one A4 landscape page at its own size, 12 mm clear of the sides, no letter under 8 pt", () => {
  const p = paperTableFor(ID)!;
  for (const r of [...p.head, { h: p.lines!.h, cells: lineRow(p, 0) }]) assert.ok(Math.abs(r.cells.reduce((a, c) => a + c.w, 0) - 272.9) < 0.05);
  const print = paperTablePrint(p, true);
  assert.equal(print.scale, 1);
  const height = p.head.reduce((a, r) => a + r.h, 0) + p.lines!.h * p.lines!.count;
  // (utils/paperPages.ts breaks a page at 210 - 12 - 10.5 mm: 2 mm in hand, or the last line prints alone on a second page)
  assert.ok(height > 185 && height <= 210 - 12 - 10.5 - 2, `${height} mm`);
  assert.ok(Math.min(p.pt, ...p.head.flatMap((r) => r.cells).map((c) => c.pt ?? p.pt)) >= 8);
});

test("the rolls' OUT boxes are not asked for when they go in, nothing fills by itself, and the sample line signs for nobody", () => {
  const l = getLogSheetLayout(ID)!;
  assert.deepEqual(l.columns.filter((c) => c.required).map((c) => c.key), ["fgCode", "inTime", "inDate", "rollsIn"]);
  assert.deepEqual(l.specimenRows!.map((r) => [r.fgCode, r.inSign, r.outSign, r.verifiedBy]), [["SAMPLE", "", "", ""]]);
  assert.ok(l.columns.every((c) => !c.autoFill), "every box is a person's");
  assert.equal(originalFileOf(ID)?.file, "originals/qc-curing-time.xlsx");
});

test("F-QC-41 is obsolete since 24-06-2025: no record is started or falls due, and the ones on file stay (§466)", () => {
  const d = documentRepository.getById(ID)!;
  assert.deepEqual([d.isReferenceOnly, d.obsoleteSince], [true, "2025-06-24"]);
  assert.ok(!documentRepository.getRecordable().some((x) => x.id === ID), "none can be started");
  setAccessScope({ email: "admin@example.com", role: "admin", departments: [] });
  assert.deepEqual([mayDo(ID, "start"), mayDo("qc-viscosity", "start"), mayDo(ID, "view")], [false, true, true], "not by the super admin either");
  setAccessScope(null);
  assert.ok(documentRepository.getAll().some((x) => x.id === ID), "still listed");
  assert.ok(!RETIRED_DOCUMENT_IDS.includes(ID), "a retired document's records are deleted");
  const kept = { id: "curing-kept", documentId: ID, periodKey: "k", dueDate: "2025-05-02", status: "Verified", isDemo: false, data: { header: {}, rows: [] }, createdAt: "2025-05-02", updatedAt: "2025-05-02" } as unknown as RecordInstance;
  recordRepository.upsert(kept);
  bootstrap();
  assert.equal(recordRepository.getById("curing-kept")?.status, "Verified", "a start of the app leaves it");
});
