// F-QC-41 SB LAMINATES - CURING TIME DURATION MONITORING RECORD (00/28.02.25), DRAWN AS THE OWNER'S PAGE (REQUIREMENTS §410; the
// owner, 30-Nov-2026: "check the qc-41 format which is in drive name as F-QC-41 - Discard - 24.06.25 ... add this format
// perfectly"). His workbook (Google Drive, "F-QC-41 - Discard - 24.06.25.xlsx", sheet "QC 41", A1:N38) is a register: the rolls
// of SB laminate put in to cure and taken out, a line per entry. Drawn as that sheet: his logo (the same picture as
// F-QC-32's, byte for byte) where his drawing anchors it, the title over the whole width, the recommended temperature and the
// curing time at the left of the next row with the number at its right, his fourteen headings in his words ("IN - DATE",
// "OUT -DATE", "NO. OF ROLL-OUT"), his heavy frame and his 35 ruled lines, the record's own lines numbered under SR NO.
// His columns (read from the workbook; A at Excel's own 64 px) across 272.9 mm, the A4 landscape page less 12 mm each side:
// 0.724 of the sheet, so his 11 pt would print at 7.97 and is drawn at 8. His lines are of three heights (13 of 6.69 mm, 21 of
// 5.29 and the last 5.56); they share the page evenly here. Every printed word is the record's to type over (ownWords, §275).

import type { LogSheetLayout } from "../../types";
import type { PaperCell, PaperTable } from "./qcPaperTables";

export const QC_CURING_TIME_ID = "qc-curing-time";

const round2 = (n: number): number => Math.round(n * 100) / 100;
const WIDTH = 272.9;
/** His sheet's columns A to N, in Excel's pixels: 1424 px, 376.77 mm. */
const SHEET = [64, 101, 103, 103, 103, 103, 113, 103, 103, 103, 116, 103, 103, 103];
const PX = 25.4 / 96;
const K = WIDTH / (SHEET.reduce((a, b) => a + b, 0) * PX);
const COLS = ((): number[] => {
  const out = SHEET.map((px) => round2(px * PX * K));
  out[out.length - 1] = round2(WIDTH - out.slice(0, -1).reduce((a, b) => a + b, 0));
  return out;
})();
const spanOf = (from: number, to: number): number => round2(COLS.slice(from, to).reduce((a, b) => a + b, 0));
/** The logo's part of the title's row, and the empty part the same at its other end. */
const LOGO_W = 56;
const HEADINGS = ["SR NO", "FG CODE", "PO NO.", "L-1 OR L-2", "IN TIME", "IN - DATE", "NO. OF ROLL -IN", "SIGN", "OUT TIME", "OUT -DATE", "NO. OF ROLL-OUT", "SIGN", "REMARK", "VERIFIED BY"];
const KEYS = ["fgCode", "poNo", "layer", "inTime", "inDate", "rollsIn", "inSign", "outTime", "outDate", "rollsOut", "outSign", "remark", "verifiedBy"];

export const QC_CURING_TIME_PAPER: PaperTable = {
  page: "landscape",
  left: round2((297 - WIDTH) / 2),
  top: 12,
  font: "calibri",
  pt: 8,
  rules: "cells",
  ownWords: true,
  fillA4: true,
  frame: "heavy",
  head: [
    {
      h: 17.6,
      cells: [
        // His one cell as three with no line between them, the outer two as wide as each other: the title stands on the page's
        // middle, and the Word file keeps the picture beside it (a cell of words and a picture sets the one after the other).
        {
          w: LOGO_W,
          t: "",
          edges: "ltb",
          // His picture where his drawing anchors it: 3.44 mm in, 1.59 mm down, 53.45 x 20.64 mm on the sheet.
          img: { src: "brand/gpp-logo-fqc32.png", x: round2(3.44 * K), y: round2(1.59 * K), w: round2(53.45 * K), h: round2(20.64 * K), alt: "Gujarat Print Pack Publications Pvt. Ltd." },
        },
        { w: round2(WIDTH - 2 * LOGO_W), t: "SB LAMINATES - CURING TIME DURATION MONITORING RECORD", a: "c", b: true, pt: 11.6, vm: true, edges: "tb" },
        { w: LOGO_W, t: "", edges: "trb" },
      ],
    },
    {
      h: 12.6,
      cells: [
        // (his one cell holds both, kept apart by spaces that Excel wraps mid-sentence; the second starts its own line here)
        {
          w: spanOf(0, 12),
          at: [
            { t: "RECOMMENDED TEMPERATURE : 60⁰C ± 2⁰C", x: 0.6, y: 2.5, pt: 8.7, b: true },
            { t: "CURING TIME DURATION : 20HRS TO 28HRS.", x: 0.6, y: 6.6, pt: 8.7, b: true },
          ],
        },
        { w: spanOf(12, 14), t: "F-QC-41 (00/28.02.25)", a: "c", b: true, vm: true },
      ],
    },
    { h: 6, head: true, cells: HEADINGS.map((t, i): PaperCell => ({ w: COLS[i], t, a: "c", b: true, vm: true })) },
  ],
  body: [],
  lines: {
    // (his 35 lines in what the page leaves under the 36.2 mm of the title, the number and the headings, 2 mm in hand: at
    // 4.32 the last line printed alone on a second page)
    h: 4.26,
    count: 35,
    cells: [
      { w: COLS[0], num: "rows", a: "c", vm: true, edges: "lrb" },
      ...KEYS.map((col, i): PaperCell => ({ w: COLS[i + 1], col, a: "c", vm: true, edges: "lrb" })),
    ],
  },
  foot: [],
};

