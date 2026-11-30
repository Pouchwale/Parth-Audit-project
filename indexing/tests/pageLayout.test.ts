// THE PAGE DESIGNER (indexing/pageLayout.ts, REQUIREMENTS §412): every format drawn as its paper can be changed from the
// index, is saved as a version, and a signed record keeps the page it was signed on.
import test from "node:test";
import assert from "node:assert/strict";
import { documentRepository, ensureSeeded } from "../../frontend/src/data/repositories/documentRepository";
import { SEED_DOCUMENTS } from "../../frontend/src/data/seed/documentDefinitions";
import { getLogSheetLayout, getLogSheetLayoutForRecord } from "../../frontend/src/data/seed/logSheetLayouts";
import { issuedPaperFor, paperTableFits, paperTableFor, paperTablePrint, type PaperTable } from "../../frontend/src/data/seed/qcPaperTables";
import { addBox, addColumn } from "../../frontend/src/engine/formatOps";
import { readablePaper } from "../../frontend/src/engine/paperReadable";
import { paperRowAdded, paperRowRemoved, paperWithRows } from "../../frontend/src/engine/paperRows";
import { dropFormatEdit, formatEditFor, saveFormatEdit } from "../../frontend/src/data/formatEdits";
import type { LogSheetData } from "../../frontend/src/types";
import { compareSnapshots, emptyDraft, restoreVersion, saveIndexDraft } from "../indexActions";
import { emptySnapshot, readIndexState, writeIndexState } from "../indexState";
import {
  deleteRow,
  describePage,
  hasPageDesign,
  insertColumn,
  insertRow,
  locate,
  mergeDown,
  mergeRight,
  moveRow,
  onPage,
  pageDesignFor,
  pageProblem,
  patchPage,
  patchRow,
  placeOf,
  putBox,
  putWords,
  setCellWidth,
  setLine,
  setLineCount,
  setTableWidth,
  settled,
  splitCell,
  tableWidth,
  unmerge,
  withDesignFields,
  withPlaces,
  type Loc,
  type PageDesign,
} from "../pageLayout";
import { baseLayoutOf, canDesignPage, currentDesign, issuedDesign, pagesOf } from "../pageVariants";

ensureSeeded();
const reset = () => writeIndexState({ schema: 1, current: emptySnapshot(), versions: [], formulas: {}, ranges: {}, texts: {}, pages: {} });
const sum = (r: { cells: { w: number }[] }) => r.cells.reduce((a, c) => a + c.w, 0);
const find = (form: PaperTable, words: string): Loc => {
  for (const part of ["head", "body", "foot"] as const)
    for (let r = 0; r < form[part].length; r++) {
      const c = form[part][r].cells.findIndex((x) => (x.t ?? "").includes(words));
      if (c >= 0) return { part, r, c };
    }
  throw new Error(`no ${words}`);
};
const save = (key: string, design: PageDesign | null) => saveIndexDraft({ ...emptyDraft(), pages: { [key]: design } }, "As the owner asked", "Super Admin", "page design");
const shape = (f: PaperTable) => f.body.map((x) => [x.rk, x.h, !!x.pb, x.cells.map((c) => [Math.round(c.w * 100) / 100, !!c.skip, (c.rs ?? 1) > 1 ? c.rs : 1])]);

test("every format drawn as its paper opens in the designer exactly as it is, and can be saved", () => {
  reset();
  let pages = 0;
  for (const doc of SEED_DOCUMENTS) {
    if (doc.kind === "log-sheet" && issuedPaperFor(doc.id)) assert.ok(canDesignPage(doc.id), `${doc.formatNo} can be designed`);
    for (const { key } of pagesOf(doc.id)) {
      pages++;
      const issued = issuedDesign(key)!;
      const layout = baseLayoutOf(doc.id)!;
      assert.equal(pageProblem(issued, layout, issued.paper), null, `${key} can be saved`);
      assert.deepEqual(describePage(issued, issued), [], `${key}: nothing changed`);
      const ready = settled(issued, layout);
      assert.ok(paperTableFits(ready.paper, layout), `${key}: the page fits its format`);
      // Drawn as before: the same rows and columns, at the same size on the page.
      const before = issued.paper.readFit ? issued.paper : readablePaper(issued.paper, undefined, `t1:${key}`);
      const after = readablePaper({ ...ready.paper, designed: "x" }, undefined, `t2:${key}`);
      assert.deepEqual(shape(after), shape(before), `${key}: the same rows`);
      assert.equal(paperTablePrint(after, true).scale, paperTablePrint(before, true).scale, `${key}: the same size`);
      // Every drawn place is found again.
      for (const part of ["head", "body", "foot"] as const)
        issued.paper[part].forEach((row, r) => row.cells.forEach((_, c) => assert.deepEqual(locate(issued.paper, placeOf(issued.paper, { part, r, c })), { part, r, c })));
    }
  }
  assert.ok(pages >= 93, `${pages} pages`);
});

