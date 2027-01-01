// F/SYS/18 LIST OF APPLICABLE PRODUCT SAFETY LEGAL REQUIREMENTS and F/SYS/19 MONTHLY REVIEW OF BRCGS PARTICIPATE (00/01.04.2025),
// DRAWN AS THE OWNER'S SHEETS (REQUIREMENTS §490; the owner, 1-Jan-2027: "add this two in sys module"). His two workbooks
// "F-SYS-18-List of applicable Product safety Legal requirements_01.02.2026.xls" and "F-SYS-19-Monthly Review of BRCGS
// Participate Protocol_01.02.2026.xls": registers of one line a month, A4 landscape, the company and the number in the first
// row, the title underlined in the second, his headings on grey, his columns left or centred as he set them, a heavy frame.
// His print is Excel's 61% and 73% of his 11 pt; here the page is filled, twelve lines to it (a year, April to March), and the
// lines past twelve go on under the same headings. "Responsibility" broke in his narrow column and stands whole here.

import type { LogColumn, LogSheetLayout } from "../../types";
import type { PaperCell, PaperTable } from "./qcPaperTables";
import type { QcPaperOnFile } from "./qcPapersOnFile";

export const LEGAL_REQUIREMENTS_ID = "sys-legal-requirements";
export const BRCGS_PARTICIPATE_ID = "sys-brcgs-participate";

const COMPANY = "GUJARAT PRINT PACK PUBLICATION PRIVATE LIMITED";
const WIDTH = 272.9;
const GREY = "#f2f2f2";

interface Col {
  key: string;
  /** The heading as he prints it. */
  label: string;
  w: number;
  /** His cell is centred; the others start at the left. */
  c?: true;
}

/** The boxes of words: several lines in the box, and the line grows to the longest. */
const WORDS: ReadonlySet<string> = new Set(["description", "authority", "country", "source", "requirements", "responsibility", "reference", "protocol", "publishedOn", "implementedOn"]);

const LEGAL: Col[] = [
  { key: "updatedOn", label: "Date of Updation", w: 18 },
  { key: "description", label: "Description of Legal requirements", w: 41 },
  { key: "authority", label: "Issuing Regulatory authority", w: 20, c: true },
  { key: "publishedOn", label: "Date of Publication", w: 17, c: true },
  { key: "country", label: "Applicable- Country of Placement", w: 20.5, c: true },
  { key: "source", label: "Source of Legal requirements Identification (e.g. FSSAI/USFDA/EUROPA etc.)", w: 29, c: true },
  { key: "requirements", label: "Requirements for Implementation", w: 28.9, c: true },
  { key: "applicable", label: "Applicable (Yes/No)", w: 16, c: true },
  { key: "responsibility", label: "Responsibility", w: 20, c: true },
  { key: "implementedOn", label: "Date of Implementation", w: 21, c: true },
  { key: "reference", label: "Documented Information Reference", w: 18, c: true },
  { key: "updatedBy", label: "Updating person - Name & Designation", w: 23.5, c: true },
];

const PARTICIPATE: Col[] = [
  { key: "reviewedOn", label: "Date of Review", w: 23 },
  { key: "protocol", label: "Reference of BRCGS Protocol / Position Statement", w: 55 },
  { key: "requirements", label: "Requirements for Implementation", w: 48 },
  { key: "applicable", label: "Applicable (Yes/No)", w: 22 },
  { key: "responsibility", label: "Responsibility", w: 25 },
  { key: "implementedOn", label: "Date of Implementation", w: 27.9 },
  { key: "reference", label: "Documented Information Reference", w: 42 },
  { key: "updatedBy", label: "Updating person - Name & Designation", w: 30, c: true },
];

const paperOf = (title: string, number: string, cols: Col[], pt: number): PaperTable => {
  const last = cols[cols.length - 1].w;
  return {
    page: "landscape",
    left: Math.round(((297 - WIDTH) / 2) * 100) / 100,
    top: 12,
    font: "calibri",
    pt,
    ownWords: true,
    fillA4: true,
    fixedColumns: true,
    frame: "heavy",
    head: [
      {
        h: 12.5,
        cells: [
          { w: Math.round((WIDTH - last - 6) * 100) / 100, t: COMPANY, a: "c", b: true, pt: 13, vm: true },
          { w: last + 6, t: number, a: "c", pt: 9, vm: true },
        ],
      },
      { h: 11.5, cells: [{ w: WIDTH, t: title, a: "c", u: true, pt: 14, vm: true }] },
      { h: 17, head: true, cells: cols.map(({ label, w, c }): PaperCell => ({ w, t: label, b: true, bg: GREY, vm: true, ...(c ? { a: "c" } : { x: 0.8 }) })) },
    ],
    body: [],
    lines: {
      h: 11.8,
      count: 12,
      cells: cols.map(({ key, w, c }): PaperCell => ({ w, col: key, vm: true, ...(c ? { a: "c" } : { x: 0.8 }), ...(WORDS.has(key) ? { lines: true, grow: true, lh: Math.round(pt * 4.1) / 10 } : key === "updatedBy" ? { grow: true } : {}) })),
    },
    foot: [],
  };
};

