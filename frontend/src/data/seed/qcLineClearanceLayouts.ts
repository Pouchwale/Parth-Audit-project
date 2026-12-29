import type { LogColumn, LogHeaderField, LogSheetLayout } from "../../types";

// THE AREA LINE CLEARANCE REPORTS (REQUIREMENTS §57) — the Quality Control
// formats supplied on 18-Sep-2026, reproduced as log-sheet layouts
// (types/logSheet.ts): the machine box printed above the grid, the Line
// Clearance definition and the area's numbered checklist as printed
// instructions, and the twelve-column register of job changeovers.
//
// All seven carry "Rev. no. - 00" and "Effective date : 16.02.2022":
//
//   F/QC/15-A (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  PRINTING
//     — "F-QC-15-A-G Line Clearance Printing Printing.pdf"
//   F/QC/15-B (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  PUNCHING
//     — "F-QC-15-A-G Line Clearance Punching - Printing.pdf" (REQUIREMENTS §85)
//   F/QC/15-C (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  QC MACHINE INSPECTION
//     — "F-QC-15-A-G Line Clearance Quality inspection - Printing.pdf"
//   F/QC/15-D (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  QC MANUAL INSPECTION
//     — "F-QC-15-A-G Line Clearance Quality inspection-2 - Printing.pdf"
//   F/QC/15-E (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  SLITTING
//     — "Copy of F-QC-15-A-G Line Clearance for slitting- Printing.pdf"
//   F/QC/15-F (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  SHRINK SLEEVE GLUING
//     — "Copy of F-QC-15-A-G Line Clearance - Printing.pdf"
//   F/QC/15-G (00 / 16.02.2022)  AREA LINE CLEARANCE REPORT -  SHRINK SLEEVE CUTTING
//     — "Copy of F-QC-15-A-G Line Clearance - Printing (2).pdf"
//
// F/QC/15-B was not sent with the upload of 18-Sep-2026 (§57 recorded it as not
// supplied), although its paper was saved that day with the others; it was
// built from that paper on 30-Sep-2026 (§84's coverage check, §85), so the
// series now runs A to G. It is the only one whose page is shown beside it
// (`originalPages`, frontend/public/source/fqc15b-*.jpg; the paper itself is in
// source-documents/).
//
// Every title, heading, checklist item and printed instruction is the paper's
// own wording — spacing, punctuation and numbering included. Where the paper
// is odd (15-A's checklist jumps from (5) to (7); 15-D's box says "QC MACHINE
// NAME" although the report is the manual one; 15-F's item (3) ends without a
// question mark), it is kept as printed and flagged beside the layout.
//
// WHAT HAD TO BE REPRESENTED DIFFERENTLY FROM THE PAPER, and why:
//   * The numbered checklist is printed as a block of numbered lines above the
//     grid. `instructions` is a list of printed paragraphs, so the whole
//     checklist is carried as ONE instruction line, verbatim and with its own
//     numbering, rather than being re-numbered into separate items.
//   * Completion Time and Starting Time are text, not `time` fields: the form
//     is written in clock-face style ("11.00 AM"), which a time input cannot
//     hold as written.
//   * Completion Date and Starting Date are date fields, so the specimen dates
//     are stored in the ISO form a date field uses; the paper writes them
//     "03.02.22" / "04.02.22".
//   * Two columns carry the same printed heading, "Verified by IPQC executive"
//     (one for the clearance, one for the new job). Same label, different keys.
//   * The paper has no Sr. No. column: its grid opens with Completion Date. So
//     the sheet draws none either (ownLineNumbers, REQUIREMENTS §111).
//   * The title "AREA LINE CLEARANCE REPORT -  PRINTING" is printed once, in
//     the header, as the paper prints it; it is not printed again above the grid
//     (it was until 13-Oct-2026, REQUIREMENTS §111).
//   * The machine box is the paper's words before its printed rule of
//     underscores — the box itself is the rule (the review of 13-Oct-2026: the
//     rule was printed and a box drawn after it) — and stands above the paper's
//     note, as the paper prints it beside its title (boxesAboveInstructions). Its
//     value is typed in and carries forward from the previous sheet.
//   * The paper's headings print in its own letters ("Completion Date",
//     "Line Clearance* (Done/Not Done)"), not in capitals (headingsAsPrinted).