test("rows and boxes put in, taken off, moved, split and joined on every format: each row as wide as it was, and back as it was", () => {
  for (const doc of SEED_DOCUMENTS) {
    for (const { key } of pagesOf(doc.id)) {
      const form = issuedDesign(key)!.paper;
      for (let r = 0; r < form.body.length; r++) {
        const loc: Loc = { part: "body", r, c: 0 };
        for (const where of ["above", "below"] as const) {
          for (const kind of ["gap", "same"] as const) {
            const more = insertRow(form, loc, where, kind);
            const at = where === "above" ? r : r + 1;
            assert.equal(more.body.length, form.body.length + 1);
            const widths = form.body.map(sum);
            assert.ok(widths.some((w) => Math.abs(w - sum(more.body[at])) < 0.1), `${key}: ${kind} ${where} row ${r} is as wide as its neighbour`);
            assert.deepEqual(shape(deleteRow(more, { part: "body", r: at, c: 0 })), shape(form), `${key}: ${kind} ${where} row ${r}, and back`);
          }
        }
        const moved = moveRow(form, loc, 1);
        if (moved) assert.deepEqual(moved.body.map((x) => !!x.pb), form.body.map((x) => !!x.pb), `${key}: the pages start at the same places`);
        form.body[r].cells.forEach((cell, c) => {
          if (cell.skip || cell.w < 8) return;
          const cut = splitCell(form, { part: "body", r, c });
          assert.ok(Math.abs(sum(cut.body[r]) - sum(form.body[r])) < 0.02, `${key}: split`);
          const joined = mergeRight(cut, { part: "body", r, c });
          assert.ok(joined, `${key}: row ${r} box ${c} split and joined again`);
          assert.deepEqual(shape(joined!), shape(form), `${key}: row ${r} box ${c} joined as it was`);
        });
      }
    }
  }
});

test("F/SYS/13: the line under the company's name taken off and put back, with no change to the code", () => {
  const form = issuedDesign("sys-mock-recall")!.paper;
  const title = find(form, "GUJARAT PRINT PACK");
  const off = setLine(form, title, "b", false);
  assert.ok(!off.head[title.r].cells[title.c].edges!.includes("b"));
  assert.ok(
    off.head[title.r + 1].cells.every((c) => !(c.edges ?? "ltrb").includes("t")),
    "the boxes under it do not rule it either"
  );
  assert.ok(setLine(off, title, "b", true).head[title.r].cells[title.c].edges!.includes("b"));
});

test("F/SYS/14: a row with a new box: on the format and the page; a record signed before keeps its page; compared, reset, restored", () => {
  reset();
  const id = "sys-backward-trace";
  const layout = getLogSheetLayout(id)!;
  const issued = issuedDesign(id)!;
  const at = find(issued.paper, "Balance returned");
  const made = addBox(layout, "footer", "Lamination date", { type: "date" });
  const field = made.layout.footerFields!.find((f) => f.key === made.key)!;
  let paper = insertRow(issued.paper, at, "below", "same");
  paper = putWords(paper, { ...at, r: at.r + 1, c: 0 }, "Lamination date");
  paper = putBox(paper, { ...at, r: at.r + 1, c: 1 }, made.key);
  const before = new Date(Date.now() - 60_000).toISOString();
  const saved = save(id, { paper, fields: [field] });
  assert.ok(saved.ok, saved.ok ? "" : saved.error);
  if (!saved.ok) return;
  assert.ok(saved.changes.some((c) => c.area === "page" && c.after.startsWith("added")));
  assert.ok(saved.changes.some((c) => /Lamination date/.test(c.field)));
  const now = getLogSheetLayout(id)!;
  assert.ok(
    now.footerFields!.some((f) => f.key === made.key),
    "the box is the format's"
  );
  assert.equal(getLogSheetLayout(id), now, "the same layout each time it is asked for (§56)");
  assert.ok(paperTableFits(paperTableFor(id)!, now), "the page is drawn, not the plain grid");
  assert.ok(hasPageDesign(id), "Word and Excel are drawn from the page");
  // Signed before: its own page, and no such box.
  assert.equal(paperTableFor(id, before), issuedPaperFor(id));
  const signed = getLogSheetLayoutForRecord(id, { status: "Verified", submittedAt: before })!;
  assert.ok(!signed.footerFields!.some((f) => f.key === made.key));
  assert.ok(paperTableFits(paperTableFor(id, before)!, signed));
  assert.equal(save(id, currentDesign(id)).ok, false, "nothing changed is not a version");

  // Reset: the box a record may hold is kept on the format, off the page; restored, it is on the page again.
  const v1 = readIndexState().versions[0];
  assert.ok(compareSnapshots(emptySnapshot(), v1.snapshot).some((d) => /Lamination date/.test(d.field)));
  const back = restoreVersion(0, "As issued", "Super Admin");
  assert.ok(back.ok, back.ok ? "" : back.error);
  assert.ok(!onPage(paperTableFor(id)!).boxes.has(made.key));
  assert.ok(
    getLogSheetLayout(id)!.footerFields!.some((f) => f.key === made.key),
    "what records hold in it is not lost"
  );
  assert.ok(paperTableFits(paperTableFor(id)!, getLogSheetLayout(id)!));
  assert.equal(restoreVersion(0, "Again", "Super Admin").ok, false, "already as issued");
  const again = restoreVersion(1, "With the box", "Super Admin");
  assert.ok(again.ok, again.ok ? "" : again.error);
  assert.ok(onPage(paperTableFor(id)!).boxes.has(made.key));
  assert.equal(readIndexState().versions.length, 3);
  reset();
});

