// F/PRD/21 as the owner's Drive workbook prints it, on every page and in both files (REQUIREMENTS §415).
import assert from "node:assert/strict";
import { test } from "node:test";
import { paperTableFor } from "../src/data/seed/qcPaperTables";
import { pageHeadRows } from "../src/components/records/PaperTableSheet";
import { fileIsDrawn, isColour } from "../src/engine/paperReadable";
import { fullPages, inSpaces } from "../src/utils/paperTableExport";

const form = paperTableFor("prd-pouching-line-clearance")!;

test("his two bands are shaded, pale enough to be no colour (§282); only Line Clearance is underlined in its heading", () => {
  const bands = form.head[3].cells.map((c) => c.bg);
  assert.deepEqual(bands, ["#EEECE1", "#F2F2F2"]);
  assert.ok(bands.every((b) => !isColour(b)), "kept on the page drawn and in the files");
  const h = form.head[4].cells[5];
  assert.equal(h.t!.slice(...h.bs!), "Line Clearance");
  assert.ok(h.b && h.bsu && !h.u);
});

test("every page is the whole sheet: the head down to the column headings, then nine lines", () => {
  assert.equal(form.lines!.count, 9);
  assert.ok(form.lines!.fullPages);
  assert.equal(pageHeadRows(form).rows.length, form.head.length);
  // F-QC-32's number stands in its first row: its page 2 had no headings either.
  const mixing = paperTableFor("qc-adhesive-mixing")!;
  assert.equal(pageHeadRows(mixing).rows.length, mixing.head.length);
});

test("the files' pages: nine lines each, to the foot; a longer name's line is taller and fewer fit, none is lost", () => {
  const sum = (h: number[]) => Math.round(h.reduce((a, b) => a + b, 0) * 100) / 100;
  const usual = fullPages(Array(18).fill(10), 90, 9, 10);
  assert.deepEqual(usual.map((p) => [p.from, p.heights.length, sum(p.heights)]), [[0, 9, 90], [9, 9, 90]]);
  assert.deepEqual(fullPages(Array(9).fill(10), 90, 9, 1).map((p) => p.heights.length), [9]);
  const long = fullPages(Array(18).fill(25), 90, 9, 10);
  assert.deepEqual(long.map((p) => p.from), [0, 3, 6, 9], "every held line has its place");
  assert.ok(long.every((p) => sum(p.heights) === 90));
  assert.deepEqual(fullPages([200], 90, 9, 1).map((p) => p.from), [0], "a line taller than the page still has a page");
});

test("both files are drawn as the print; the machine's number stands in the title's blank", () => {
  assert.ok(fileIsDrawn("prd-pouching-line-clearance", form));
  const title = form.head[1].cells[0].t!;
  assert.equal(inSpaces(title, " "), title, "a blank form keeps its blank");
  const filled = inSpaces(title, "M-69");
  assert.match(filled, /MACHINE NO\. : {20,}M-69 {20,}\)$/);
  assert.equal(inSpaces("( MACHINE NO. : )", "M-69"), "( MACHINE NO. : )", "no blank, nothing put in");
  assert.match(inSpaces(title, "M".repeat(60)), / M{60} \)$/);
});
