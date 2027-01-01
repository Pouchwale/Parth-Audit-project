// F/SYS/18 and F/SYS/19 (REQUIREMENTS §490): added from the owner's two workbooks, drawn as his sheets, his filled months on file.
// Run: npm run test:unit -- sysMonthlyRegisters490
import test from "node:test";
import assert from "node:assert/strict";
import { documentRepository, ensureSeeded } from "../src/data/repositories/documentRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { paperTableFor } from "../src/data/seed/qcPaperTables";
import { SYS_PAPERS_ON_FILE } from "../src/data/seed/sysMonthlyRegisters490";
import { qcPaperRecord } from "../src/data/qcSuppliedOnFile";
import { matchDocuments } from "../src/engine/assistantLocal";

ensureSeeded();
const WANT = {
  "sys-legal-requirements": { no: "F/SYS/18", printed: "F-SYS-18\n(00/01.04.2025)", cols: 12 },
  "sys-brcgs-participate": { no: "F/SYS/19", printed: "F/SYS/19\n(00/01.04.2025)", cols: 8 },
};

for (const [id, want] of Object.entries(WANT)) {
  test(`${want.no} is in the SYS module, drawn as his sheet`, () => {
    const doc = documentRepository.getById(id)!;
    assert.deepEqual([doc.formatNo, doc.revisionNo, doc.revisionDate, doc.module], [want.no, "00", "2025-04-01", "System / Management"]);
    const paper = paperTableFor(id)!;
    assert.equal(paper.page, "landscape");
    assert.equal(paper.head[0].cells[1].t, want.printed);
    for (const row of [...paper.head.map((r) => r.cells), paper.lines!.cells]) assert.ok(Math.abs(row.reduce((n, c) => n + c.w, 0) - 272.9) < 0.05);
    const layout = getLogSheetLayout(id)!;
    assert.equal(layout.columns.length, want.cols);
    assert.deepEqual(paper.lines!.cells.map((c) => c.col), layout.columns.map((c) => c.key));
    assert.deepEqual(paper.head[2].cells.map((c) => c.t), layout.columns.map((c) => c.label));
  });
}

test("his eleven months are on file, open to go on with, nobody's sign-off written and never late", () => {
  for (const p of SYS_PAPERS_ON_FILE) {
    const r = qcPaperRecord(p);
    const rows = (r.data as { rows: Record<string, string>[] }).rows;
    assert.equal(rows.length, 11);
    assert.deepEqual([Object.values(rows[0])[1], Object.values(rows[10])[1]], ["2025-04-01", "2026-02-01"]);
    assert.deepEqual([r.status, r.filedFromPaper, r.isDemo, r.submittedBy], ["In Progress", true, false, undefined]);
    assert.match(r.history![0].note!, /for the PSTL to check and sign.*§490/);
  }
});

test("Mitra finds them by number and name", () => {
  for (const [id, words] of [["sys-legal-requirements", ["open f/sys/18", "legal requirements"]], ["sys-brcgs-participate", ["open f/sys/19", "brcgs participate"]]] as const)
    for (const w of words) assert.deepEqual(matchDocuments(w), [id], w);
});
