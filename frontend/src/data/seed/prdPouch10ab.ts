// F/PRD/10A AND F/PRD/10B, THE POUCHING DEPARTMENT'S SCISSOR AND SAFETY CUTTER REGISTERS (the owner, 19-Dec-2026, REQUIREMENTS §454:
// "i am giving you two format for pouching which is prd-10A and prd-10B which is connected to str-02 in which when user fill str-02
// and select department pouch then only according to that enteries should come in prd-10-A and Prd-10-B"). Drawn as his two
// photographed papers (00/01.01.2026): the company's name, the title with its MAX. STOCK, the format number in the right-hand box,
// eight columns and ruled lines to the foot of an A4 page. A line per date F/STR/02 has an entry for (engine/pouchTools.ts).

import type { LogSheetLayout } from "../../types";
import type { PaperTable, PaperCell } from "./qcPaperTables";

export const POUCH_SCISSOR_ID = "prd-pouch-scissor-issue";
export const POUCH_CUTTER_ID = "prd-pouch-safety-cutter-issue";

/** The shifts his papers write: A and B. */
export const POUCH_SHIFTS = ["A", "B"];

const layout = (documentId: string, stock: string, photo: string): LogSheetLayout => ({
  documentId,
  paper: "portrait",
  instructions: [stock],
  headerFields: [],
  columns: [
    { key: "date", label: "Date", type: "date", required: true, autoFill: { dueDate: true }, width: 120 },
    { key: "shift", label: "Shift", type: "select", options: POUCH_SHIFTS, width: 70 },
    { key: "qtyIssued", label: "QTY. ISSUED", type: "number", decimals: 0, width: 100 },
    { key: "qtyReturned", label: "QTY. RETURNED", type: "number", decimals: 0, width: 110 },
    { key: "brokenQty", label: "Broken / Damaged or Worn-out Qty. if any", type: "text", width: 130 },
    { key: "newQtyIssued", label: "New Qty. Issued if any", type: "text", width: 110 },
    { key: "supervisorSign", label: "Supervisor Sign", type: "text", width: 130 },
    { key: "remarks", label: "Remarks", type: "text", width: 200 },
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: 1 },
  specimenRows: [],
  specimenSource: `${photo} (the owner's photograph of the filled paper, 19-Dec-2026), 00/01.01.2026`,
});

export const POUCH_10AB_LAYOUTS: Record<string, LogSheetLayout> = {
  [POUCH_SCISSOR_ID]: layout(POUCH_SCISSOR_ID, "(MAX. STOCK - 10 Nos.)", "F/PRD/10A Daily Scissor Issue & Return Integrity Monitoring Record - Pouching Department"),
  [POUCH_CUTTER_ID]: layout(POUCH_CUTTER_ID, "(MAX. STOCK - 20 Nos.)", "F/PRD/10B Daily Safety Cutter Issue & Return Integrity Monitoring Record - Pouching Department"),
};

// ---- the papers (widths in the page's own units, as F/PRD/30's portrait page: 252 across)
const W = [30, 19, 30, 33, 33, 31, 36, 40];
const TITLE_W = W.slice(0, 7).reduce((a, b) => a + b, 0);
const ALL_W = TITLE_W + W[7];
const head = (t: string, pt: number, edges: string, extra: Partial<PaperCell> = {}): PaperCell => ({ w: TITLE_W, x: 1.9, y: 0.4, vm: true, b: true, a: "c", pt, t, edges, ...extra });
const numberBox = (t: string, edges: string): PaperCell => ({ w: W[7], x: 1.9, y: 0.4, vm: true, b: true, a: "c", pt: 9, t, edges });
const HEADINGS = ["Date", "Shift", "QTY. ISSUED", "QTY. RETURNED", "Broken / Damaged or Worn-out Qty. if any", "New Qty. Issued if any", "Supervisor Sign", "Remarks"];
const KEYS = ["date", "shift", "qtyIssued", "qtyReturned", "brokenQty", "newQtyIssued", "supervisorSign", "remarks"];

const paper = (titleLines: string[], formatNo: string): PaperTable => {
  const rows: PaperTable["head"] = [
    { h: 10, cells: [{ w: ALL_W, x: 1.9, y: 0.6, vm: true, b: true, a: "c", pt: 14, t: "GUJARAT PRINT PACK PUBLICATION PRIVATE LIMITED", edges: "ltrb" }] },
  ];
  titleLines.forEach((t, i) => {
    const first = i === 0;
    const last = i === titleLines.length - 1;
    const edges = `l${first ? "t" : ""}r${last ? "b" : ""}`;
    const box = i === 0 ? numberBox(formatNo, "ltr") : i === 1 ? numberBox("(00/01.01.2026)", last ? "lrb" : "lr") : numberBox("", last ? "lrb" : "lr");
    rows.push({ h: 5.6, cells: [head(t, i === titleLines.length - 1 ? 9 : 9.5, edges), box] });
  });
  rows.push({ h: 15, head: true, cells: HEADINGS.map((t, i) => ({ w: W[i], x: 1.2, y: 0.4, vm: true, b: true, a: "c", pt: 8, t, edges: "ltrb" })) });
  return {
    page: "portrait",
    left: 10,
    top: 10,
    font: "calibri",
    pt: 11,
    rules: "cells",
    ownWords: true,
    flows: true,
    fillA4: true,
    head: rows,
    body: [],
    lines: { h: 7.6, count: 40, cells: KEYS.map((col, i) => ({ w: W[i], x: 1.9, vm: true, a: "c", pt: 12, col, edges: "ltrb" })) },
    foot: [],
  } as PaperTable;
};

export const POUCH_10AB_PAPERS: Record<string, PaperTable> = {
  [POUCH_SCISSOR_ID]: paper(["DAILY SCISSOR ISSUE & RETURN INTEGRITY MONITORING RECORD - POUCHING DEPARTMENT", "(MAX. STOCK - 10 Nos.)"], "F/PRD/10A"),
  [POUCH_CUTTER_ID]: paper(["DAILY SAFETY CUTTER ISSUE & RETURN INTEGRITY MONITORING RECORD - POUCHING", "DEPARTMENT", "(MAX. STOCK - 20 Nos.)"], "F/PRD/10B"),
};