/** Printed above the grid on every one of the seven, verbatim (the paper's own spacing). */
const LINE_CLEARANCE_NOTE =
  "Line Clearance * :  Activity to make sure a production line & its processing area are completely cleared of any material from the previous process";

/** The checklist note and the area's own numbered checklist — the one cell the paper prints above its grid. */
// Only what the form prints above its grid: the note on what a line clearance
// is and that area's own checklist. Its title is the header's (REQUIREMENTS
// §111); what the register is for belongs in the document's description.
const printedAboveGrid = (checklist: string): string[] => [LINE_CLEARANCE_NOTE, checklist];

/** The title line each of the seven printed above its grid until 13-Oct-2026 (data/seed/logSheetLayouts.ts WITHDRAWN_EXPLANATIONS). */
export const LINE_CLEARANCE_TITLE_LINES: Record<string, string> = {
  "qc-line-clearance-printing": "AREA LINE CLEARANCE REPORT -  PRINTING",
  "qc-line-clearance-punching": "AREA LINE CLEARANCE REPORT -  PUNCHING",
  "qc-line-clearance-qc-machine": "AREA LINE CLEARANCE REPORT -  QC MACHINE INSPECTION",
  "qc-line-clearance-qc-manual": "AREA LINE CLEARANCE REPORT -  QC MANUAL INSPECTION",
  "qc-line-clearance-slitting": "AREA LINE CLEARANCE REPORT -  SLITTING",
  "qc-line-clearance-sleeve-gluing": "AREA LINE CLEARANCE REPORT -  SHRINK SLEEVE GLUING",
  "qc-line-clearance-sleeve-cutting": "AREA LINE CLEARANCE REPORT -  SHRINK SLEEVE CUTTING",
};

/**
 * The plant's printing machines, the machine box's choices on all seven sheets (the owner, 29-Dec-2026, REQUIREMENTS §461).
 * Exported so the tests read the same list.
 */
export const LINE_CLEARANCE_MACHINES = ["Gallus", "Lombardi", "AKO 520", "AKO 320", "AKO 670"];

/**
 * The machine box printed above the grid — its label the paper's own words; the box is the rule of underscores the paper
 * prints after them. Since §461 a drop-down of the plant's printing machines (it was a text box).
 */
const machineBox = (label: string): LogHeaderField[] => [
  { key: "machineName", label, type: "select", options: LINE_CLEARANCE_MACHINES, width: 300, autoFill: { carryForward: true } },
];

/** What every one of the seven says of its paper beside its own words: headings in the paper's letters, the machine box above the note. */
const PAPER = { headingsAsPrinted: true, boxesAboveInstructions: true } as const;

/**
 * The twelve printed columns, in the order the form prints them. The first six
 * close out the previous job, the last six open the new one.
 */
const clearanceColumns = (): LogColumn[] => [
  { key: "completionDate", label: "Completion Date", type: "date", width: 130 },
  // Written on the form in clock-face style ("11.00 AM"), so text.
  { key: "completionTime", label: "Completion Time", type: "text", width: 110 },
  { key: "previousJobPoNo", label: "PO No. of previous Job", type: "text", width: 150 },
  { key: "previousPoCustomerName", label: "Previous PO Customer name", type: "text", width: 180 },
  // The heading prints the two permitted answers in brackets — kept verbatim.
  { key: "lineClearance", label: "Line Clearance* (Done/Not Done)", type: "select", options: ["Done", "Not Done"], width: 170 },
  // Same printed heading as the last column of the row (the paper's own), distinct key. Printed on the paper's three lines
  // here, and on its two at the last column: "Verified by / IPQC executive" (§370).
  { key: "verifiedByIpqcClearance", label: "Verified by IPQC executive", printedLabel: "Verified by\nIPQC\nexecutive", type: "text", width: 170, autoFill: { sign: true } },
  { key: "startingDate", label: "Starting Date", type: "date", width: 130 },
  { key: "startingTime", label: "Starting Time", type: "text", width: 110 },
  { key: "newJobPoNo", label: "PO No. of New Job", type: "text", width: 150 },
  { key: "newPoCustomerName", label: "New PO Customer name", type: "text", width: 180 },
  { key: "operatorSign", label: "Operator sign", type: "text", width: 140, autoFill: { sign: true } },
  { key: "verifiedByIpqcNewJob", label: "Verified by IPQC executive", printedLabel: "Verified by\nIPQC executive", type: "text", width: 170, autoFill: { sign: true } },
];