test("F/HR/13: a gap, how many lines are printed, and a new column of the register with its heading", () => {
  reset();
  const id = "hr-mobile-authorization";
  const layout = getLogSheetLayout(id)!;
  let paper = issuedDesign(id)!.paper;
  const heading = find(paper, "Employee Name");
  paper = insertRow(paper, heading, "above", "gap");
  assert.equal(paper.body[heading.r].cells.length, 1);
  assert.equal(paper.body[heading.r].cells[0].edges, "");
  paper = patchRow(paper, { part: "body", r: heading.r, c: 0 }, { h: 9 });
  paper = setLineCount(paper, 20);
  const col = paper.lines!.cells.findIndex((c) => c.col === "name");
  const made = addColumn(layout, "Mobile make");
  const next = insertColumn(paper, { part: "lines", r: 0, c: col }, made.key, "Mobile make");
  assert.ok(next);
  assert.equal(next!.lines!.cells[col + 1].col, made.key);
  assert.equal(next!.body[heading.r + 1].cells[heading.c + 1].t, "Mobile make", "its heading beside the other");
  const r = save(id, { paper: next!, columns: [made.layout.columns.find((c) => c.key === made.key)!] });
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.ok(getLogSheetLayout(id)!.columns.some((c) => c.key === made.key));
  assert.equal(paperTableFor(id)!.lines!.count, 20);
  assert.ok(paperTableFits(paperTableFor(id)!, getLogSheetLayout(id)!));
  reset();
});

test("a record's own words, and the rows it put in or took off, stay with their row when the page is rearranged", () => {
  const issued = issuedPaperFor("sys-backward-trace")!;
  const at = find(issued, "Print Quantity");
  const data = { header: {}, rows: [] } as unknown as LogSheetData;
  const took = paperRowRemoved(issued, data, String(issued.head.length + at.r));
  const kept = paperRowAdded(issued, took, String(issued.head.length + at.r + 1), "x1").words!.paperRows;
  const wordsOf = (f: PaperTable) => f.body.map((r) => r.cells.map((c) => c.t ?? "").join("|"));
  const was = paperWithRows(issued, kept);
  assert.ok(!wordsOf(was).some((w) => w.startsWith("Print Quantity")));
  const changed = insertRow(withPlaces(issued), { part: "body", r: 2, c: 0 }, "above", "same");
  const now = paperWithRows(changed, kept);
  assert.deepEqual(wordsOf(now).filter((w) => w !== "|"), wordsOf(was).filter((w) => w !== "|"), "the same row is off, not the one now in its place");
  const follows = (f: PaperTable) => f.body[f.body.findIndex((r) => r.rowKey === "add:x1") - 1].cells[0].t;
  assert.equal(follows(now), follows(was), "the row it put in follows the same row");
  const cell = changed.body.flatMap((r) => r.cells).find((c) => c.t === "Print Quantity")!;
  assert.equal(cell.pk, `${issued.head.length + at.r}:${at.c}`, "words are kept by the cell's place, whatever row it is now on");
});