export const SYS_PAPERS_490: Record<string, PaperTable> = {
  [LEGAL_REQUIREMENTS_ID]: paperOf("LIST OF APPLICABLE PRODUCT SAFETY LEGAL REQUIREMENTS - TO BE REVIEWED MONTHLY", "F-SYS-18\n(00/01.04.2025)", LEGAL, 8),
  [BRCGS_PARTICIPATE_ID]: paperOf("MONTHLY REVIEW OF BRCGS PARTICIPATE", "F/SYS/19\n(00/01.04.2025)", PARTICIPATE, 9),
};

// The two other dates of a line are written boxes: a month with nothing new says "NA" in them, as his sheets do.
const MORE: Record<string, Partial<LogColumn>> = {
  updatedOn: { type: "date", required: true },
  reviewedOn: { type: "date", required: true },
  applicable: { type: "select", options: ["Yes", "No", "NA"] },
  updatedBy: { required: true },
};
const columnsOf = (cols: Col[]): LogColumn[] => cols.map(({ key, label, w }) => ({ key, label, type: "text", width: Math.round(w * 4.5), ...MORE[key] }));

type Line = Record<string, string>;
/** His eleven months on file, 01.04.2025 to 01.02.2026. */
const MONTHS = ["2025-04-01", "2025-05-01", "2025-06-01", "2025-07-01", "2025-08-01", "2025-09-01", "2025-10-01", "2025-11-01", "2025-12-01", "2026-01-01", "2026-02-01"];
const NA = "NA";
const BY = "Kapila Barad";

// (from May 2025 his description and authority boxes are empty: no new requirement that month)
const LEGAL_LINES: Line[] = MONTHS.map((updatedOn, i) =>
  i === 0
    ? {
        updatedOn,
        description: "These regulations may be called the Food Safety and Standards (Packaging) First Amendment Regulations, 2025",
        authority: "FSSAI",
        publishedOn: "28.03.2025",
        country: "India",
        source: "FSSAI",
        requirements: "NA as this requirements is for rPET granules / resins",
        applicable: "No",
        responsibility: NA,
        implementedOn: NA,
        reference: NA,
        updatedBy: BY,
      }
    : { updatedOn, description: "", authority: "", publishedOn: NA, country: NA, source: NA, requirements: NA, applicable: NA, responsibility: NA, implementedOn: NA, reference: NA, updatedBy: BY }
);

const PARTICIPATE_LINES: Line[] = MONTHS.map((reviewedOn) => ({
  reviewedOn,
  protocol: "No position statement related to Packaging issued by BRCGS",
  requirements: NA,
  applicable: NA,
  responsibility: NA,
  implementedOn: NA,
  reference: NA,
  updatedBy: BY,
}));

const LEGAL_FILE = "F-SYS-18-List of applicable Product safety Legal requirements_01.02.2026.xls";
const PARTICIPATE_FILE = "F-SYS-19-Monthly Review of BRCGS Participate Protocol_01.02.2026.xls";

export const SYS_LAYOUTS_490: Record<string, LogSheetLayout> = {
  [LEGAL_REQUIREMENTS_ID]: {
    documentId: LEGAL_REQUIREMENTS_ID,
    paper: "landscape",
    paperTitle: "LIST OF APPLICABLE PRODUCT SAFETY LEGAL REQUIREMENTS - TO BE REVIEWED MONTHLY",
    headingsAsPrinted: true,
    headerFields: [],
    columns: columnsOf(LEGAL),
    rowMode: { kind: "free", minRows: 1, typicalRows: 1 },
    specimenRows: LEGAL_LINES,
    originalPages: [{ src: "/source/fsys18-legal-requirements-2026-02.jpg", caption: "F-SYS-18 (00/01.04.2025) - List of Applicable Product Safety Legal Requirements, April 2025 to February 2026, as supplied" }],
    specimenSource: `${LEGAL_FILE}, the plant's own entries`,
  },
  [BRCGS_PARTICIPATE_ID]: {
    documentId: BRCGS_PARTICIPATE_ID,
    paper: "landscape",
    paperTitle: "MONTHLY REVIEW OF BRCGS PARTICIPATE",
    headingsAsPrinted: true,
    headerFields: [],
    columns: columnsOf(PARTICIPATE),
    rowMode: { kind: "free", minRows: 1, typicalRows: 1 },
    specimenRows: PARTICIPATE_LINES,
    originalPages: [{ src: "/source/fsys19-brcgs-participate-2026-02.jpg", caption: "F/SYS/19 (00/01.04.2025) - Monthly Review of BRCGS Participate, April 2025 to February 2026, as supplied" }],
    specimenSource: `${PARTICIPATE_FILE}, the plant's own entries`,
  },
};

/** His two filled sheets, put on file as they are (data/qcSuppliedOnFile.ts), open for the PSTL to go on with. */
export const SYS_PAPERS_ON_FILE: QcPaperOnFile[] = [
  { key: "sys18-2025-04", documentId: LEGAL_REQUIREMENTS_ID, date: "2025-04-01", file: LEGAL_FILE, lines: LEGAL_LINES, note: "April 2025 to February 2026.", forWhom: "the PSTL", requirement: "§490" },
  { key: "sys19-2025-04", documentId: BRCGS_PARTICIPATE_ID, date: "2025-04-01", file: PARTICIPATE_FILE, lines: PARTICIPATE_LINES, note: "April 2025 to February 2026.", forWhom: "the PSTL", requirement: "§490" },
];
