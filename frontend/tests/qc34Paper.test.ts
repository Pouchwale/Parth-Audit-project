// F/QC/34 as the owner's Word file on his Drive (REQUIREMENTS §411).
import test from "node:test";
import assert from "node:assert/strict";
import type { DocumentDefinition, LogSheetData, RecordInstance } from "../src/types";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { SEED_DOCUMENTS } from "../src/data/seed/documentDefinitions";
import { SEED_MASTER_DATA } from "../src/data/seed/masterData";
import { incomingGeometryFor } from "../src/data/seed/qcIncomingGeometry";
import { pageFrameFor } from "../src/data/seed/qcPageFrames";
import { ORIGINAL_FILES } from "../src/data/seed/originalFiles";
import { autoFillRecord } from "../src/engine/autoFill";
import { createDefaultData } from "../src/engine/recordDefaults";
import { inPaperWords } from "../src/data/qc35WordsMigration";

const ID = "qc-inspection-printed-film";
const layout = getLogSheetLayout(ID)!;
const doc = (SEED_DOCUMENTS as DocumentDefinition[]).find((d) => d.id === ID)!;

test("the paper's boxes, lines, statuses and signatures, in its words", () => {
  assert.equal(doc.name, "Inspection Record – Lamination Grade Printed Film");
  assert.deepEqual([doc.formatNo, doc.revisionNo, doc.revisionDate], ["F/QC/34", "00", "2024-12-15"]);
  assert.equal(layout.headerColumns, 2);
  assert.ok(layout.srNoFullStop);
  assert.deepEqual(layout.headerFields.map((f) => f.label), ["JOB CODE (FG CODE)", "PO NUMBER", "Date / SHIFT", "Printed Roll number", "SUBSTRATE DETAILS", "MACHINE NAME"]);
  assert.deepEqual(layout.headerFields.map((f) => f.key), ["fgCode", "poNumber", "shift", "printedRoll", "substrate", "machineName"], "the keys the sheets on file hold");
  assert.ok(layout.rowMode.kind === "fixedRows");
  assert.deepEqual(layout.rowMode.rows.map((r) => [r.parameter, r.specification]), [
    ["SIZE (mm)", "As per Job card"],
    ["THICKNESS OF FILM (µm)", "As per Job card"],
    ["REPEAT LENGTH (mm)", "As per Job card"],
    ["SHADE / COLOUR", "As per Shade card / As per given Reference"],
    ["TEXT MATTER", "As per Shade card / As per Artwork"],
    ["UNWINDING DIRECTION (Only for Roll form job)", "As per Job card"],
    ["TAPE TEST", "PASS / FAIL"],
    ["ODOUR TEST", "No abnormal odour"],
  ]);
  const foot = layout.footerFields!;
  assert.deepEqual(foot.find((f) => f.key === "lotStatus")!.choicesAcross, ["ACCEPTED", "REJECT / SCRAP", "SEGREGATION", "ACCEPTED ON DEVIATION"]);
  assert.deepEqual(foot.filter((f) => f.printedBelow).map((f) => [f.printedLabel, f.printedBelow]), [["INSPECTED BY", "QA INSPECTOR"], ["APPROVED BY", "QA MANAGER"]]);
  assert.deepEqual(layout.notesAtFoot, ["308/9, GIDC, DEDIYASAN, MEHSANA, GUAJRAT, INDIA - 384002"]);
});

test("its framed page, its tables ending on one right rule, and his own Word file as its download", () => {
  assert.ok(pageFrameFor(ID));
  const g = incomingGeometryFor(ID)!;
  const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10;
  assert.equal(sum(g.head.cols), 186.5);
  assert.equal(sum(g.grid.cols), 186.5);
  assert.equal(g.grid.rows.length, 9);
  assert.equal(ORIGINAL_FILES[ID].kind, "docx");
});

test("a new sheet's machine name is blank, as printed; filled, the date and the shift stand in one box", () => {
  const blank = createDefaultData(doc, "2026-11-30", SEED_MASTER_DATA) as LogSheetData;
  assert.ok(!blank.header.machineName, String(blank.header.machineName));
  const filled = autoFillRecord(doc, "2026-11-30", SEED_MASTER_DATA, undefined)!.data as LogSheetData;
  assert.equal(filled.header.shift, "30-11-2026 / I");
});

test("an open sheet made before takes the paper's words and keeps what was written", () => {
  const old = {
    id: "r", documentId: ID, dueDate: "2026-11-30", status: "Due", isDemo: false,
    data: { header: { lotStatus: "Accepted", shift: "I", machineName: "Lombardi" }, rows: [{ id: "a", parameter: "Size (mm)", observation: "H-304 W-203.2" }, { id: "b", parameter: "Shade / Colour" }, { id: "c", parameter: "Our own line" }] },
  } as unknown as RecordInstance;
  const next = inPaperWords(old)!;
  assert.deepEqual(next.rows.map((r) => r.parameter), ["SIZE (mm)", "SHADE / COLOUR", "Our own line"]);
  assert.equal(next.rows[0].observation, "H-304 W-203.2");
  assert.deepEqual([next.header.lotStatus, next.header.shift, next.header.machineName], ["ACCEPTED", "I", "Lombardi"]);
  assert.equal(inPaperWords({ ...old, data: next } as RecordInstance), null, "run again: nothing");
});