test("a width moves the same line on every row; joined boxes follow the rows put in and taken off", () => {
  const form = issuedDesign("sys-backward-trace")!.paper;
  const at = find(form, "Customer order quantity");
  const wider = setCellWidth(form, at, form.body[at.r].cells[0].w + 5);
  assert.ok(wider.body.every((r, i) => Math.abs(sum(r) - sum(form.body[i])) < 0.05));
  assert.equal(wider.body[at.r + 1].cells[0].w, wider.body[at.r].cells[0].w);
  assert.ok(setCellWidth(form, at, 1000).body[at.r].cells[1].w >= 2, "never past the box beside it");
  assert.ok(Math.abs(tableWidth(setTableWidth(form, 120)) - 120) < 0.1);
  const down = mergeDown(form, at)!;
  assert.equal(down.body[at.r].cells[0].rs, 2);
  assert.ok(down.body[at.r + 1].cells[0].skip);
  const apart = unmerge(down, at);
  assert.ok(!apart.body[at.r + 1].cells[0].skip && apart.body[at.r].cells[0].rs === undefined);
  assert.equal(insertRow(down, { ...at, r: at.r + 1 }, "above", "same").body[at.r].cells[0].rs, 3, "a row put in between is joined too");
  assert.equal(deleteRow(down, at).body[at.r].cells[0].t, "Customer order quantity", "its first row off, the box stays on the other");
});

test("a box that must be filled cannot be taken off the page, and the reason is said", () => {
  reset();
  const id = "sys-backward-trace";
  const layout = baseLayoutOf(id)!;
  const issued = issuedDesign(id)!;
  const required = layout.headerFields.find((f) => f.required)!;
  const r = issued.paper.body.findIndex((x) => x.cells.some((c) => c.box === required.key));
  const gone = { paper: deleteRow(issued.paper, { part: "body", r, c: 0 }) };
  assert.match(pageProblem(gone, layout, issued.paper) ?? "", /must be filled before a record can be submitted/);
  assert.equal(save(id, gone).ok, false);
  assert.equal(pageDesignFor(id), undefined);
  assert.equal(readIndexState().versions.length, 0);
});

test("F/SYS/16 and F/HR/15: each of their pages by itself", () => {
  reset();
  assert.deepEqual(pagesOf("sys-objectives").map((p) => p.key), ["sys-objectives#H1", "sys-objectives#H2"]);
  assert.equal(pagesOf("hr-daily-cleaning").length, 4);
  const h2 = issuedDesign("sys-objectives#H2")!;
  const r = save("sys-objectives#H2", { paper: patchRow(h2.paper, { part: "head", r: 0, c: 0 }, { h: 20 }) });
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(pageDesignFor("sys-objectives#H2")!.paper.head[0].h, 20);
  assert.equal(pageDesignFor("sys-objectives#H1"), undefined);
  assert.equal(paperTableFor("sys-objectives"), issuedPaperFor("sys-objectives"));
  reset();
});

test("a box added and never put on the page is not kept; the page's own settings are said in words", () => {
  const id = "sys-backward-trace";
  const layout = baseLayoutOf(id)!;
  const issued = issuedDesign(id)!;
  const made = addBox(layout, "footer", "Never placed");
  assert.equal(settled({ paper: issued.paper, fields: [made.layout.footerFields!.find((f) => f.key === made.key)!] }, layout).fields, undefined);
  assert.equal(withDesignFields(layout, undefined), layout);
  assert.deepEqual(describePage(issued, { paper: patchPage(issued.paper, { page: "landscape" }) }), [{ what: "Paper direction", before: "portrait", after: "landscape" }]);
});

test("a format made from a Word file keeps its page when Indexing renames it", () => {
  reset();
  const doc = documentRepository.getByIdUnscoped("sys-backward-trace")!;
  saveFormatEdit(doc.id, { revisionNo: "00", revisionDate: "2026-01-01", paper: issuedPaperFor(doc.id)!, printedWords: { title: [{ words: "A", from: "2026" }] }, revisions: [] });
  const r = saveIndexDraft({ ...emptyDraft(), formats: { [`doc:${doc.id}`]: { name: "Renamed" } } }, "New name", "Super Admin");
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(formatEditFor(doc.id)!.name, "Renamed");
  assert.ok(formatEditFor(doc.id)!.paper, "its page is still there");
  assert.ok(formatEditFor(doc.id)!.printedWords!.title);
  dropFormatEdit(doc.id);
  reset();
});