/**
 * The three part-filled example lines the blank template itself carries. They
 * are the template's own filler, not a record: the PO number it shows (36633)
 * and the "customer name" it shows ("xyz") are NOT a real order or customer,
 * so they are deliberately left out of the specimen — the assistant must never
 * write them onto a real sheet. Only the dates, the time and the Done are kept,
 * and the signature columns are blank on the template, so they stay blank.
 * The time and the Done are printed on the FIRST line only — lines two and
 * three carry nothing but their completion and starting dates (the third
 * starts a day later). All seven papers print exactly these three lines, and
 * until 30-Sep-2026 lines two and three here carried the first line's time and
 * Done as well, which no paper prints; they now read as the papers do.
 */
const templateExampleLines = (): Record<string, string | number | null>[] => [
  { completionDate: "2022-02-03", completionTime: "11.00 AM", lineClearance: "Done", startingDate: "2022-02-03" },
  { completionDate: "2022-02-03", startingDate: "2022-02-03" },
  { completionDate: "2022-02-03", startingDate: "2022-02-04" },
];

/** Lines are added as changeovers happen — the form is a register, not a fixed list. */
const REGISTER: LogSheetLayout["rowMode"] = { kind: "free", minRows: 1, typicalRows: 3 };

const exampleLinesNote = "the blank template's own three example lines (dates, time and clearance only — its filler PO number and \"xyz\" customer name are not carried)";