/** A line per entry: put in (time, date, rolls, sign), taken out (the same), a remark, and who verified it. */
export const QC_CURING_TIME_LAYOUT: LogSheetLayout = {
  documentId: QC_CURING_TIME_ID,
  paper: "landscape",
  paperTitle: "SB LAMINATES - CURING TIME DURATION MONITORING RECORD",
  instructions: ["RECOMMENDED TEMPERATURE : 60⁰C ± 2⁰C", "CURING TIME DURATION : 20HRS TO 28HRS."],
  headingsAsPrinted: true,
  srNoLabel: "SR NO",
  headerFields: [],
  columns: [
    { key: "fgCode", label: "FG CODE", type: "text", required: true, width: 120 },
    { key: "poNo", label: "PO NO.", type: "text", width: 120 },
    // (a box to write in, as the paper has it, not a choice list)
    { key: "layer", label: "L-1 OR L-2", type: "text", width: 100 },
    { key: "inTime", label: "IN TIME", type: "time", required: true, width: 100 },
    { key: "inDate", label: "IN - DATE", type: "date", required: true, width: 120 },
    { key: "rollsIn", label: "NO. OF ROLL -IN", type: "number", decimals: 0, required: true, width: 110 },
    // The paper heads both signatures "SIGN"; their names say which, for the history, Mitra and the checks.
    { key: "inSign", label: "IN SIGN", printedLabel: "SIGN", type: "text", width: 110 },
    // (the rolls come out 20 to 28 hours later, so the OUT boxes are not asked for when they go in)
    { key: "outTime", label: "OUT TIME", type: "time", width: 100 },
    { key: "outDate", label: "OUT -DATE", type: "date", width: 120 },
    { key: "rollsOut", label: "NO. OF ROLL-OUT", type: "number", decimals: 0, width: 110 },
    { key: "outSign", label: "OUT SIGN", printedLabel: "SIGN", type: "text", width: 110 },
    { key: "remark", label: "REMARK", type: "text", width: 130 },
    { key: "verifiedBy", label: "VERIFIED BY", type: "text", width: 120 },
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: 1 },
  // No filled sheet was supplied: one made-up line for Demo Mode and the checks alone, named so, 24 hours in the curing the
  // paper asks for, nobody's signature on it. A Live record starts blank (engine/sampleFill.ts, REQUIREMENTS §98).
  specimenRows: [
    { fgCode: "SAMPLE", poNo: "SAMPLE", layer: "L-1", inTime: "09:00", inDate: "2025-03-03", rollsIn: 4, inSign: "", outTime: "09:00", outDate: "2025-03-04", rollsOut: 4, outSign: "", remark: "", verifiedBy: "" },
  ],
  originalPages: [{ src: "/source/fqc41-curing-time.jpg", caption: "F-QC-41 (00/28.02.25) - SB Laminates - Curing Time Duration Monitoring Record, the blank workbook as supplied" }],
  specimenSource: "F-QC-41 - Discard - 24.06.25.xlsx (the owner's Google Drive), F-QC-41 (00/28.02.25), the blank format; the line is a made-up sample",
};
