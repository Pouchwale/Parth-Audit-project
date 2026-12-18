// F/HR/05: no blank lines by default; + still adds a topic, drawn with its boxes (REQUIREMENTS §449).
// Run: npm run test:unit -- hr05BlankLines
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { createRecordForDocument } from "../src/engine/recordCrud";
import { paperTableFor } from "../src/data/seed/qcPaperTables";
import { paperRowAdded, paperWithRows, paperRowKeyOfLine } from "../src/engine/paperRows";
import { hr05SpareLinesOff, HR05_DOC } from "../src/engine/hr05SpareLines";
import { emptyLogRows } from "../src/engine/recordDefaults";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { newRow } from "../src/engine/recordLines";

const form = () => paperTableFor(HR05_DOC)!;
/** The record lines the drawn paper writes the Training Topics on, top to bottom. */
const topicLines = (data: LogSheetData): number[] =>
  paperWithRows(form(), data.words?.paperRows).body.flatMap((r) => r.cells.filter((c) => c.col === "parameter" && !c.skip).map((c) => c.ln as number));

test("a new F/HR/05 shows its five topics and no blank line under them", () => {
  ensureDocumentsSeeded();
  ensureMasterSeeded();
  const r = createRecordForDocument(documentRepository.getById(HR05_DOC)!, { isDemo: false, ownRecord: true }).record;
  const data = r.data as LogSheetData;
  assert.deepEqual(topicLines(data), [0, 1, 2, 3, 4]);
  assert.equal(data.words?.paperRows?.removed?.length, 2);
});

test("+ under topic 5 adds a line with its own boxes; run again, nothing more is taken off", () => {
  const layout = getLogSheetLayout(HR05_DOC)!;
  const start: LogSheetData = { header: {}, rows: emptyLogRows(HR05_DOC).map((r, i) => ({ ...r, id: `t${i}` })) };
  const off = hr05SpareLinesOff(start);
  assert.equal(hr05SpareLinesOff(off), off, "run again: nothing changes");
  const topic5 = paperRowKeyOfLine(form(), 4)!;
  const added = paperRowAdded(form(), off, topic5, "a1", () => newRow(layout, off.rows, "row-a1"));
  assert.deepEqual(topicLines(added), [0, 1, 2, 3, 4, 7], "the added line is drawn, written on its own record line");
});

test("a spare line with something written in it stays", () => {
  const start: LogSheetData = { header: {}, rows: emptyLogRows(HR05_DOC).map((r, i) => (i === 5 ? { ...r, id: "s", parameter: "Machine safety" } : { ...r, id: `t${i}` })) };
  assert.deepEqual(topicLines(hr05SpareLinesOff(start)), [0, 1, 2, 3, 4, 5]);
});