export const QC_LINE_CLEARANCE_LAYOUTS: Record<string, LogSheetLayout> = {
  // ---- F/QC/15-A — AREA LINE CLEARANCE REPORT -  PRINTING ----
  // The printed checklist really does jump from (5) to (7) — there is no (6)
  // on the form — and item (4) has a double space before its question mark.
  // Both are the paper's own and are kept.
  "qc-line-clearance-printing": {
    documentId: "qc-line-clearance-printing",
    instructions: printedAboveGrid(
      "(1) Unprinted Rolls, Master Shade card, Nylo Plates, Magnetic die, Special Varnish, Screen & Inks of Previous Job removed ? (2) Ink of Current Job changed ? (3) Master shade card of new Job issued ? (4) Nylo Plates of New job changed & verified as per Master shade card  ? (5) Job change waste removed ? (7) Finished printed Rolls of Previous Production order shifted to designated place ?",
    ),
    headerFields: machineBox("PRINTING MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `F-QC-15-A-G Line Clearance Printing Printing.pdf — F/QC/15-A (00/16.02.2022), ${exampleLinesNote}`,
  } satisfies LogSheetLayout,

  // ---- F/QC/15-B — AREA LINE CLEARANCE REPORT -  PUNCHING ----
  // Built on 30-Sep-2026 (REQUIREMENTS §85) from "F-QC-15-A-G Line Clearance
  // Punching - Printing.pdf" — one page, one sheet, no other lettered sheet in
  // the file. The same form as its six siblings: the same title line, note,
  // twelve columns and three example lines; its own checklist of four, which
  // runs (1) to (4) with no gap and no doubled space, and a machine box with
  // the full twenty-underscore rule, as 15-A's.
  "qc-line-clearance-punching": {
    documentId: "qc-line-clearance-punching",
    instructions: printedAboveGrid(
      "(1) Die of Previous Job removed ? (2) Die of Current / New Job changed ? (3) Matrix Roll (Wastage) of previous job removed ? (4) Finished Punching Rolls of Previous Production order shifted to designated place ?",
    ),
    headerFields: machineBox("PUNCHING MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `F-QC-15-A-G Line Clearance Punching - Printing.pdf — F/QC/15-B (00/16.02.2022), ${exampleLinesNote}`,
    originalPages: [
      {
        src: "/source/fqc15b-line-clearance-punching-p1.jpg",
        caption: "F/QC/15-B (Rev. no. - 00, Effective date : 16.02.2022) — Area Line Clearance Report - Punching, the blank format as supplied",
      },
    ],
  } satisfies LogSheetLayout,

  // ---- F/QC/15-C — AREA LINE CLEARANCE REPORT -  QC MACHINE INSPECTION ----
  "qc-line-clearance-qc-machine": {
    documentId: "qc-line-clearance-qc-machine",
    instructions: printedAboveGrid(
      "(1) Finished QC Inspected Rolls of Previous Production order shifted to designated place ? (2) Wastage of previous job removed ?",
    ),
    headerFields: machineBox("QC INSPECTION MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `F-QC-15-A-G Line Clearance Quality inspection - Printing.pdf — F/QC/15-C (00/16.02.2022), ${exampleLinesNote}`,
  } satisfies LogSheetLayout,

  // ---- F/QC/15-D — AREA LINE CLEARANCE REPORT -  QC MANUAL INSPECTION ----
  // The machine box on this one is printed "QC MACHINE NAME", not "QC MANUAL
  // INSPECTION MACHINE NAME" — the paper's own, kept as printed.
  "qc-line-clearance-qc-manual": {
    documentId: "qc-line-clearance-qc-manual",
    instructions: printedAboveGrid(
      "(1) Finished QC Inspected Rolls of Previous Production order shifted to designated place ? (2) Wastage of previous job removed ?",
    ),
    headerFields: machineBox("QC MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `F-QC-15-A-G Line Clearance Quality inspection-2 - Printing.pdf — F/QC/15-D (00/16.02.2022), ${exampleLinesNote}`,
  } satisfies LogSheetLayout,

  // ---- F/QC/15-E — AREA LINE CLEARANCE REPORT -  SLITTING ----
  "qc-line-clearance-slitting": {
    documentId: "qc-line-clearance-slitting",
    instructions: printedAboveGrid(
      "(1) Finished Slitted Rolls of Previous Production order shifted to designated place ? (2) Wastage of previous job removed ?",
    ),
    headerFields: machineBox("SLITTING MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `Copy of F-QC-15-A-G Line Clearance for slitting- Printing.pdf — F/QC/15-E (00/16.02.2022), ${exampleLinesNote}`,
  } satisfies LogSheetLayout,

  // ---- F/QC/15-F — AREA LINE CLEARANCE REPORT -  SHRINK SLEEVE GLUING ----
  // Item (3) is printed without a question mark, and the machine box has a
  // double space before MACHINE (and a shorter printed rule). The paper's own.
  "qc-line-clearance-sleeve-gluing": {
    documentId: "qc-line-clearance-sleeve-gluing",
    instructions: printedAboveGrid(
      "(1) Finished Printed Rolls of Previous Production order shifted to designated place ? (2) Wastage of previous job removed ? (3) Leaflet plate of previous Job removed",
    ),
    headerFields: machineBox("SHRINK SLEEVE GLUING  MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `Copy of F-QC-15-A-G Line Clearance - Printing.pdf — F/QC/15-F (00/16.02.2022), ${exampleLinesNote}`,
  } satisfies LogSheetLayout,

  // ---- F/QC/15-G — AREA LINE CLEARANCE REPORT -  SHRINK SLEEVE CUTTING ----
  // This box, too, is printed with the shorter rule. The paper's own.
  "qc-line-clearance-sleeve-cutting": {
    documentId: "qc-line-clearance-sleeve-cutting",
    instructions: printedAboveGrid(
      "(1) Cut Shrink sleeve packed boxes of Previous Production order shifted to designated place ? (2) Wastage of previous job removed ?",
    ),
    headerFields: machineBox("SHRINK SLEEVE CUTTING MACHINE NAME : -"),
    columns: clearanceColumns(),
    rowMode: REGISTER,
    ownLineNumbers: true,
    ...PAPER,
    specimenRows: templateExampleLines(),
    specimenSource: `Copy of F-QC-15-A-G Line Clearance - Printing (2).pdf — F/QC/15-G (00/16.02.2022), ${exampleLinesNote}`,
  } satisfies LogSheetLayout,
};
