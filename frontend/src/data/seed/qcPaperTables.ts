// THE QC PAPERS THAT ARE ONE WORD TABLE FROM TOP TO FOOT (REQUIREMENTS §117, round 2 of 20-Oct-2026).
//
// The owner, 17-Oct-2026: "reproduce the same layout, not a redesign"; 20-Oct-2026: "make sure each and every part
// should be editable and same and when user click on print button ... it should download the same document which i have
// uploaded". F/QC/06 and F/QC/07, the certificates of analysis for labels and for shrink sleeves, are ONE portrait page:
// a single Word table whose rows each draw their own cells - the letterhead with the logo, the title, the order and party
// lines, LABEL STOCK / SLEEVE FILM, PRINTING, COATING, FINISHING, TOLERANCE, the notes, the system line and the
// corporate office strip. DCRS printed them as a web form over three landscape pages.
//
// Each paper here is drawn as its rows, in the paper's millimetres, read off the owner's PDF by tests/qc_visual (the rules
// and the words, measured: scratchpad bands.py). components/records/PaperTableSheet.tsx draws them; every box of the
// record stays a box (the same binding, the same name, the same check against the TOLERANCE), every printed word is the
// paper's, and the header's own words (the company, the title, the number) are typed over in place as on any sheet.
//
// A row:   h   its height (mm).
// A cell:  w   its width (mm); the cells of a row add up to the table's width.
//          t   printed words ("\n" breaks a line), or lab: the words of the record's box `lab` (its printed label);
//              {companyName} and {title} in the words are the header's own, typed over where they stand.
//          box the record's box filling the cell; col + ln a cell of the record's grid (the column, the line).
//          b bold, a "c" centred, pt the size, f the face where it is not the paper's body face, x / y where the
//          words start (mm in from the cell's left, mm down to the top of the letters), lh the pitch of its lines.
//          open the edges the paper leaves without a rule ("r" right, "b" under); heavy the edges it rules heavier.
//          img a picture of the paper's own (the logo, the corporate office strip), placed in the cell (mm).
//          sentence: the words around a box written inside the sentence (the retest date), centred as printed.
//          edges (a paper whose rules are its cells' own, rules: "cells"): the edges the cell rules, of "ltrb"; all four
//          where it says nothing, none for "" (F/QC/25's lines above and below its two tables).
//          u underlined; caps in capitals (the company's name where the paper prints it so); rs the lines a cell spans
//          down, the cells it covers on the lines under it standing as skip (F/QC/17's Status and Calibration performed by).

import { HR_PAPER_TABLES } from "./hrPaperTables";
import { PRD_SLEEVE_PAPERS } from "./prdSleevePapers";
import { DRIVE_PAPERS_332 } from "./drivePapers332";
import { POUCH_10AB_PAPERS } from "./prdPouch10ab";

// F/PRD/11, A MONTH ON TWO PAGES (the owner, 02-Dec-2026, §417: filled like the other blade sheets, which print the 1st-15th
// and the 16th-end, §263): its lines set closer, 4.6 mm and 10 pt, so a page holds the 32 lines of sixteen days.
const SURGICAL = DRIVE_PAPERS_332["prd-surgical-blade"];
const DRIVE_PAPERS: Record<string, PaperTable> = {
  ...DRIVE_PAPERS_332,
  ...POUCH_10AB_PAPERS,
  ...(SURGICAL?.lines ? { "prd-surgical-blade": { ...SURGICAL, lines: { ...SURGICAL.lines, h: 4.6, cells: SURGICAL.lines.cells.map((c) => ({ ...c, pt: 10 })) } } } : {}),
};
import { QC_PORTABLE_ITEMS_ID, QC_PORTABLE_ITEMS_PAPER } from "./qcPortableItems341";
import { QC_CURING_TIME_ID, QC_CURING_TIME_PAPER } from "./qcCuringTime410";
import { SYS_PAPERS_490 } from "./sysMonthlyRegisters490";
import { formatEditFor } from "../formatEdits";
import { SYS_PAPER_TABLES } from "./sysPaperTables";
import { AUDIT_PLAN_PAPER } from "./sysAuditPlanPaper";
import { MNT_PAPER_TABLES } from "./mntPaperTables";
import { MKT_PAPER_TABLES } from "./mktPaperTables";
import { PRD_PAPERS_350 } from "./prdPapers350";
import { pageDesignFor } from "../../../../indexing/pageLayout";
import { LAMINATION_QC_PAPERS_350 } from "./laminationQcPapers350";
import { SYS_PAPERS_352 } from "./sysPapers352";
import { PUR_PAPERS_353 } from "./purPapers353";
import { STR_PAPERS_353 } from "./strPapers353";
import { QC_PAPERS_370 } from "./qcPapers370";
import { CALIBRATION_MASTER_LIST_NOTE } from "./qcRegisterLayouts";
import { SYS_PAPERS_354 } from "./sysPapers354";
import { DISP_PAPERS_355 } from "./dispPapers355";
import { MKT_PAPERS_355 } from "./mktPapers355";
import { HR_PAPERS_357 } from "./hrPapers357";

/** One answer of a choice the paper sets across its cells or inside a cell: a scale's 7 to 1, Yes / No, a tick box (§275). */
export interface PaperPick {
  /** The record's box, or the column of its grid (on the cell's line, or on `ln`). */
  box?: string;
  col?: string;
  ln?: number;
  /** What the record holds for this answer, and what it holds when the answer is taken off (nothing, or "No" for a tick box). */
  value: string;
  off?: string;
  /** The paper's own words for it; a tick box has none. */
  word: string;
  /** "check": a tick box beside the answer's own words (the HR forms' Yes / No, the owner, 22-Nov-2026). */
  mark: "ring" | "tick" | "check";
  /** One of several answers that may all hold: the record's box keeps a list, "A, B, C" (F/HR/19's Location Guide). */
  many?: true;
  /** The tick box after the words, at the cell's left: "Yes □" as F/MKT/01 prints it (§322). */
  after?: true;
}

const listWord = (s: string): string => s.toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const listOf = (held: unknown): string[] => String(held ?? "").split(",").map((w) => w.trim()).filter(Boolean);
/** The box's list holds this answer. */
export const listHolds = (held: unknown, value: string): boolean => listOf(held).some((w) => listWord(w) === listWord(value));
/** The box's list with this answer put in, or taken out where it is there. */
export function listToggled(held: unknown, value: string): string {
  const list = listOf(held);
  return (listHolds(held, value) ? list.filter((w) => listWord(w) !== listWord(value)) : [...list, value]).join(", ");
}

export interface PaperCell {
  w: number;
  t?: string;
  lab?: string;
  box?: string;
  col?: string;
  ln?: number;
  b?: true;
  /** Centred, at the right, or justified across the cell (a procedure set so: its lines run to both edges); "jj" its last
   * line too, where the paper's runs to both edges as well (F/QC/13's procedure). */
  a?: "c" | "r" | "j" | "jj";
  pt?: number;
  f?: "arial" | "times" | "gothic";
  x?: number;
  y?: number;
  lh?: number;
  open?: "r" | "b" | "rb";
  heavy?: "b" | "r" | "rb";
  img?: { src: string; x: number; y: number; w: number; h: number; alt: string };
  /**
   * The words around a box written inside the sentence, centred as printed. before "@key": the box's own printed label
   * ("Date :"); space: the spaces either side of the box (one where it says nothing; none for a name in brackets);
   * pw: the print shows the box's words, which wrap as the paper's do (a long name over two lines), the box being the
   * screen's; copy: the box's words written again, the box itself typed where the paper prints it first (F-QC-14 prints
   * the inspectors' names and the FG code in each of its tables). The cell's own words (t, lab) stand on the line above.
   */
  sentence?: { before: string; box: string; after: string; boxWidth: number; space?: number; pw?: true; copy?: true };
  /** A box whose words run on to a second line in the cell (a remark): a box of several lines. */
  lines?: true;
  /** Bulleted lines, the bullet drawn where the paper draws its bullet picture (mm in from the cell's left). */
  bullets?: number;
  /** The drop-down's arrow shown on the screen, where a company paper otherwise hides it (§419); never printed. */
  arrow?: true;
  /** Centred words standing this far right of the cell's middle (mm; negative: to the left), where Word set them so. */
  cx?: number;
  /**
   * Lines each in its own face and size, each where the paper prints it (y: mm down to the top of its letters; x: mm in
   * from the cell's left, where the cell is not centred): the letterhead. wrap: the line runs on to a second where it is
   * longer than the cell (the company's name in F/QC/25's narrow cell); caps: in capitals.
   */
  at?: { t: string; y: number; x?: number; pt?: number; f?: "arial" | "times" | "gothic"; b?: true; u?: true; wrap?: true; caps?: true }[];
  edges?: string;
  u?: true;
  caps?: true;
  rs?: number;
  skip?: true;
  /**
   * One box for the whole table (F/SYS/06's Audit Date, §393): rows put in under it take no box of their own here - the cell
   * runs down over them instead (engine/paperRows.ts).
   */
  once?: true;
  /** What is written in the box starts at the cell's top, at its y, as the paper's own words there do (F/SYS/05's departments, §400). */
  fromTop?: true;
  /** The cell's printed words go with it into a row put in under it (F/SYS/05's "Plan" and "Actual", §396). */
  keep?: true;
  /** A register's line number: on every ruled line ("all", the paper prints them) or on the record's lines only ("rows"). */
  num?: "all" | "rows";
  /** The line number as the paper writes it: "1." (F/SYS/04's objectives) or "01" (F/SYS/04-A's participants), §325. */
  numFmt?: "dot" | "pad2";
  /** Its row grows to the words its box or column holds, on the screen and in print (F/SYS/04's discussions, §325). */
  grow?: true;
  /** The words from this letter to that one printed bold, the rest plain, as Word sets a heading's bold words (§325). */
  bs?: [number, number];
  /** Those bold words underlined too, where the paper underlines them (F/MNT/05's "Hygiene clearance: -", §351). */
  bsu?: true;
  /** A cell the paper shades (F/QC/08's and F/QC/16's number box): its grey. */
  bg?: string;
  /** Its words in the middle of its height, as a spreadsheet's heading sets them (each line lh apart). */
  vm?: true;
  /** Centred words kept this far (mm) from either side of the cell, where the paper wraps them sooner (F/QC/17's Status). */
  pad?: number;
  /** The width (mm) its words wrap at, where the paper breaks a line sooner than its cell would (F-QC-40.B's recommendation). */
  ww?: number;
  /** The lines of its words the paper underlines, 0 the first (F-QC-14's specification under each check's name). */
  ul?: number[];
  /** A box the print shows as its words, which wrap and stand where the paper's do (F-QC-14's Conclusions); the box is the screen's. */
  pw?: true;
  /** Its words stand on its middle, free to run over its edges as a spreadsheet's do, the row keeping the paper's height. */
  ov?: true;
  /** The words of a row of a table of boxes the record keeps its own rows in (engine/boxRows.ts, §246): the row's box, its table. */
  rowKey?: string;
  rowTable?: string;
  /** The record's boxes standing inside the paper's words (mm from the cell's corner): "Name: ____" (§275). */
  over?: { box?: string; col?: string; ln?: number; x: number; y: number; w: number; h: number; lines?: true; pick?: PaperPick[]; /** The paper's writing line under the box, mm long. */ rule?: number }[];
  /** The answers this cell holds (§275). */
  pick?: PaperPick[];
  /** The second line of words begun on the row above: it stays at the top of its cell on a fitted paper (§286). */
  top?: true;
  /** The place of the same words on the paper's first page (a heading printed again on each page): typed over once (§275). */
  pl?: string;
  /** Its place on the issued page, kept however Indexing rearranges the page (indexing/pageLayout.ts, §412). */
  pk?: string;
  /** The cell's shade where its line holds something in it, and only then (F/HR/03's points). */
  bgIf?: string;
  /** A figure the paper works out from a column of the line: that column's figure times this (F/HR/21's two working columns). */
  calc?: { of: string; times: number };
  /**
   * A chart of the format's (LogSheetLayout.charts[n]) drawn from the record's own figures where the paper draws it, mm in
   * from the cell's corner; title: false where the paper prints the chart's title in a row of its own (F/MKT/04, §372).
   */
  chart?: { n: number; x: number; y: number; w: number; h: number; title?: false };
}

export interface PaperRow {
  h: number;
  cells: PaperCell[];
  /** Its place on the issued page, kept however Indexing rearranges the page (indexing/pageLayout.ts, §412). */
  rk?: string;
  /** The grid's heading row (the page says so: data-pt-heading). */
  head?: true;
  /** The record's line this row draws, from 0 (F/QC/17's six readings; a register's lines are numbered so by themselves). */
  line?: number;
  /** The paper starts a new page at this row (§275). */
  pb?: true;
  /** The row a person may add under or take off, by its key (engine/paperRows.ts, §276). */
  rowKey?: string;
  /**
   * An empty strip that gives up the height of the rows put in above it, so what follows stays inside the page's frame
   * (F/SYS/05's space over Date and Approved by, §396; engine/paperRows.ts).
   */
  give?: true;
  /** A row that is the paper's own and never added under or taken off: no + or × beside it (F/SYS/05's heading, note and foot, §399). */
  stays?: true;
}

export interface PaperTable {
  /** The page as designed in Indexing, and when: drawn as it is set, its columns never fitted again (§412). */
  designed?: string;
  /** The page the paper is printed on, and where the table's top-left corner stands on it (mm from the page's edges). */
  page: "portrait" | "landscape";
  left: number;
  top: number;
  /** The paper's body face and size (pt). */
  font: "calibri" | "arial" | "times" | "gothic";
  pt: number;
  /** The rows of the header block (the letterhead and the title), of the body, and of the foot (printed at the end). */
  head: PaperRow[];
  body: PaperRow[];
  foot: PaperRow[];
  /** The paper prints no format number, revision or page: they are shown on the screen to be typed over, never printed. */
  numberOffPaper?: true;
  /**
   * PRINTED TO FILL THE A4 PAGE (the owner, 30-10-26, F/QC/17: "this print preview ... should come in A4 size paper that we
   * normally consider"): its paper is a smaller print area (the owner's Excel sheet), so printed it stands at A4_MARGIN_MM
   * from the page's left and top edges and every millimetre and point of it is drawn bigger, its width the page's less
   * that margin each side (paperTablePrint). On the screen it is drawn as it is.
   */
  fillA4?: true;
  /** Printed to fill A4, its foot kept 10 mm clear of the page's edge however many rows are added (F/QC/17, §278). */
  clearFoot?: true;
  /** Each cell rules its own edges (PaperCell.edges), where the paper has lines and words outside its tables (F/QC/25). */
  rules?: "cells";
  /**
   * A register's ruled lines, after the body's rows: each a row of `cells` (their col, no ln), as many as the paper rules
   * (count) or as the record holds where it holds more. The record's lines are its boxes; the paper's other lines print
   * blank (never stored) and are not drawn on the screen, where Add Row adds a line.
   */
  lines?: {
    h: number;
    count: number;
    /** Only the lines the record holds are drawn: a month's sheet of 28, 29, 30 or 31 days (F-QC-40.A, B, C; §421). */
    exact?: true;
    cells: PaperCell[];
    /** Every page is the whole sheet again, its lines ruled to the foot: the head, then `count` lines (F/PRD/21, §415). */
    fullPages?: true;
    /** Blocks of lines side by side (F-QC-30's two tables), `gap` mm apart: the record's lines fill the first, then the next. */
    blocks?: number;
    gap?: number;
  };
  /** The table's outer edges ruled heavier than its cells' (F/QC/16's frame). */
  frame?: "heavy";
  /**
   * Every printed word of the paper is the record's to type over where it stands (the HR formats, REQUIREMENTS §275): the
   * company, the title, the format's number, each label and heading, kept on the record by their place on the paper.
   */
  ownWords?: true;
  /** Its columns were measured from what they hold so that every letter reads (engine/paperReadable.ts, §282). */
  readFit?: true;
  /**
   * Its columns and sizes are the owner's settled ones and are never measured again from what they hold (§282 does not refit
   * it): F/PUR/03's list, whose nineteen columns he had fixed and its supplier names kept on one line (§309, §353).
   */
  fixedColumns?: true;
  /** The frame the paper's page draws round it (a Word page border), mm: how far it stands left of and above the paper's corner, its width and height. */
  pageFrame?: { l: number; t: number; w: number; h: number; double?: true };
  /** The paper runs over several pages: fitted to the page's width alone, never squeezed onto one (§275). */
  flows?: true;
  /** Millimetres of the page held back when the paper is fitted to its height: many ruled lines print a little taller than drawn (F/SYS/14, §407). */
  fitSlack?: number;
  /** Fitted to its page with its growing boxes as tall as the record's words make them, so a long one stays on the page (F/SYS/14, §408). */
  fitGrown?: true;
  /** Boxes and columns of the format the paper prints no place for (its own words stand there): kept on the record, not drawn. */
  offPaper?: string[];
}

const W = 193.4;
const LOGO = "brand/gpp-paper-logo.png";
const OFFICE = "brand/gpp-corporate-office.png";

/** A printed label, 3.22 mm in from its cell's left as the certificates set their first column. */
const label = (w: number, key: string, y: number, more: Partial<PaperCell> = {}): PaperCell => ({ w, lab: key, x: 3.22, y, ...more });
const words = (w: number, t: string, y: number, more: Partial<PaperCell> = {}): PaperCell => ({ w, t, x: 3.22, y, ...more });
const box = (w: number, key: string, more: Partial<PaperCell> = {}): PaperCell => ({ w, box: key, ...more });
const centred = (w: number, t: string, y: number, more: Partial<PaperCell> = {}): PaperCell => ({ w, t, a: "c", y, ...more });
// The certificates centre their block headings 3.9 mm left of the table's middle (LABEL STOCK, PRINTING ... at 103.4 mm).
const band = (h: number, t: string, y: number): PaperRow => ({ h, cells: [{ w: W, t, b: true, a: "c", pt: 12.48, y, cx: -3.9 }] });
const blank = (w: number): PaperCell => ({ w, t: "" });

/** The ten colours' columns under PRINTING, as the certificates rule them. */
const COLOUR_WIDTHS = [14.8, 15.9, 14.6, 15.7, 15.7, 16.7, 14.9, 14.8, 14.8, 14.2];
const colourRow = (h: number, labelText: string, y: number, col: string, printed = false): PaperRow => ({
  h,
  cells: [words(41.3, labelText, y), ...COLOUR_WIDTHS.map((w, ln): PaperCell => ({ w, col, ln, a: "c", ...(printed ? { y } : {}) }))],
});

/** The letterhead and the title, the same on both certificates: the logo at the left, the company and its three lines at the right. */
const coaHead = (title: string): PaperRow[] => [
  {
    h: 23.78,
    cells: [
      { w: 59.8, t: "", open: "r", heavy: "b", img: { src: LOGO, x: 1.12, y: 0.62, w: 58.9, h: 21.6, alt: "Gujarat Print Pack Publications Pvt Ltd" } },
      {
        w: 133.6,
        a: "c",
        heavy: "b",
        at: [
          { t: "{companyName}", y: 1.68, pt: 14.52, f: "arial", b: true },
          { t: "@underCompany:0", y: 9.31, pt: 9 },
          { t: "@underCompany:1", y: 13.2, pt: 9 },
          { t: "@underCompany:2", y: 17.1, pt: 9 },
        ],
      },
    ],
  },
  { h: 7.69, cells: [{ w: W, t: "{title}", b: true, a: "c", pt: 14.52, y: 1.6, heavy: "b" }] },
];

/** The system line and the corporate office strip at the foot of both certificates. */
const coaFoot = (systemH: number, officeH: number, officeY: number, officeImgH: number): PaperRow[] => [
  { h: systemH, cells: [{ w: W, lab: "@notesAtFoot:0", b: true, a: "c", y: 0.88, heavy: "b" }] },
  { h: officeH, cells: [{ w: W, t: "", img: { src: OFFICE, x: 1.52, y: officeY, w: 163.4, h: officeImgH, alt: "Corporate Office : 201, Harsh Avenue, Navjivan Press Road, Nr. Income Tax Under Pass, Ashram Road, Ahmedabad-380 014. Gujarat, INDIA. Phone : +91 79 27545314. FAX : +91 79 27545914 E-mail : marketing@gujprintpack.com" } }] },
];

/** The TOLERANCE table's three rows, its words the layout's printed table (TOLERANCE); `shift` the centred words Word set off the middle of their cells (row, column, mm). */
const toleranceRows = (widths: number[], heights: [number, number, number], ys: [number, number, number], shift: [number, number, number][] = []): PaperRow[] =>
  heights.map((h, r) => ({
    h,
    cells: widths.map((w, c): PaperCell => {
      const cx = shift.find(([sr, sc]) => (sr < 0 || sr === r) && sc === c)?.[2];
      return { w, lab: `@table:TOLERANCE:${r - 1}:${c}`, a: "c", y: ys[r], ...(r > 0 && c === 0 ? { b: true as const } : {}), ...(cx !== undefined ? { cx } : {}) };
    }),
  }));

// ---------------------------------------------------------------------------
// F/QC/06 — Certificate of Analysis [COA] For Label ("F-QC-06_Certificate of analysis (COA)-Label (2).pdf")

const COA_LABEL: PaperTable = {
  page: "portrait",
  left: 10.58,
  top: 4.48,
  font: "calibri",
  pt: 9.48,
  numberOffPaper: true,
  head: coaHead("Certificate of Analysis [COA] For Label"),
  body: [
    {
      h: 5.84,
      cells: [
        label(36.3, "productionOrderNo", 1.38, { x: 1.72, b: true, open: "r" }),
        box(41.2, "productionOrderNo", { x: 1.72, b: true, open: "r" }),
        label(19.5, "deliveryNo", 1.43, { x: 1.72, b: true, open: "r" }),
        box(48.4, "deliveryNo", { x: 1.72, b: true, open: "r" }),
        label(18.6, "coaDate", 1.43, { x: 1.72, b: true, open: "r" }),
        box(29.4, "coaDate", { x: 1.72, b: true }),
      ],
    },
    { h: 5.66, cells: [label(42.6, "clientName", 0.96), box(150.8, "clientName", { x: 2.42 })] },
    {
      h: 6.42,
      cells: [
        label(42.6, "gp3Code", 1.02),
        box(23.8, "gp3Code", { x: 2.42 }),
        label(28.9, "clientItemCode1", 1.02, { x: 1.05 }),
        box(33.1, "clientItemCode1", { x: 0.8 }),
        label(30.0, "clientItemCode2", 1.02, { x: 1.35 }),
        box(35.0, "clientItemCode2", { x: 1.57 }),
      ],
    },
    { h: 6.12, cells: [label(42.6, "productName", 0.82), box(150.8, "productName", { x: 2.42 })] },
    { h: 6.35, cells: [words(42.6, "Specified Size", 0.92), centred(29.8, "Length(mm)", 0.92), centred(25.9, "Width(mm)", 0.92), blank(95.1)] },
    { h: 5.34, cells: [words(42.6, "Client's Specified Size", 0.71), box(29.8, "specifiedLength", { a: "c" }), box(25.9, "specifiedWidth", { a: "c" }), blank(95.1)] },
    { h: 5.77, cells: [words(42.6, "Tested Size", 0.96), box(29.8, "testedLength", { a: "c" }), box(25.9, "testedWidth", { a: "c" }), blank(95.1)] },
    band(5.65, "LABEL STOCK", 0.92),
    { h: 5.43, cells: [words(42.6, "Material", 1.1, { b: true }), centred(49.9, "Face Material", 1.1, { b: true }), centred(46.5, "Adhesive", 1.1, { b: true }), centred(54.4, "Release Liner", 1.1, { b: true })] },
    { h: 5.43, cells: [words(42.6, "Required", 1.22), box(49.9, "faceMaterialRequired", { a: "c" }), box(46.5, "adhesiveRequired", { a: "c" }), box(54.4, "releaseLinerRequired", { a: "c" })] },
    { h: 5.01, cells: [words(42.6, "Tested", 0.87), box(49.9, "faceMaterialTested", { a: "c" }), box(46.5, "adhesiveTested", { a: "c" }), box(54.4, "releaseLinerTested", { a: "c" })] },
    { h: 5.36, cells: [words(42.6, "Type Required", 1.03), box(49.9, "faceMaterialTypeRequired", { a: "c" }), box(46.5, "adhesiveTypeRequired", { a: "c" }), box(54.4, "releaseLinerTypeRequired", { a: "c" })] },
    { h: 5.44, cells: [words(42.6, "Observed", 1.09), box(49.9, "faceMaterialObserved", { a: "c" }), box(46.5, "adhesiveObserved", { a: "c" }), box(54.4, "releaseLinerObserved", { a: "c" })] },
    band(6.91, "PRINTING", 2.05),
    colourRow(6.07, "No. of Colors", 0.72, "colorNo", true),
    colourRow(6.7, "Given By Client", 1.29, "givenByClient"),
    colourRow(6.49, "Color Shade Verified", 1.37, "colorShadeVerified"),
    {
      h: 7.01,
      cells: [label(41.3, "shadeMatchGrade", 1.74), box(14.8, "shadeMatchGrade", { a: "c" }), label(30.5, "remarksForShade", 1.74, { x: 1.23, b: true }), box(106.8, "remarksForShade", { x: 2.27 })],
    },
    {
      h: 10.1,
      cells: [
        words(76.1, "Text    Matter Verification With Specified Art Work", 1.67),
        box(13.0, "textMatterVerification", { a: "c" }),
        label(45.5, "remarksForTextVerification", 1.67, { x: 1.41, b: true }),
        box(58.8, "remarksForTextVerification", { x: 1.4, lines: true }),
      ],
    },
    { h: 6.14, cells: [label(36.4, "barCodeGrade", 1.31), box(30.0, "barCodeGrade", { a: "c" }), label(31.9, "barCodeRemarks", 1.31, { x: 1.45 }), box(95.1, "barCodeRemarks", { x: 1.53 })] },
    band(7.55, "COATING", 1.53),
    {
      h: 6.39,
      cells: [
        label(25.3, "coatingDone", 1.42, { open: "r" }),
        box(46.4, "coatingDone", { x: 1.5 }),
        centred(16.5, "Aqueous", 1.42),
        centred(13.9, "U.V", 1.42),
        centred(17.8, "Lamination", 1.42),
        centred(25.5, "Achieved Gloss", 1.42),
        centred(48.0, "Scuff Test", 1.42),
      ],
    },
    {
      h: 6.63,
      cells: [
        words(71.7, "Minimum Gloss Required at 60{ring}", 1.81),
        box(16.5, "minGlossAqueous", { a: "c" }),
        box(13.9, "minGlossUv", { a: "c" }),
        box(17.8, "minGlossLamination", { a: "c" }),
        box(25.5, "achievedGloss", { a: "c" }),
        box(48.0, "scuffTest", { x: 1.5 }),
      ],
    },
    band(6.79, "FINISHING", 1.28),
    { h: 6.23, cells: [label(45.0, "finishingQualityGrade", 1.17), box(17.0, "finishingQualityGrade", { a: "c" }), label(26.2, "dieCuttingType", 1.17, { x: 1.3 }), box(105.2, "dieCuttingType", { x: 1.6 })] },
    { h: 5.48, cells: [label(45.0, "dieCutting", 1.25, { x: 11.62 }), box(43.2, "dieCutting", { x: 2.08 }), label(31.2, "rewindingQuality", 1.25, { x: 1.62 }), box(74.0, "rewindingQuality", { x: 4.47 })] },
    { h: 6.28, cells: [label(45.0, "emboss", 1.44, { x: 11.62 }), box(43.2, "emboss", { x: 2.08 }), label(31.2, "packingQuality", 1.44, { x: 1.62 }), box(74.0, "packingQuality", { x: 4.47 })] },
    { h: 5.64, cells: [label(45.0, "foilStamping", 1.18, { x: 11.62 }), box(43.2, "foilStamping", { x: 2.08 }), label(31.2, "slittingQuality", 1.18, { x: 1.62 }), box(74.0, "slittingQuality", { x: 4.47 })] },
    { h: 6.02, cells: [label(59.0, "remarksForFinishingQuality", 1.3), box(134.4, "remarksForFinishingQuality", { x: 2.45 })] },
    { h: 5.27, cells: [label(59.0, "finalInspection", 1.12), box(134.4, "finalInspection", { x: 2.45 })] },
    { h: 5.95, cells: [label(59.0, "overAllQualityRemarks", 1.61), box(134.4, "overAllQualityRemarks", { x: 2.45 })] },
    band(6.12, "TOLERANCE", 1.13),
    ...toleranceRows([29.6, 31.8, 31.8, 33.1, 34.9, 32.2], [6.01, 5.58, 6.49], [1.31, 1.1, 0.68]),
    { h: 12.13, cells: [{ w: W, lab: "@printedAbove:retestOn", x: 10.92, y: 2.24, lh: 5.67, bullets: 3.2 }] },
    {
      h: 4.77,
      cells: [{ w: W, sentence: { before: "This material should be retested on", box: "retestOn", after: "before usage.", boxWidth: 18 }, b: true, a: "c", f: "arial", y: 0.99, heavy: "b" }],
    },
  ],
  foot: coaFoot(9.86, 12.63, 0.92, 10.6),
};

// ---------------------------------------------------------------------------
// F/QC/07 — Certificate of Analysis [COA] For Shrink Sleeves ("F-QC-07_Certificate of analysis (COA)-Sleeve.pdf")

const COA_SLEEVE: PaperTable = {
  page: "portrait",
  left: 10.58,
  top: 4.48,
  font: "calibri",
  pt: 9.48,
  numberOffPaper: true,
  head: coaHead("Certificate of Analysis [COA] For Shrink Sleeves"),
  body: [
    {
      h: 5.84,
      cells: [
        label(43.2, "productionOrderNo", 1.43, { x: 1.72, b: true, open: "r" }),
        box(42.0, "productionOrderNo", { x: 1.72, b: true, open: "r" }),
        label(19.4, "deliveryNo", 1.43, { x: 1.72, b: true, open: "r" }),
        box(43.8, "deliveryNo", { x: 1.72, b: true, open: "r" }),
        label(18.6, "coaDate", 1.43, { x: 1.72, b: true, open: "r" }),
        box(26.4, "coaDate", { x: 1.72, b: true }),
      ],
    },
    { h: 5.66, cells: [label(42.6, "clientName", 0.96), box(150.8, "clientName", { x: 2.72 })] },
    {
      h: 6.42,
      cells: [
        label(42.6, "gp3Code", 1.02),
        box(23.8, "gp3Code", { x: 2.12 }),
        label(28.9, "clientItemCode1", 1.02, { x: 1.05 }),
        box(33.1, "clientItemCode1", { x: 0.8 }),
        label(30.0, "clientItemCode2", 1.02, { x: 1.35 }),
        box(35.0, "clientItemCode2", { x: 1.57 }),
      ],
    },
    { h: 6.12, cells: [label(42.6, "productName", 0.82), box(150.8, "productName", { x: 2.72 })] },
    { h: 6.35, cells: [words(42.6, "Specified Size", 0.92), centred(29.8, "Cut Length(mm)", 0.92), centred(29.0, "Open Width(mm)", 0.92), blank(92.0)] },
    { h: 5.34, cells: [words(42.6, "Client's Specified Size", 0.71), box(29.8, "specifiedCutLength", { a: "c" }), box(29.0, "specifiedOpenWidth", { a: "c" }), blank(92.0)] },
    { h: 5.77, cells: [words(42.6, "Tested Size", 0.96), box(29.8, "testedCutLength", { a: "c" }), box(29.0, "testedOpenWidth", { a: "c" }), blank(92.0)] },
    band(7.06, "SLEEVE FILM", 1.34),
    { h: 6.49, cells: [words(42.6, "Material", 1.08, { b: true }), centred(37.2, "Thickness(Microns)", 1.08, { b: true }), centred(39.5, "Shrinkage Ratio (%)", 1.08, { b: true }), centred(74.1, "Type", 1.08, { b: true })] },
    { h: 4.94, cells: [words(42.6, "Required", 1.17), box(37.2, "thicknessRequired", { a: "c" }), box(39.5, "shrinkageRatioRequired", { a: "c" }), box(74.1, "typeRequired", { x: 2.21 })] },
    { h: 5.01, cells: [words(42.6, "Tested", 0.67), box(37.2, "thicknessTested", { a: "c" }), box(39.5, "shrinkageRatioTested", { a: "c" }), box(74.1, "typeTested", { x: 2.21 })] },
    band(7.39, "PRINTING", 1.81),
    colourRow(6.21, "No. of Colors", 0.89, "colorNo", true),
    colourRow(6.7, "Given By Client", 1.28, "givenByClient"),
    colourRow(6.49, "Color Shade Verified", 1.35, "colorShadeVerified"),
    {
      h: 7.0,
      cells: [label(41.3, "shadeMatchGrade", 1.72), box(14.8, "shadeMatchGrade", { a: "c" }), label(30.5, "remarksForShade", 1.72, { x: 1.23, b: true }), box(106.8, "remarksForShade", { x: 2.57 })],
    },
    {
      h: 6.23,
      cells: [words(41.3, "Text    Matter Verification", 1.83), box(14.8, "textMatterVerification", { a: "c" }), label(46.0, "remarksForTextVerification", 1.83, { x: 1.23, b: true }), box(91.3, "remarksForTextVerification", { x: 2.95 })],
    },
    { h: 6.14, cells: [label(36.4, "barCodeGrade", 1.28), box(30.0, "barCodeGrade", { a: "c" }), label(31.9, "barCodeRemarks", 1.28, { x: 1.45 }), box(95.1, "barCodeRemarks", { x: 1.53 })] },
    band(7.55, "COATING", 1.54),
    {
      h: 6.38,
      cells: [
        label(25.3, "coatingDone", 1.44, { open: "r" }),
        box(46.4, "coatingDone", { x: 1.5 }),
        centred(16.5, "Aqueous", 1.44),
        centred(13.9, "U.V", 1.44),
        centred(17.8, "Lamination", 1.44),
        centred(29.6, "Achieved Gloss", 1.44),
        centred(43.9, "Scuff Test", 1.44),
      ],
    },
    {
      h: 6.64,
      cells: [
        words(71.7, "Minimum Gloss Required at 60{ring}", 1.83),
        box(16.5, "aqueous", { a: "c" }),
        box(13.9, "uv", { a: "c" }),
        box(17.8, "lamination", { a: "c" }),
        box(29.6, "achievedGloss", { a: "c" }),
        box(43.9, "scuffTest", { x: 0.8 }),
      ],
    },
    band(6.79, "FINISHING", 1.3),
    { h: 6.22, cells: [label(45.0, "finishingQualityGrade", 1.19), box(17.0, "finishingQualityGrade", { a: "c" }), blank(131.4)] },
    { h: 5.49, cells: [label(45.0, "perforationQuality", 1.44, { x: 11.62 }), box(43.2, "perforationQuality", { x: 1.88 }), label(31.2, "rewindingQuality", 1.44, { x: 1.62 }), box(74.0, "rewindingQuality", { x: 3.17 })] },
    { h: 6.28, cells: [label(45.0, "holdingGlueQuality", 1.46, { x: 11.62 }), box(43.2, "holdingGlueQuality", { x: 1.88 }), label(31.2, "packingQuality", 1.46, { x: 1.62 }), box(74.0, "packingQuality", { x: 3.17 })] },
    { h: 5.64, cells: [label(45.0, "whiteOpacity", 1.14, { x: 11.62 }), box(43.2, "whiteOpacity", { x: 1.88 }), label(31.2, "slittingQuality", 1.14, { x: 1.62 }), box(74.0, "slittingQuality", { x: 3.17 })] },
    { h: 6.02, cells: [label(59.0, "remarksForFinishingQuality", 1.3), box(134.4, "remarksForFinishingQuality", { x: 2.75 })] },
    { h: 5.27, cells: [label(59.0, "finalInspection", 1.08), box(134.4, "finalInspection", { x: 2.75 })] },
    { h: 5.98, cells: [label(59.0, "overAllQualityRemarks", 1.66), box(134.4, "overAllQualityRemarks", { x: 2.75 })] },
    band(7.18, "TOLERANCE", 1.12),
    // The sleeve's first column is wider than the label's, its words where the label's stand; its Microns column right of the middle.
    ...toleranceRows([40.6, 38.5, 39.1, 36.7, 38.5], [6.21, 5.57, 6.49], [1.5, 1.09, 0.69], [[-1, 0, -5.1], [-1, 4, 1.6]]),
    { h: 12.14, cells: [{ w: W, lab: "@printedAbove:retestOn:0-1", x: 10.92, y: 2.24, lh: 5.67, bullets: 3.2, heavy: "b" }] },
    { h: 4.94, cells: [{ w: W, lab: "@printedAbove:retestOn:2", b: true, a: "c", f: "arial", y: 1.06, heavy: "b" }] },
    {
      h: 4.67,
      cells: [{ w: W, sentence: { before: "This material should be retested on", box: "retestOn", after: "before usage.", boxWidth: 18 }, b: true, a: "c", f: "arial", y: 1.16, heavy: "b" }],
    },
  ],
  foot: coaFoot(11.54, 16.86, 0.99, 15.5),
};

// ---------------------------------------------------------------------------
// F/QC/25 — Certificate of Analysis [COA] For CORRUGATED BOXES ("F-QC-25_COA Corrugated.pdf", a US Letter page drawn at its
// own millimetres on A4 portrait). One page in Times New Roman, bold but for the GSM sub-headings and the signatures: the
// letterhead's three cells (the maroon logo tile in the first, the company's name and its two lines beside it; the
// department; the document number), "CBA: CORRUGATED BOX ANALYSIS" at its right under it, the title underlined, "Date:"
// at the right, the grid of fourteen lines (line 7 heading GSM, BF and Grade of Paper, written on 7.1 to 7.3), and the
// signatures' words over the space they are signed in with the role under it. The paper rules only its two tables, so each
// cell rules its own edges (rules: "cells"). It prints no format number, revision or page (the screen's strip holds them).

const TILE = "brand/gpp-tile-logo.jpg";
/** F/QC/25's grid and the width of its page's content: 10.16 to 200.66 mm. */
const W25 = 190.5;
/** The grid's columns: Sr.No., the printed words, and the answers' 114.94 mm (on 7.1 to 7.3: Specified GSM, Tested GSM, BF, Grade of Paper). */
const SR = 15.87;
const WORDS = 59.69;
const ANSWER = 114.94;
const FOUR = [29.21, 28.58, 12.7, 44.45];
/** A printed line of the grid: its number and its words, bold, then the answer across or the four. */
const corrugatedLine = (ln: number, h: number, four = false): PaperRow => ({
  h,
  cells: [
    { w: SR, col: "srNo", ln, b: true, x: 1.94, y: 0.62 },
    { w: WORDS, col: "description", ln, b: true, x: 1.87, y: 0.62 },
    ...(four
      ? (["specifiedGsm", "testedGsm", "bf", "gradeOfPaper"] as const).map((col, i): PaperCell => ({ w: FOUR[i], col, ln, a: "c", y: 0.62 }))
      : [{ w: ANSWER, col: "observation", ln, x: 1.9, y: 0.62 }]),
  ],
});
const none = (w: number): PaperCell => ({ w, t: "", edges: "" });

const COA_CORRUGATED: PaperTable = {
  page: "portrait",
  left: 10.16,
  top: 20.4,
  font: "times",
  pt: 12,
  numberOffPaper: true,
  rules: "cells",
  head: [
    {
      h: 22.27,
      cells: [
        {
          w: 77.6,
          img: { src: TILE, x: 0.08, y: 0.13, w: 24.22, h: 22.06, alt: "Gujarat Print Pack Publications Pvt Ltd" },
          at: [
            // The company's name as the owner gives it (COMPANY.name, typed over here), in the paper's capitals, on two lines.
            { t: "{companyName}", y: 0.62, x: 24.84, b: true, wrap: true, caps: true },
            { t: "@table:Letterhead:0:0:1", y: 10.36, x: 27.44, b: true },
            { t: "@table:Letterhead:0:0:2", y: 15.23, x: 27.44, b: true },
          ],
          lh: 4.87,
        },
        { w: 42.71, lab: "@table:Letterhead:0:1", a: "c", b: true, y: 0.62, lh: 4.87 },
        {
          w: 67.9,
          at: [
            { t: "@table:Letterhead:0:2:0", y: 0.62, x: 4.03, b: true },
            { t: "@table:Letterhead:0:2:1", y: 5.49, x: 4.03, b: true },
            { t: "@table:Letterhead:0:2:2", y: 10.36, x: 4.03, b: true },
            { t: "@table:Letterhead:0:2:3", y: 15.23, x: 1.93, b: true },
          ],
          lh: 4.87,
        },
        none(2.29),
      ],
    },
    { h: 5, cells: [{ w: 188.21, lab: "@underCompany:0", a: "r", b: true, y: 0.62, edges: "" }, none(2.29)] },
    // (a line box shorter than the words', so the row keeps the paper's 9 mm with the words where the paper has them)
    { h: 9, cells: [{ w: 188.21, t: "{title}", a: "c", b: true, u: true, y: 5.36, lh: 3.5, edges: "" }, none(2.29)] },
    { h: 10.51, cells: [none(139.74), { w: 10.5, lab: "date", b: true, y: 6.09, edges: "" }, { w: 40.26, box: "date", y: 6.09, edges: "" }] },
  ],
  body: [
    {
      h: 5.04,
      cells: [
        { w: SR, lab: "@column:srNo", b: true, x: 1.94, y: 0.62 },
        { w: WORDS, t: "" },
        { w: 14.28, lab: "oid", b: true, x: 1.88, y: 0.62, edges: "ltb" },
        { w: 30.09, box: "oid", y: 0.62, edges: "rtb" },
        { w: 20.91, lab: "jobCode", b: true, x: 1.81, y: 0.62, edges: "ltb" },
        { w: 49.66, box: "jobCode", y: 0.62, edges: "rtb" },
      ],
    },
    ...[5.04, 5.04, 5.08, 5.03, 5.04, 5.04].map((h, ln) => corrugatedLine(ln, h)),
    // Line 7, Material Specification (14 pt): GSM over Specified GSM and Tested GSM, BF and Grade of Paper the line's height.
    {
      h: 5.04,
      cells: [
        { w: SR, col: "srNo", ln: 6, b: true, x: 1.94, y: 0.62, edges: "ltr" },
        { w: WORDS, col: "description", ln: 6, b: true, pt: 14.04, x: 1.87, y: 0.62, lh: 3.9, edges: "ltr" },
        { w: FOUR[0] + FOUR[1], lab: "@group:specifiedGsm", a: "c", b: true, y: 0.62 },
        { w: FOUR[2], lab: "@column:bf", a: "c", b: true, y: 0.62, edges: "ltr" },
        { w: FOUR[3], lab: "@column:gradeOfPaper", a: "c", b: true, y: 0.62, edges: "ltr" },
      ],
    },
    {
      h: 4.65,
      cells: [
        { w: SR, t: "", edges: "lrb" },
        { w: WORDS, t: "", edges: "lrb" },
        { w: FOUR[0], lab: "@column:specifiedGsm", a: "c", pt: 11.04, y: 0.55 },
        { w: FOUR[1], lab: "@column:testedGsm", a: "c", pt: 11.04, y: 0.55 },
        { w: FOUR[2], t: "", edges: "lrb" },
        { w: FOUR[3], t: "", edges: "lrb" },
      ],
    },
    ...[5.04, 5.04, 5.04].map((h, i) => corrugatedLine(7 + i, h, true)),
    ...[5.03, 5.08, 5.04, 5.04, 5.04, 5.03, 5.08].map((h, i) => corrugatedLine(10 + i, h)),
  ],
  foot: [
    { h: 19.36, cells: [none(W25)] },
    // "Testing By" over the space it is signed in and "(QA Inspector)" under it at the left; "Sign By" / "(QA Manager)" at the right.
    { h: 8, cells: [{ w: 89.84, lab: "testingBy", x: 4.14, y: 2.53, pt: 15.96, edges: "" }, { w: 100.66, lab: "signBy", x: 66.8, y: 2.53, pt: 15.96, edges: "" }] },
    { h: 5.5, cells: [{ w: 89.84, box: "testingBy", x: 4.14, edges: "" }, { w: 100.66, box: "signBy", x: 66.8, edges: "" }] },
    {
      h: 8,
      cells: [
        { w: 89.84, lab: "@printedBelow:testingBy", x: 0.04, y: 1.98, pt: 15.96, edges: "" },
        { w: 100.66, lab: "@printedBelow:signBy", x: 56.9, y: 1.98, pt: 15.96, edges: "" },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// F/QC/08 — MASTER LIST OF CALIBRATION INSTRUMENTS ("Copy of F-QC-08_Master list of Calibration instruments (2).pdf",
// the owner's Excel sheet on a US Letter landscape page). One ruled table: the company, the title underlined with the
// number in its shaded box at the right, the Note in bold, the shaded heading row (Accuracy / Acceptable Error on white),
// eleven numbered lines. The paper stands 2.58 mm from its page's left edge, where a printer cuts: on A4 landscape it is
// centred (11.38 mm each side), at the paper's own top and sizes.
// AS THE OWNER'S PAPER (REQUIREMENTS §370): every printed word his and the record's to type over (ownWords, §275), the company
// as his sheet spells it, "F/QC/08 (01 / 01.12.2021)" as it prints, each heading in the words of his sheet. His sheet's letters
// are 5.9 to 7.4 pt on paper, so the paper is drawn for reading (engine/paperReadable.ts, §282): its columns are measured from
// what they hold and its letters printed at 8 pt or more, the headings no smaller than 7 pt, nothing touching a rule.

const F08_COLS = [8.43, 20.49, 18.16, 10.76, 22.86, 17.36, 21.55, 13.51, 18.97, 14.98, 13.34, 13.93, 16.39, 14.39, 21.68, 16.9, 10.54];
const F08_KEYS = [
  "instrumentName", "instrumentIdNo", "make", "purpose", "locationOfUse", "instrumentRange", "leastCount", "accuracy", "methodOfCalibration",
  "frequency", "initialCalibrationDate", "currentCalibrationDate", "nextDueDate", "calibrationAgency", "reportNumber", "remarks",
];
/** The sixteen headings over F08_KEYS, as the owner's sheet words them. */
const F08_HEADINGS = [
  "Name of Instrument", "Instrument ID No.", "Make", "Purpose of Instrument", "Location of use", "Instrument - Range", "Least count", "Accuracy / Acceptable Error",
  "Method of Calibration - Internal / External", "Frequency of Calibration", "Date of Initial Calibration", "Current Calibration date",
  "Next due date of calibration", "Calibration agency", "Calibration report number", "Remarks",
];
const F08_W = 274.24;
const F08_GREY = "#f2f2f2";
/** The columns of words: a line grows to its longest, or "It is used to measure ..." ran over the line below it (§465). */
const F08_GROWS = ["instrumentName", "instrumentIdNo", "make", "purpose", "locationOfUse", "instrumentRange", "leastCount", "accuracy"];

const MASTER_LIST: PaperTable = {
  page: "landscape",
  left: 11.38,
  top: 19.22,
  font: "calibri",
  pt: 6.36,
  ownWords: true,
  head: [
    { h: 6.36, cells: [{ w: F08_W, t: "GUJARAT PRINT PACK PUBLICATION PRIVATE LIMITED", a: "c", b: true, pt: 10.56, y: 1.57 }] },
    {
      h: 7.32,
      cells: [
        { w: 210.73, t: "MASTER LIST OF CALIBRATION INSTRUMENTS", a: "c", b: true, u: true, pt: 10.56, y: 2.03 },
        { w: 63.51, t: "F/QC/08 (01 / 01.12.2021)", a: "c", b: true, u: true, pt: 7.44, y: 2.45, bg: F08_GREY },
      ],
    },
    { h: 10.46, cells: [{ w: F08_W, t: CALIBRATION_MASTER_LIST_NOTE, b: true, pt: 5.88, x: 0.42, y: 1.58, lh: 2.71 }] },
  ],
  body: [
    {
      h: 11.77,
      cells: [
        { w: F08_COLS[0], t: "Sr. No.", a: "c", b: true, vm: true, lh: 2.92, bg: F08_GREY },
        ...F08_HEADINGS.map((t, i): PaperCell => ({ w: F08_COLS[i + 1], t, a: "c", b: true, vm: true, lh: 2.92, ...(F08_KEYS[i] === "accuracy" ? {} : { bg: F08_GREY }) })),
      ],
      head: true,
    },
  ],
  lines: {
    h: 7.536,
    count: 11,
    cells: [{ w: F08_COLS[0], num: "all", a: "c", vm: true }, ...F08_KEYS.map((col, i): PaperCell => ({ w: F08_COLS[i + 1], col, x: 0.6, ...(F08_GROWS.includes(col) ? { grow: true as const } : {}) }))],
  },
  foot: [],
};

// ---------------------------------------------------------------------------
// F/QC/16 — REGISTER OF OBSOLETE ARTWORK ("Copy of F-QC-16 OBSOLETE ARTWORK & SHADE CARD RECORD.pdf", the owner's Excel
// sheet on a US Letter landscape page): one table in a heavy frame, the company's name large, the title underlined with
// "F/QC/16 (00/01.12.2021)" underlined in its shaded box, the heading row centred and wrapped, fifteen ruled lines of
// 9.9 mm (the supplied page's thirteen written and two blank). Centred on A4 landscape, at the paper's own top and sizes.
// AS THE OWNER'S PAPER (REQUIREMENTS §370): every printed word his and the record's to type over (ownWords, §275), the company
// as his sheet spells it, the headings broken where his page breaks them ("Updated by - / QC In- / charge"); the fifteen lines
// on the one A4 page, as his (printed so, the page's 12 mm head and 9 mm foot are kept clear of them).

const F16_COLS = [15.36, 33.62, 49.08, 41.79, 21.67, 38.5, 20.1, 22.78, 21.34];
const F16_KEYS = ["srNo", "customerName", "jobName", "artworkNumber", "salesPerson", "reasonObsolete", "dateOfObsolete", "updatedBy", "remarks"];
/** The nine headings over F16_KEYS, broken into lines where the owner's page breaks them. */
const F16_HEADINGS = [
  "Sr. No.", "Customer name", "Job name", "Artwork number /\nMaster Shade card\nnumber (FG Code)", "Sales Person", "Reason for artwork\nobsolete", "Date of\nobsolete",
  "Updated by -\nQC In-\ncharge", "Remarks",
];
/** The columns whose words the paper centres (the number, the FG code, the person, the reason). */
const F16_CENTRED = ["srNo", "artworkNumber", "salesPerson", "reasonObsolete"];
const F16_W = 264.24;

const OBSOLETE_ARTWORK: PaperTable = {
  page: "landscape",
  left: 16.38,
  top: 15.16,
  font: "calibri",
  pt: 11.04,
  frame: "heavy",
  ownWords: true,
  // (its foot kept clear of the page's: at 1.4 % larger its fifteenth line ran onto a second page, §370)
  clearFoot: true,
  head: [
    { h: 11.48, cells: [{ w: F16_W, t: "GUJARAT PRINT PACK PUBLICATION PRIVATE LIMITED", a: "c", b: true, pt: 20.04, y: 2.66, heavy: "b" }] },
    {
      h: 9.82,
      cells: [
        { w: 199.68, t: "REGISTER OF OBSOLETE ARTWORK", a: "c", b: true, u: true, pt: 18, y: 2.13 },
        { w: 64.56, t: "F/QC/16 (00/01.12.2021)", a: "c", b: true, u: true, pt: 12, y: 2.13, bg: F08_GREY },
      ],
    },
  ],
  body: [{ h: 15.36, cells: F16_HEADINGS.map((t, i): PaperCell => ({ w: F16_COLS[i], t, a: "c", b: true, vm: true, lh: 4.95 })), head: true }],
  lines: {
    h: 9.908,
    count: 15,
    cells: F16_KEYS.map((col, i): PaperCell => ({ w: F16_COLS[i], col, ...(F16_CENTRED.includes(col) ? { a: "c" as const } : { x: 0.66 }) })),
  },
  foot: [],
};

// ---------------------------------------------------------------------------
// F/QC/17 — Measuring Scale (Ruler) Internal Verification Record, both scales ("Copy of F-QC-17-Updated Scale (Ruler)
// internal verification record - Copy.pdf" and "...-300.pdf", the same page with each scale's own words; the owner's
// Excel sheet on a US Letter portrait page, drawn at its own place on A4). One table in Century Gothic: the company and
// the number in its cell at the right, the title underlined, the master scale's table and the scale under calibration's
// (each headed across its two columns, its words in its first), a blank line between, and the six readings with one
// Status and one name down them. Heavy rules where the paper rules them heavy.

const RULER_W = 158.23;
const RULER_LABEL = 52.5;
const RULER_VALUE = 105.73;
const RULER_GRID = [8.64, 43.86, 26.17, 17.7, 25.36, 36.5];
const RULER_LINE = 7.45;
/** A table of boxes as the paper draws it: its heading across, then each box under its row's words. */
const rulerTable = (first: string, keys: string[], centred: boolean): PaperRow[] => [
  { h: RULER_LINE, cells: [{ w: RULER_W, lab: `@corner:${first}`, a: "c", b: true, pt: 10.32, y: 2.11, heavy: "b" }] },
  ...keys.map((key, i): PaperRow => ({
    h: RULER_LINE,
    cells: [
      { w: RULER_LABEL, lab: `@boxRow:${first}:${i}`, x: 0.66, y: 2.3 },
      { w: RULER_VALUE, box: key, y: 2.3, ...(centred ? { a: "c" as const } : { x: 0.66 }) },
    ],
  })),
];

const RULER: PaperTable = {
  clearFoot: true,
  page: "portrait",
  left: 34.34,
  top: 19.22,
  font: "gothic",
  pt: 8.88,
  frame: "heavy",
  // Printed across the A4 page with the usual 12 mm margin, every size in proportion (the owner, 30-10-26).
  fillA4: true,
  head: [
    {
      h: 12.24,
      cells: [
        { w: 121.73, t: "{companyName}", caps: true, a: "c", b: true, pt: 11.88, y: 4.26, heavy: "b" },
        { w: 36.5, t: "{formatNo}\n({revisionNo}/{revisionDate})", a: "c", y: 2.73, lh: 4.03, heavy: "b" },
      ],
    },
    { h: 7.45, cells: [{ w: RULER_W, t: "{title}", a: "c", b: true, u: true, pt: 11.88, y: 1.85, heavy: "b" }] },
    { h: 2.29, cells: [{ w: RULER_W, t: "", heavy: "b" }] },
  ],
  body: [
    ...rulerTable("masterMake", ["masterMake", "masterSerialNo", "masterRange", "masterLeastCount", "masterCalibrationDate", "masterCalibrationDueDate", "masterCalibrationReportNo"], false),
    { h: RULER_LINE, cells: [{ w: RULER_W, t: "", heavy: "b" }] },
    ...rulerTable("make", ["make", "serialNo", "range", "leastCount", "calibrationDate", "calibrationDueDate", "acceptableTolerance"], true),
    { h: RULER_LINE, cells: [{ w: RULER_W, t: "" }] },
    {
      h: 7.66,
      cells: [
        { w: RULER_GRID[0], t: "#", a: "c", vm: true },
        { w: RULER_GRID[1], lab: "@column:masterReading", x: 0.62, vm: true },
        { w: RULER_GRID[2], lab: "@column:observed", a: "c", vm: true, lh: 4.02 },
        { w: RULER_GRID[3], lab: "@column:difference", x: 0.89, vm: true },
        { w: RULER_GRID[4], lab: "@column:status", a: "c", vm: true, lh: 4.02, pad: 1.2 },
        { w: RULER_GRID[5], lab: "@column:performedBy", a: "c", vm: true, lh: 4.02 },
      ],
      head: true,
    },
    // The six readings; Status and the name are one each, down the six lines (the record keeps them on its first).
    ...[0, 1, 2, 3, 4, 5].map(
      (ln): PaperRow => ({
        h: RULER_LINE,
        line: ln,
        cells: [
          { w: RULER_GRID[0], t: String(ln + 1), a: "c", y: 2.3 },
          { w: RULER_GRID[1], col: "masterReading", ln, x: 0.62, y: 2.3 },
          { w: RULER_GRID[2], col: "observed", ln, a: "c", y: 2.3 },
          { w: RULER_GRID[3], col: "difference", ln, a: "c", y: 2.3 },
          ln === 0
            ? { w: RULER_GRID[4], col: "status", ln: 0, a: "c", vm: true, rs: 6, heavy: "b" }
            : { w: RULER_GRID[4], skip: true },
          ln === 0
            ? { w: RULER_GRID[5], col: "performedBy", ln: 0, a: "c", vm: true, rs: 6, heavy: "b" }
            : { w: RULER_GRID[5], skip: true },
        ],
      })
    ),
  ],
  foot: [],
};

// ---------------------------------------------------------------------------
// F-QC-40.A and F-QC-40.B — the temperature monitoring records ("F-QC-40  -TEMPERATURE Monitoring-A.pdf", "...-B.pdf",
// the owner's Excel sheets on US Letter portrait pages, standing 1 to 2 mm from the page's left edge, where a printer
// cuts: on A4 each is centred, at the paper's top and sizes). A month's sheet of 31 numbered lines: a day's record is its
// line (the record's boxes), the month's other lines print blank and are never stored. A time's cell holds what the
// record writes there: on A the temperature, the humidity and the sign; on B the temperature and the sign. A's
// workbook also prints, outside its print area at the right, a copy of its number and its M/C NO. box under "PRINTING
// AREA & INK KITCHEN, WARE HOUSE:", a leftover of the sheet, not the form: not drawn.

const F40A_LOGO = "brand/gpp-logo-f40a.png";
const F40B_LOGO = "brand/gpp-logo-f40b.jpg";
const F40A_COLS = [10.63, 21.09, 38.87, 38.86, 39.0];
const F40A_W = 148.45;
/** A time's cell on A: the temperature, the humidity and the sign side by side, no rule between them. */
const f40aTime = (key: string, w: number): PaperCell[] => [
  { w: 12, col: key, a: "c", open: "r" },
  { w: 12, col: `${key}Humidity`, a: "c", open: "r" },
  { w: w - 24, col: `${key}Sign`, a: "c" },
];

const TEMPERATURE_HUMIDITY: PaperTable = {
  page: "portrait",
  left: 30.78,
  top: 10.18,
  font: "calibri",
  pt: 6.6,
  head: [
    {
      h: 10.25,
      cells: [
        {
          w: F40A_W,
          t: "{title}",
          a: "c",
          cx: 9.9,
          b: true,
          pt: 9.6,
          y: 3.54,
          img: { src: F40A_LOGO, x: 2.14, y: 0.76, w: 30.7, h: 8.18, alt: "Gujarat Print Pack Publications Pvt Ltd" },
        },
      ],
    },
    {
      h: 9.91,
      cells: [
        { w: 109.45, lab: "@printedAbove:area", b: true, pt: 7.2, x: 0.52, y: 3.95 },
        { w: 39.0, t: "{formatNo} ({revisionNo}/{revisionDate:yy})", b: true, x: 0.47, y: 3.95 },
      ],
    },
    {
      h: 6.22,
      cells: [
        { w: 6.92, lab: "area", b: true, pt: 7.2, x: 0.52, y: 1.88, open: "r" },
        { w: 102.53, box: "area", b: true, pt: 7.2, x: 0.6, y: 1.88 },
        { w: 9.6, lab: "machineNo", b: true, x: 0.47, y: 1.88, open: "r" },
        { w: 29.4, box: "machineNo", x: 0.3, y: 1.88 },
      ],
    },
    { h: 6.22, cells: [{ w: F40A_W, lab: "@instructions:0", a: "c", b: true, pt: 7.2, y: 1.89 }] },
  ],
  body: [
    {
      h: 5.13,
      head: true,
      cells: [
        { w: F40A_COLS[0], t: "SR NO", a: "c", b: true, vm: true },
        { w: F40A_COLS[1], lab: "@column:date", a: "c", b: true, vm: true },
        { w: F40A_COLS[2], lab: "@group:t0830", a: "c", b: true, vm: true },
        { w: F40A_COLS[3], lab: "@group:t1230", a: "c", b: true, vm: true },
        { w: F40A_COLS[4], lab: "@group:t1630", a: "c", b: true, vm: true },
      ],
    },
  ],
  lines: {
    exact: true,
    h: 5.123,
    count: 31,
    cells: [
      { w: F40A_COLS[0], num: "all", a: "c", vm: true },
      { w: F40A_COLS[1], col: "date", a: "c" },
      ...f40aTime("t0830", F40A_COLS[2]),
      ...f40aTime("t1230", F40A_COLS[3]),
      ...f40aTime("t1630", F40A_COLS[4]),
    ],
  },
  foot: [],
};

const F40B_COLS = [14.69, 24.23, 24.21, 24.23, 24.21, 24.22, 24.23, 24.21];
const F40B_W = 184.23;
const F40B_TIMES = ["t0830", "t1230", "t1630", "t2030", "t0030", "t0430"];

const TEMPERATURE_SLEEVE: PaperTable = {
  page: "portrait",
  left: 12.89,
  top: 19.16,
  font: "calibri",
  pt: 9.12,
  frame: "heavy",
  head: [
    {
      h: 14.14,
      cells: [
        {
          w: F40B_W,
          t: "{title}",
          a: "c",
          cx: 13.85,
          b: true,
          pt: 13.32,
          y: 4.96,
          img: { src: F40B_LOGO, x: 3.03, y: 1.12, w: 37.52, h: 11.31, alt: "Gujarat Print Pack Publications Pvt Ltd" },
        },
      ],
    },
    {
      h: 14.61,
      cells: [
        { w: 135.79, lab: "@instructions:0", b: true, pt: 9.96, x: 0.64, y: 3.4, lh: 4.57, ww: 52 },
        { w: 48.44, t: "{formatNo} ({revisionNo}/{revisionDate:yy})", a: "c", b: true, y: 5.78 },
      ],
    },
  ],
  body: [
    {
      h: 8.51,
      head: true,
      cells: [
        { w: F40B_COLS[0], t: "SR NO", a: "c", b: true, vm: true },
        { w: F40B_COLS[1], lab: "@column:date", a: "c", b: true, vm: true },
        ...F40B_TIMES.map((key, i): PaperCell => ({ w: F40B_COLS[i + 2], lab: `@column:${key}`, a: "c", b: true, vm: true, lh: 4.2 })),
      ],
    },
  ],
  lines: {
    exact: true,
    h: 5.284,
    count: 31,
    cells: [
      { w: F40B_COLS[0], num: "all", a: "c", vm: true },
      { w: F40B_COLS[1], col: "date", a: "c" },
      ...F40B_TIMES.flatMap((key, i): PaperCell[] => [
        { w: 10.5, col: key, a: "c", open: "r" },
        { w: F40B_COLS[i + 2] - 10.5, col: `${key}Sign`, a: "c" },
      ]),
    ],
  },
  foot: [],
};

// ---------------------------------------------------------------------------
// F-QC-40.C (the hot room) and F-QC-30 (the lamination adhesive's viscosity): the
// owner sent photographs of these papers only ("WhatsApp Image 2026-09-07 at 2.15.19 PM (1).jpeg", "...2.15.18 PM.jpeg"
// in source-documents/), so their measures are judged by eye from the photographs, on A4 portrait:
// the same logo band as F-QC-40.B (the owner's logo) or the band of logo, title and number the lamination paper
// prints, their headings, and as many ruled lines as the paper has. A record's lines are its own; the paper's others print
// blank, never stored.

/** F-QC-40.C: F-QC-40.B's sheet for the hot room, its fifty lines closer together to stand on one page. */
const TEMPERATURE_HOT_ROOM: PaperTable = {
  ...TEMPERATURE_SLEEVE,
  top: 10,
  head: [
    { ...TEMPERATURE_SLEEVE.head[0], h: 11.5, cells: [{ ...TEMPERATURE_SLEEVE.head[0].cells[0], y: 3.6, img: { src: F40B_LOGO, x: 3.03, y: 1.0, w: 31.5, h: 9.5, alt: "Gujarat Print Pack Publications Pvt Ltd" } }] },
    {
      h: 11.5,
      cells: [
        { w: 135.79, lab: "@instructions:0", b: true, pt: 9.96, x: 0.64, y: 1.6, lh: 4.4, ww: 52 },
        { w: 48.44, t: "{formatNo} ({revisionNo}/{revisionDate:yy})", a: "c", b: true, y: 4.0 },
      ],
    },
  ],
  body: [{ ...TEMPERATURE_SLEEVE.body[0], h: 10.2 }],
  // 4.75 mm a line (§329): at 4.9 the sheet ended at 291 mm (at 4.8, 288.2), past the 288 mm the print's 9 mm foot leaves, and line 50 printed
  // alone on a second page.
  lines: { ...TEMPERATURE_SLEEVE.lines!, h: 4.75, count: 50 },
};

/** The band F-QC-30 prints (F-QC-32 did until §350): the logo, the title, and the number, its revision and its date on three lines. */
const laminationBand = (h: number, caps: boolean): PaperRow => ({
  h,
  cells: [
    { w: 48, t: "", img: { src: F40B_LOGO, x: 3, y: (h - 12.5) / 2, w: 41.4, h: 12.5, alt: "Gujarat Print Pack Publications Pvt Ltd" } },
    { w: 94, t: "{title}", a: "c", b: true, pt: 12, vm: true, ...(caps ? { caps: true as const } : {}) },
    { w: 48, t: "Format No.: {formatNo}\nRev. {revisionNo}\nDate : {revisionDate}", a: "c", b: true, pt: 8.5, vm: true, lh: 4.3 },
  ],
});

/** F-QC-30's two tables side by side, each Sr. No. | Date/Time | Viscosity (20.0 ± 1.0 Sec.) | Tested By. */
const F30_COLS = [14, 26, 27, 25];
const f30Heading = (): PaperCell[] => [
  { w: F30_COLS[0], t: "Sr. No.", a: "c", b: true, vm: true },
  { w: F30_COLS[1], lab: "@column:time", a: "c", b: true, vm: true },
  { w: F30_COLS[2], lab: "@column:viscosity:br", a: "c", b: true, vm: true, lh: 4.2 },
  { w: F30_COLS[3], lab: "@column:testedBy", a: "c", b: true, vm: true },
];

const VISCOSITY: PaperTable = {
  page: "portrait",
  left: 10,
  top: 12,
  font: "calibri",
  pt: 9,
  rules: "cells",
  head: [laminationBand(24, true), { h: 5, cells: [{ w: 190, t: "", edges: "" }] }],
  body: [{ h: 13, head: true, cells: [...f30Heading(), { w: 6, t: "", edges: "" }, ...f30Heading()] }],
  lines: {
    h: 6.9,
    count: 34,
    blocks: 2,
    gap: 6,
    cells: [
      { w: F30_COLS[0], num: "rows", a: "c", vm: true },
      { w: F30_COLS[1], col: "time", a: "c", vm: true },
      { w: F30_COLS[2], col: "viscosity", a: "c" },
      { w: F30_COLS[3], col: "testedBy", a: "c" },
    ],
  },
  foot: [],
};

// (F-QC-32, the adhesive mixing ratio, was drawn here from its photograph until §350: it is drawn as the owner's own sheet
// from his Google Drive in laminationQcPapers350.ts.)

// ---------------------------------------------------------------------------
// F-QC-14 — INTERNAL TEST RELIABILITY RECORD, its Label and Sleeve sheets ("F-QC-14 TEST RELIABILITY RECORD.xlsx",
// source-documents/qc-originals-2026-10-13/). The owner sent the workbook alone, and its own print area holds only the
// left half of each sheet, so the paper held against is Excel's PDF of the whole sheet (A1:J33, A1:J25) on A4 portrait,
// 190 mm across (source-documents/qc-office-exports-2026-10-20/, made on 22-Oct-2026). One table in a heavy frame: the
// company, the title underlined between the Label's "F-QC-14/00" (the Sleeve prints no number) and "Date :", then the
// checks two to a band, each its own small table: the check's name over its specification (underlined where the workbook
// underlines it), its first column headed with what was sampled, the four inspectors each over his name in brackets, the
// three lines and "Conclusion" with the check's conclusion beside it; a blank row between the bands. Every word is the
// workbook's and so are its quirks: the second band's left "Conclusion" is not bold, the last bands' stand at the left of
// their cells, and the rules are heavier where the workbook's are.
//
// The record is as it was (qcTestReliabilityLayouts.ts): each check three lines, the left table's then the right's; the
// check's heading is its lines' printed parameter; the names and the FG code are boxes typed in the first table that
// prints them and written again in the others (the print shows them as words, which wrap as the workbook's do); each
// Conclusion is a box.

/** One band of two checks (or the left one alone) as the workbook rules it: its rows' heights (mm) and its quirks. */
interface F14Band {
  /** The heights of its rows: the heading, the inspectors, the three lines, the Conclusion. */
  h: [number, number, number, number, number, number];
  /** The blank row under it, before the next band (none under the last), and the rule under that row: heavy across, or
   * light under the left table and heavy under the right ("light"). */
  gap?: [number, "heavy" | "light"];
  /** The lines of each check's heading the workbook underlines (its specification): the left table's, the right's. */
  ul: [number[], number[]];
  /** The left table's "Conclusion" as the workbook sets it: not bold, or at its cell's left. */
  plain?: true;
  atLeft?: true;
  /** Heavier rules: under the left table's last line (all of it, or its first column), under the Conclusion (its first column, or right across). */
  heavyLine?: "table" | "first";
  heavyConclusion?: "first" | "all";
  /** The left check alone (the Sleeve's Corona Treatment): the band's right is the workbook's empty cell to the frame. */
  alone?: true;
  /** The last inspector's name on three lines in a row shorter than three: the words stand over the row's edges, as Excel's do. */
  over?: true;
  /** The left check's heading written in the heading's second row, its first left empty (the Sleeve's "Thickness: 40
   * micron", level with the specification beside it): where its words stand (mm down), not on the row's middle. */
  lowLeft?: number;
}

interface F14Sheet {
  left: number;
  /** The columns, ten for four inspectors and fourteen for the Pouch's six: the left table's (what was sampled, the four inspectors), then the right table's. */
  cols: number[];
  /** The body's size (pt), the company's and the title's, the Conclusions'; the pitch of the headings' and the Conclusions' lines (mm). */
  pt: number;
  big: number;
  small: number;
  lh: number;
  slh: number;
  /** The company's row and the title's: their heights and where their words stand (mm down); the date's. */
  company: [h: number, y: number];
  title: [h: number, y: number, right: number];
  dateY: number;
  /** The Pouch sheet: landscape, its number at the title's right and its date in a row of its own under it (that row's height). */
  dateRow?: number;
  /** The Label's number in its cell at the title's left (the Sleeve prints none). */
  number?: { x: number; y: number };
  /** Where a line's figures stand (mm down from its top), and the Conclusions' words (mm in). */
  lineY: number;
  conclusionX: number;
  /** The first column's heading of each band's left table ("Paper Reel SAP" over "batch no.", "Roll no."). */
  firstLeft: string[];
  bands: F14Band[];
}

const f14Sum = (xs: number[]): number => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

function reliabilitySheet(s: F14Sheet): PaperTable {
  const W = f14Sum(s.cols);
  const half = s.cols.length / 2;
  const people = half - 1;
  const left = s.cols.slice(0, half);
  const right = s.cols.slice(half);
  const LW = f14Sum(left);
  const RW = f14Sum(right);
  const words = { a: "c" as const, b: true as const, vm: true as const, lh: s.lh };
  // "Inspector - 1" over the name in brackets: the box in the first table, its words again in every other.
  const inspectors = (cols: number[], typed: boolean, heavyRight: boolean, over?: true): PaperCell[] =>
    cols.slice(1).map((w, i): PaperCell => ({
      w,
      lab: `@column:reading${i + 1}`,
      sentence: { before: "(", box: `inspector${i + 1}`, after: ")", boxWidth: Math.floor(w - 3), space: 0, ...(typed ? { pw: true as const } : { copy: true as const }) },
      ...words,
      ...(over ? { ov: true as const } : {}),
      ...(heavyRight && i === people - 1 ? { heavy: "r" as const } : {}),
    }));
  // A line of a table: what was sampled and the four readings of the record's line `ln`.
  const line = (cols: number[], ln: number, heavyRight: boolean, heavyUnder?: "table" | "first"): PaperCell[] => [
    { w: cols[0], col: "sampleNo", ln, a: "c", y: s.lineY, ...(heavyUnder ? { heavy: "b" as const } : {}) },
    ...cols.slice(1).map(
      (w, i): PaperCell => ({
        w,
        col: `reading${i + 1}`,
        ln,
        a: "c",
        y: s.lineY,
        ...(heavyRight && i === people - 1 ? { heavy: heavyUnder === "table" ? ("rb" as const) : ("r" as const) } : heavyUnder === "table" ? { heavy: "b" as const } : {}),
      })
    ),
  ];
  const conclusion = (cols: number[], box: string, band: F14Band | null, heavyRight: boolean): PaperCell[] => {
    const under = band?.heavyConclusion;
    return [
      {
        w: cols[0],
        t: "Conclusion",
        vm: true,
        lh: s.lh,
        ...(band?.plain ? {} : { b: true as const }),
        ...(band?.atLeft ? { x: 0.51 } : { a: "c" as const }),
        ...(under ? { heavy: "b" as const } : {}),
      },
      {
        w: f14Sum(cols.slice(1)),
        box,
        pw: true,
        ov: true,
        vm: true,
        pt: s.small,
        lh: s.slh,
        x: s.conclusionX,
        ...(heavyRight ? { heavy: under === "all" ? ("rb" as const) : ("r" as const) } : under === "all" ? { heavy: "b" as const } : {}),
      },
    ];
  };
  const rightSkip: PaperCell[] = [{ w: RW, skip: true }];
  const rows: PaperRow[] = [];
  s.bands.forEach((band, k) => {
    const [hHeading, hInspectors, h1, h2, h3, hConclusion] = band.h;
    const L = 6 * k;
    const R = L + 3;
    const first = k === 0;
    rows.push({
      h: hHeading,
      cells: [
        { w: left[0], t: s.firstLeft[k], rs: 2, ...words },
        { w: f14Sum(left.slice(1)), col: "parameter", ln: L, ul: band.ul[0], heavy: "r", ...words, ...(band.lowLeft !== undefined ? { vm: undefined, y: band.lowLeft } : {}) },
        ...(band.alone
          ? rightSkip
          : [
              // "FGLA 11430 sample no.": the finished job's FG code written in the heading.
              { w: right[0], sentence: { before: "", box: "fgCode", after: "sample no.", boxWidth: Math.floor(right[0] - 4), ...(first ? { pw: true as const } : { copy: true as const }) }, rs: 2, ...words },
              { w: f14Sum(right.slice(1)), col: "parameter", ln: R, ul: band.ul[1], ...words },
            ]),
      ],
    });
    rows.push({
      h: hInspectors,
      cells: [
        { w: left[0], skip: true },
        ...inspectors(left, first, true, band.over),
        ...(band.alone ? rightSkip : [{ w: right[0], skip: true as const }, ...inspectors(right, false, false, band.over)]),
      ],
    });
    [h1, h2, h3].forEach((h, j) =>
      rows.push({ h, cells: [...line(left, L + j, true, j === 2 ? band.heavyLine : undefined), ...(band.alone ? rightSkip : line(right, R + j, false))] })
    );
    rows.push({
      h: hConclusion,
      cells: [...conclusion(left, `conclusion${2 * k + 1}`, band, true), ...(band.alone ? rightSkip : conclusion(right, `conclusion${2 * k + 2}`, band.heavyConclusion === "all" ? { ...band, plain: undefined, atLeft: undefined, heavyConclusion: "all" } : null, false))],
    });
    if (band.gap) {
      const [h, rule] = band.gap;
      const next = s.bands[k + 1];
      rows.push({
        h,
        cells: next?.alone
          ? // the workbook's empty cell beside the lone check, from this blank row to the frame's foot
            [
              { w: LW, t: "", open: "r", heavy: "b" },
              { w: RW, t: "", rs: 7, heavy: "b" },
            ]
          : rule === "heavy"
            ? [{ w: W, t: "", heavy: "b" }]
            : [
                { w: LW, t: "", open: "r" },
                { w: RW, t: "", heavy: "b" },
              ],
      });
    }
  });
  const [ch, cy] = s.company;
  const [th, ty, tr] = s.title;
  const date: PaperCell = { w: Math.round((W - tr) * 100) / 100, sentence: { before: "@date", box: "date", after: "", boxWidth: 17, space: 2 }, a: "c", y: s.dateY, heavy: "b" };
  return {
    page: s.dateRow ? "landscape" : "portrait",
    left: s.left,
    top: 10,
    font: "calibri",
    pt: s.pt,
    frame: "heavy",
    numberOffPaper: true,
    head: [
      { h: ch, cells: [{ w: W, t: "{companyName}", caps: true, a: "c", b: true, pt: s.big, y: cy, heavy: "b" }] },
      ...(s.dateRow
        ? [
            {
              h: th,
              cells: [
                { w: f14Sum(s.cols.slice(0, -1)), t: "{title}", caps: true as const, a: "c" as const, b: true as const, u: true as const, pt: s.big, y: ty, heavy: "rb" as const },
                { w: s.cols[s.cols.length - 1], t: "{formatNo}", x: s.number?.x, y: s.number?.y, heavy: "b" as const },
              ],
            },
            { h: s.dateRow, cells: [{ w: tr, t: "", open: "r" as const, heavy: "b" as const }, date] },
          ]
        : [
            {
              h: th,
              cells: [
                ...(s.number ? [{ w: left[0], t: "{formatNo}/{revisionNo}", x: s.number.x, y: s.number.y, heavy: "rb" as const }] : []),
                { w: Math.round((tr - (s.number ? left[0] : 0)) * 100) / 100, t: "{title}", caps: true as const, a: "c" as const, b: true as const, u: true as const, pt: s.big, y: ty, heavy: "rb" as const },
                date,
              ],
            },
          ]),
    ],
    body: rows,
    foot: [],
  };
}

/** The Label sheet: eight checks in four bands, "F-QC-14/00" at the title's left. */
const RELIABILITY_LABEL = reliabilitySheet({
  left: 10,
  cols: [19.1, 19.09, 21.72, 19.97, 18.46, 21.36, 17.59, 17.57, 17.58, 17.6],
  pt: 7.95,
  big: 17.31,
  small: 7.13,
  lh: 3.63,
  slh: 3.3,
  company: [9.78, 2.21],
  title: [8.59, 1.59, 137.29],
  dateY: 2.95,
  number: { x: 0.51, y: 3.12 },
  lineY: 1.2,
  conclusionX: 0.48,
  firstLeft: ["Paper Reel SAP\nbatch no.", "Roll no.", "Roll no.", "Roll no."],
  bands: [
    { h: [10.75, 16.75, 4.66, 4.66, 4.67, 6.43], gap: [4.69, "heavy"], ul: [[1], [1]] },
    { h: [7.99, 13.91, 4.66, 4.66, 4.67, 6.23], gap: [4.67, "light"], ul: [[1], [1]], plain: true, heavyLine: "table", heavyConclusion: "first" },
    { h: [7.82, 11.32, 4.66, 4.66, 4.67, 7.63], gap: [4.67, "light"], ul: [[1], []], atLeft: true, heavyLine: "first" },
    { h: [11.13, 9.33, 4.66, 4.67, 4.67, 7.44], ul: [[1], [1]], atLeft: true, heavyLine: "first", over: true },
  ],
});

/** The Sleeve sheet: five checks, Corona Treatment alone in the last band; no number printed. */
const RELIABILITY_SLEEVE = reliabilitySheet({
  left: 10,
  cols: [17.4, 18.75, 21.29, 19.57, 18.11, 19.56, 19.41, 18.76, 18.58, 18.61],
  pt: 7.76,
  big: 17.05,
  small: 6.94,
  lh: 3.56,
  slh: 3.21,
  company: [9.58, 2.15],
  title: [8.43, 1.57, 134.09],
  dateY: 2.91,
  lineY: 1.18,
  conclusionX: 0.5,
  firstLeft: ["Roll no.", "Roll no.", "Roll no."],
  bands: [
    { h: [10.51, 16.43, 4.6, 4.6, 4.61, 6.3], gap: [4.63, "heavy"], ul: [[0], [1]], lowLeft: 5.76 },
    { h: [7.87, 13.6, 4.6, 4.61, 4.6, 6.66], gap: [4.6, "heavy"], ul: [[], []], plain: true, heavyConclusion: "all" },
    { h: [7.65, 13.78, 4.61, 4.6, 4.61, 4.62], ul: [[], []], atLeft: true, heavyLine: "first", alone: true },
  ],
});

/**
 * The Pouch sheet (REQUIREMENTS §465): eight checks in four bands, six inspectors, on A4 landscape. Measured on Excel's PDF
 * of the company's sheet (B1:O34 on one page), brought to 0.93 of it so the page's edges stay clear.
 */
const RELIABILITY_POUCH = reliabilitySheet({
  left: 22.2,
  cols: [19.53, 16.74, 19.07, 17.39, 16.0, 16.18, 15.9, 20.6, 19.11, 17.11, 18.51, 18.32, 18.32, 19.9],
  pt: 6.65,
  big: 14.6,
  small: 5.99,
  lh: 3.04,
  slh: 2.77,
  company: [8.84, 1.95],
  title: [7.72, 1.4, 180],
  dateY: 1.6,
  dateRow: 5.86,
  number: { x: 0.5, y: 2.55 },
  lineY: 1.0,
  conclusionX: 0.45,
  firstLeft: ["SAP batch no.", "Roll no.", "Roll no.", "Roll no."],
  bands: [
    { h: [9.86, 15.07, 4.2, 4.2, 4.2, 5.77], gap: [4.19, "heavy"], ul: [[1], [1]] },
    { h: [8.0, 10.42, 4.2, 4.2, 4.2, 5.58], gap: [4.28, "heavy"], ul: [[1], [1]], plain: true },
    { h: [7.16, 10.32, 4.2, 4.2, 4.2, 6.79], gap: [4.19, "heavy"], ul: [[], [1]], atLeft: true },
    { h: [10.23, 11.9, 4.2, 4.2, 4.2, 6.6], ul: [[], [1]], atLeft: true },
  ],
});

// ---------------------------------------------------------------------------
// F/QC/13 — In Process Quality Control, the Gujarati form ("F-QC-13 IPQC format (2).jpg", source-documents/
// qc-originals-2026-10-13/: a scan of the A4 page at 300 dots to the inch, so its rules and its words' places are read in
// millimetres off the scan, its faces and sizes judged by eye). No rules round the company, the title and the procedure;
// the grade criteria table; the boxes in three small tables of two lines, ઓર્ડર લેન્થ ઈન મીટર and સેમ્પલ કોલીટી each a
// box of their own; the test grid with પાસ? one cell down its six lines; the three lines of boxes in English under it.
// The page prints no format number, revision or page: they are on the screen's strip, never printed.

const F13_W = 174.62;
/** The grade criteria table's and the test grid's first two columns. */
const F13_NO = 19.27;
const F13_PARAM = 22.96;
const F13_GRADE_TABLE = "ગ્રેડ ક્રાઈટ";
/** The grade criteria table's rows (mm), its heading's first. */
const F13_GRADE_ROWS = [19.66, 14.54, 13.86, 14.58, 14.08, 16.87];
/** The test grid's six lines (mm). */
const F13_TEST_ROWS = [12.35, 11.28, 18.31, 17.75, 14.54, 12.34];

const IN_PROCESS: PaperTable = {
  page: "portrait",
  left: 20.25,
  top: 12,
  font: "arial",
  pt: 9,
  rules: "cells",
  numberOffPaper: true,
  head: [
    { h: 6.6, cells: [{ w: F13_W, t: "{companyName}", caps: true, a: "c", cx: 1.88, b: true, pt: 12.6, y: 2.36, edges: "" }] },
    { h: 7.0, cells: [{ w: F13_W, t: "{title}", a: "c", cx: -0.23, b: true, pt: 12, y: 1.37, edges: "" }] },
    { h: 23.0, cells: [{ w: F13_W, lab: "@instructions:0", a: "jj", b: true, pt: 8.9, lh: 5.75, y: 6.09, ww: 171.4, edges: "" }] },
    { h: 3.44, cells: [none(F13_W)] },
  ],
  body: [
    {
      h: 4.18,
      cells: [
        { w: F13_NO, lab: `@table:${F13_GRADE_TABLE}:-1:0`, a: "c", b: true, pt: 8, vm: true },
        { w: F13_PARAM, lab: `@table:${F13_GRADE_TABLE}:-1:1`, a: "c", b: true, pt: 8, vm: true },
        { w: F13_W - F13_NO - F13_PARAM, lab: `@table:${F13_GRADE_TABLE}:-1:2`, a: "c", b: true, pt: 8, vm: true },
      ],
    },
    ...F13_GRADE_ROWS.map(
      (h, r): PaperRow => ({
        h,
        cells: [
          { w: F13_NO, lab: `@table:${F13_GRADE_TABLE}:${r}:0`, a: "c", pt: 8, vm: true },
          // (a parameter of two words breaks where the paper breaks it: "પ્રીન્ટ" over "ડીફોરમીટસ")
          { w: F13_PARAM, lab: `@table:${F13_GRADE_TABLE}:${r}:1`, a: "c", b: true, pt: 8.5, vm: true, lh: 4.2, ww: 18 },
          { w: F13_W - F13_NO - F13_PARAM, lab: `@table:${F13_GRADE_TABLE}:${r}:2`, x: 1.09, pt: 6.6, lh: 3.36, vm: true },
        ],
      })
    ),
    { h: 2.74, cells: [none(F13_W)] },
    // The boxes: three small tables of two lines, a label and its box on each.
    ...[
      ["itemCode", "poNumber", "date"],
      ["machine", "operator", "qaPerson"],
    ].map(
      (keys): PaperRow => ({
        h: 4.61,
        cells: [
          { w: F13_NO, lab: keys[0], b: true, pt: 8.2, x: 1.65, vm: true },
          { w: F13_PARAM, box: keys[0], x: 1 },
          none(17.12),
          { w: 17.16, lab: keys[1], b: true, pt: 8.2, x: 2.32, vm: true },
          { w: 23.5, box: keys[1], x: 1 },
          none(24.09),
          // ("QA પર્સન" runs on to a second line under its box's rule, as the paper prints it)
          keys[2] === "qaPerson"
            ? { w: 13.11, t: "", pt: 8.2, at: [{ t: "@label:qaPerson", y: 0.6, x: 0.81, b: true, wrap: true }] }
            : { w: 13.11, lab: keys[2], b: true, pt: 8.2, x: 0.81, vm: true },
          { w: 37.41, box: keys[2], x: 1 },
        ],
      })
    ),
    { h: 2.53, cells: [none(F13_W)] },
    {
      h: 7.62,
      cells: [
        { w: F13_NO + F13_PARAM, sentence: { before: "@orderLength", box: "orderLength", after: "", boxWidth: 12 }, b: true, pt: 8.2, x: 1.65, vm: true },
        none(81.87),
        { w: 50.52, sentence: { before: "@sampleQty", box: "sampleQty", after: "", boxWidth: 28 }, b: true, pt: 8.2, x: 2.41, vm: true },
      ],
    },
    { h: 2.28, cells: [none(F13_W)] },
    {
      h: 4.39,
      head: true,
      cells: [
        { w: F13_NO, lab: "@column:srNo", a: "c", b: true, pt: 8, vm: true },
        { w: F13_PARAM, lab: "@column:parameter", a: "c", b: true, pt: 8, vm: true },
        { w: 81.87, lab: "@column:testChart", a: "c", b: true, pt: 8, vm: true },
        { w: 13.11, lab: "@column:grade", a: "c", b: true, pt: 8, vm: true },
        { w: 37.41, lab: "@column:pass", a: "c", b: true, pt: 8, vm: true },
      ],
    },
    ...F13_TEST_ROWS.map(
      (h, ln): PaperRow => ({
        h,
        line: ln,
        cells: [
          { w: F13_NO, col: "srNo", ln, a: "c", pt: 8, vm: true },
          { w: F13_PARAM, col: "parameter", ln, a: "c", b: true, pt: 8.5, vm: true, lh: 4.2, ww: 18 },
          { w: 81.87, col: "testChart", ln, x: 1.69, pt: 6.2, lh: 3.04, vm: true },
          { w: 13.11, col: "grade", ln, a: "c" },
          // પાસ? is one cell down the six lines (the sheet's one answer, on the first line).
          ln === 0 ? { w: 37.41, col: "pass", ln: 0, a: "c", rs: 6 } : { w: 37.41, skip: true },
        ],
      })
    ),
    { h: 4.82, cells: [{ w: F13_W, sentence: { before: "@mlDescription", box: "mlDescription", after: "", boxWidth: 100 }, b: true, pt: 8.5, x: 0.35, vm: true }] },
    {
      h: 5.33,
      cells: [
        { w: 100.01, sentence: { before: "@overrideReason", box: "overrideReason", after: "", boxWidth: 50 }, b: true, pt: 8.5, x: 0.3, vm: true },
        { w: 74.61, sentence: { before: "@signOffName", box: "signOffName", after: "", boxWidth: 30 }, b: true, pt: 8.5, x: 0.3, vm: true },
      ],
    },
    {
      h: 6.25,
      cells: [
        { w: 100.01, sentence: { before: "@remarks", box: "remarks", after: "", boxWidth: 75 }, b: true, pt: 8.5, x: 0.45, vm: true },
        { w: 74.61, sentence: { before: "@qaSign", box: "qaSign", after: "", boxWidth: 55 }, b: true, pt: 8.5, x: 0.35, vm: true },
      ],
    },
  ],
  foot: [],
};

// ---------------------------------------------------------------------------
// The two Gujarati line clearance forms ("F-QC-15 Line Clearance format (2).jpg", source-documents/qc-originals-2026-10-13/:
// a scan of the A4 page at 300 dots to the inch, both forms on it, one table from the top form's title to the foot of the
// second): લાઈન કિલયરન્સ (the materials) and ક્વોલીટી શહી (the quality). Each form is a record of its own and prints on a
// page of its own, at the page's place of the top form. Its rules and its words' places are read in millimetres off the
// scan, its faces and sizes judged by eye: the title and the boxes ruled at the head (આઈટમ નં., પ્રો.નં. / પ્રોડકશન નં.,
// મશીનનું નામઃ–, તા.), the procedure across the page, the headings, each process down its lines with the operator's and
// QA's signatures once for it, QA's tick on each line, a blank line between the processes. The materials form's two
// lines of ક્વોલીટી ચેકીંગ stand in one ruled cell, each with its own tick. Neither page prints a format number.

/** A process of a line clearance form: its lines' heights (mm); `together`: its lines in one ruled cell (no rule between). */
interface LcProcess {
  lines: number[];
  together?: true;
  /** Where each line's words stand (mm down from its top), where not on its middle (the lines of one ruled cell). */
  ys?: number[];
}

interface LcSheet {
  /** The second column's key: the materials' "material", the quality's "parameter". */
  item: "material" | "parameter";
  /** The head's boxes: the second and third of the title's row, and the machine's row where the form has one. */
  boxes: [string, string];
  machineRow?: true;
  /** The procedure's row: its height, the size of its words, their pitch and where they start (mm down). */
  procedure: { h: number; pt: number; lh: number; y: number; over?: true; last?: true };
  processes: LcProcess[];
  /** The blank line between processes (mm), and where the items' words start (mm in). */
  gap: number;
  itemX: number;
}

const LC_COLS = [24.77, 48.1, 32.85, 32.59, 36.01];
const LC_W = 174.32;

function lineClearanceSheet(s: LcSheet): PaperTable {
  const big = { b: true as const, pt: 11.3 };
  const head: PaperRow[] = [
    {
      h: 6.17,
      cells: [
        { w: LC_COLS[0] + LC_COLS[1], t: "{title}", x: 19.15, y: 1.85, ...big, pt: 12 },
        { w: LC_COLS[2] + LC_COLS[3], sentence: { before: `@${s.boxes[0]}`, box: s.boxes[0], after: "", boxWidth: 38 }, x: 1.8, y: 1.85, ...big, pt: 11.8 },
        { w: LC_COLS[4], sentence: { before: `@${s.boxes[1]}`, box: s.boxes[1], after: "", boxWidth: 14 }, x: 1.55, y: 1.45, ...big, pt: 11.8 },
      ],
    },
    ...(s.machineRow
      ? [
          {
            h: 6.17,
            cells: [
              { w: LC_W - LC_COLS[4], sentence: { before: "@machineName", box: "machineName", after: "", boxWidth: 80 }, x: 1.56, y: 1.4, ...big, pt: 11.6 },
              { w: LC_COLS[4], sentence: { before: "@date", box: "date", after: "", boxWidth: 26 }, x: 0.97, y: 1.45, ...big, pt: 12 },
            ],
          },
        ]
      : []),
    {
      h: s.procedure.h,
      cells: [
        {
          w: LC_W,
          lab: "@instructions:0",
          a: s.procedure.last ? "jj" : "j",
          b: true,
          pt: s.procedure.pt,
          lh: s.procedure.lh,
          x: 1.39,
          ww: 170.6,
          // (three lines a little taller than their row, as Word sets them: on its middle, the row keeping its height)
          ...(s.procedure.over ? { vm: true as const, ov: true as const } : { y: s.procedure.y }),
        },
      ],
    },
  ];
  const headings: PaperRow = {
    h: 10.66,
    head: true,
    cells: [
      { w: LC_COLS[0], lab: "@column:process", x: 4.8, vm: true, ...big },
      { w: LC_COLS[1], lab: `@column:${s.item}`, a: "c", vm: true, ...big },
      { w: LC_COLS[2], lab: "@column:operatorSign", a: "c", vm: true, lh: 5.16, ww: 24, ...big },
      { w: LC_COLS[3], lab: "@column:qaChecked", a: "c", vm: true, ...big, pt: 12.2 },
      { w: LC_COLS[4], lab: "@column:qaSign", a: "c", cx: -1.2, vm: true, lh: 4.8, ww: 15, ...big },
    ],
  };
  const body: PaperRow[] = [headings];
  let ln = 0;
  s.processes.forEach((p, pi) => {
    if (pi > 0) body.push({ h: s.gap, cells: [{ w: LC_W, t: "" }] });
    const first = ln;
    const n = p.lines.length;
    p.lines.forEach((h, i) => {
      const together = p.together && i < n - 1 ? { open: "b" as const } : {};
      body.push({
        h,
        line: ln,
        cells: [
          // (a process of two lines on its cell's middle, at the paper's pitch, the lines keeping their heights)
          i === 0 ? { w: LC_COLS[0], col: "process", ln: first, rs: n, x: 4.8, vm: true, ov: true, lh: 5.9, ...big, pt: 11.6 } : { w: LC_COLS[0], skip: true },
          { w: LC_COLS[1], col: s.item, ln: ln, x: s.itemX, b: true, pt: 8.8, ...(p.ys ? { y: p.ys[i] } : { vm: true as const }), ...together },
          i === 0 ? { w: LC_COLS[2], col: "operatorSign", ln: first, rs: n, a: "c" } : { w: LC_COLS[2], skip: true },
          { w: LC_COLS[3], col: "qaChecked", ln: ln, a: "c", ...together },
          i === 0 ? { w: LC_COLS[4], col: "qaSign", ln: first, rs: n, a: "c" } : { w: LC_COLS[4], skip: true },
        ],
      });
      ln += 1;
    });
  });
  return { page: "portrait", left: 20.25, top: 15.26, font: "arial", pt: 11, numberOffPaper: true, head, body, foot: [] };
}

/** લાઈન કિલયરન્સ: the materials of the previous job, process by process. */
const LINE_CLEARANCE_MATERIALS = lineClearanceSheet({
  item: "material",
  boxes: ["itemNo", "poNo"],
  machineRow: true,
  procedure: { h: 14.29, pt: 9.0, lh: 5.0, y: 0, over: true },
  processes: [
    { lines: [5.41, 5.42, 5.41, 5.49, 5.41, 5.41] },
    { lines: [5.41, 5.49] },
    { lines: [7.65, 7.65], together: true, ys: [3.41, 1.17] },
    { lines: [5.41, 5.5] },
  ],
  gap: 5.16,
  itemX: 1.48,
});

/** ક્વોલીટી શહી: the new job's parameters, process by process. */
const LINE_CLEARANCE_QUALITY = lineClearanceSheet({
  item: "parameter",
  boxes: ["itemNo", "productionNo"],
  procedure: { h: 20.71, pt: 7.0, lh: 3.9, y: 4.2, last: true },
  processes: [{ lines: [5.41, 5.4, 5.5, 5.41, 5.41, 5.41] }, { lines: [5.49, 5.41, 5.41, 5.42] }, { lines: [5.41, 5.41, 5.41] }, { lines: [5.49, 5.24] }],
  gap: 5.16,
  itemX: 2.15,
});

export const QC_PAPER_TABLES: Record<string, PaperTable> = {
  "qc-coa-label": COA_LABEL,
  "qc-coa-sleeve": COA_SLEEVE,
  "qc-coa-corrugated": COA_CORRUGATED,
  "qc-calibration-master-list": MASTER_LIST,
  "qc-obsolete-artwork": OBSOLETE_ARTWORK,
  "qc-ruler-verification": RULER,
  "qc-ruler-verification-300": RULER,
  "qc-temperature-humidity": TEMPERATURE_HUMIDITY,
  "qc-temperature-sleeve": TEMPERATURE_SLEEVE,
  "qc-temperature": TEMPERATURE_HOT_ROOM,
  "qc-viscosity": VISCOSITY,
  "qc-test-reliability-label": RELIABILITY_LABEL,
  "qc-test-reliability-sleeve": RELIABILITY_SLEEVE,
  "qc-test-reliability-pouch": RELIABILITY_POUCH,
  "qc-inprocess-printing": IN_PROCESS,
  "qc-line-clearance-materials": LINE_CLEARANCE_MATERIALS,
  "qc-line-clearance-quality": LINE_CLEARANCE_QUALITY,
};

/**
 * A register's ruled line `r` as drawn: its cells for line r, and where the paper sets its lines in blocks side by side,
 * a blank of the gap and the next block's cells for line r + count, and so on (each cell's ln the record's line it holds).
 */
export function lineRow(form: PaperTable, r: number): PaperCell[] {
  const lines = form.lines!;
  const out: PaperCell[] = [];
  for (let b = 0; b < (lines.blocks ?? 1); b++) {
    if (b > 0) out.push({ w: lines.gap ?? 0, t: "", edges: "" });
    for (const c of lines.cells) out.push({ ...c, ln: r + b * lines.count });
  }
  return out;
}

/**
 * Whether the paper still fits the format as it stands: every box and column it draws is the format's, and every one the
 * format has is drawn. A format the plant has edited since (a column added or taken off, a box added: the format's
 * designer, Mitra) no longer matches the paper's cells, so its sheet is drawn as every grid is, nothing of it lost. A
 * paper that draws the format's printed lines one by one (F-QC-14's checks, a certificate's colours) fits while the format
 * prints as many lines as it draws: a line taken off or added is drawn as every grid is too.
 */
export function paperTableFits(
  form: PaperTable,
  layout: { headerFields: { key: string }[]; footerFields?: { key: string }[]; columns: { key: string }[]; rowMode?: { kind: string; rows?: unknown[] } }
): boolean {
  const cells = [...form.head, ...form.body, ...form.foot].flatMap((r) => r.cells).concat(form.lines?.cells ?? []);
  const inner = (c: PaperCell): { box?: string; col?: string; ln?: number }[] => [...(c.over ?? []), ...(c.over ?? []).flatMap((o) => o.pick ?? []), ...(c.pick ?? [])];
  const boxes = new Set(cells.flatMap((c) => [...(c.box ? [c.box] : c.sentence ? [c.sentence.box] : []), ...inner(c).flatMap((o) => (o.box ? [o.box] : []))]));
  const cols = new Set(cells.flatMap((c) => [...(c.col ? [c.col] : []), ...inner(c).flatMap((o) => (o.col ? [o.col] : []))]));
  const fields = [...layout.headerFields, ...(layout.footerFields ?? [])].map((f) => f.key);
  const columns = layout.columns.map((c) => c.key);
  const lns = cells.flatMap((c) => [...(c.col && c.ln !== undefined ? [c.ln] : []), ...inner(c).flatMap((o) => (o.col && o.ln !== undefined ? [o.ln] : []))]);
  if (!form.lines && lns.length > 0 && layout.rowMode?.kind === "fixedRows" && layout.rowMode.rows?.length !== Math.max(...lns) + 1) return false;
  // (what the paper has no place for is the format's still, and is not looked for on the paper: PaperTable.offPaper)
  const off = new Set("offPaper" in form ? (form.offPaper ?? []) : []);
  const wanted = fields.filter((k) => !off.has(k));
  const wantedCols = columns.filter((k) => !off.has(k));
  if (off.size > 0 || form.ownWords) return wanted.every((k) => boxes.has(k)) && wantedCols.every((k) => cols.has(k)) && [...boxes].every((k) => fields.includes(k)) && [...cols].every((k) => columns.includes(k));
  return fields.length === boxes.size && fields.every((k) => boxes.has(k)) && columns.length === cols.size && columns.every((k) => cols.has(k));
}

/** The paper a document is drawn as, row by row, or undefined (every other document is drawn as it was). */
// (and a format made from a Word file, whose paper is kept with the format: REQUIREMENTS §324)
// (the page as issued; paperTableFor is the one in force, as designed in Indexing: §412)
export const issuedPaperFor = (documentId: string): PaperTable | undefined =>
  QC_PAPER_TABLES[documentId] ?? HR_PAPER_TABLES[documentId] ?? MNT_PAPER_TABLES[documentId] ?? MKT_PAPER_TABLES[documentId] ?? SYS_PAPER_TABLES[documentId] ?? (documentId === "sys-audit-plan" ? AUDIT_PLAN_PAPER : undefined) ?? PRD_SLEEVE_PAPERS[documentId] ?? DRIVE_PAPERS[documentId] ?? (documentId === QC_PORTABLE_ITEMS_ID ? QC_PORTABLE_ITEMS_PAPER : undefined) ?? (documentId === QC_CURING_TIME_ID ? QC_CURING_TIME_PAPER : undefined) ?? PRD_PAPERS_350[documentId] ?? LAMINATION_QC_PAPERS_350[documentId] ?? SYS_PAPERS_352[documentId] ?? PUR_PAPERS_353[documentId] ?? STR_PAPERS_353[documentId] ?? QC_PAPERS_370[documentId] ?? SYS_PAPERS_354[documentId] ?? SYS_PAPERS_490[documentId] ?? DISP_PAPERS_355[documentId] ?? MKT_PAPERS_355[documentId] ?? HR_PAPERS_357[documentId] ?? formatEditFor(documentId)?.paper;
/** The page in force at `asOf` (now when not given): the one designed in Indexing, or the issued one. */
export const paperTableFor = (documentId: string, asOf?: string): PaperTable | undefined => pageDesignFor(documentId, asOf)?.paper ?? issuedPaperFor(documentId);

/** The paper as the page draws it now, with the record's own rows (§246): what the download is cut from. */
const SHOWN_PAPER = new Map<string, PaperTable>();
export const setShownPaperTable = (documentId: string, form: PaperTable): void => void SHOWN_PAPER.set(documentId, form);
export const shownPaperTable = (documentId: string): PaperTable | undefined => SHOWN_PAPER.get(documentId) ?? paperTableFor(documentId);

/** The margin a paper printed to fill the A4 page keeps at its left and top (PaperTable.fillA4): every document's 12 mm. */
export const A4_MARGIN_MM = 12;

/**
 * Where a paper stands on its printed page and how much bigger it is drawn there: its own place at its own size, or - a
 * paper printed to fill the A4 page (PaperTable.fillA4; or `fill`, which the sheet passes for every paper of a document
 * that fills its page, REQUIREMENTS §194) - A4_MARGIN_MM from the page's left and top edges, drawn so its width is the
 * page's less that margin each side, unless that would take it past the page's foot (4 mm kept clear).
 */
/** Where the page's own frame stands on the printed A4 page (mm from its edges). It is not drawn on the screen. */
export function paperFrameStyle(form: PaperTable, print: { left: number; top: number; scale: number }): Record<string, string> {
  const f = form.pageFrame!;
  const [pageW, pageH] = form.page === "portrait" ? [210, 297] : [297, 210];
  // (never inside the outer edge of the sheet, which a printer cannot print)
  // (8 mm: at 6 the border of F/HR/05, 06 and 10 stood where many printers cannot print, §285)
  const x = Math.max(8, print.left - f.l * print.scale);
  const y = Math.max(8, print.top - f.t * print.scale);
  return {
    "--pf-px": String(x),
    "--pf-py": String(y),
    "--pf-pw": String(Math.min(f.w * print.scale, pageW - 2 * x)),
    "--pf-ph": String(Math.min(f.h * print.scale, pageH - y - 8)),
  };
}

/**
 * How much taller the record's words make the paper's growing boxes than drawn (PaperTable.fitGrown, §408): each line
 * written, and each a long one wraps to, at the box's line height.
 */
function grownBy(form: PaperTable, value: (box: string) => string): number {
  let more = 0;
  for (const r of [...form.head, ...form.body, ...form.foot]) {
    let rowMore = 0;
    for (const c of r.cells) {
      if (!c.grow || !c.box) continue;
      const text = value(c.box);
      if (!text) continue;
      const lh = c.lh ?? 4.7;
      // (Calibri's letters are about half their size wide: 1 pt = 0.3528 mm)
      const perLine = Math.max(1, Math.floor((c.w - 2 * (c.x ?? 1.5)) / ((c.pt ?? form.pt ?? 10) * 0.3528 * 0.5)));
      const lines = text.split("\n").reduce((a, l) => a + Math.max(1, Math.ceil(l.length / perLine)), 0);
      rowMore = Math.max(rowMore, lines * lh + 2 * (c.y ?? 0.8) - r.h);
    }
    more += Math.max(0, rowMore);
  }
  return more;
}

export function paperTablePrint(form: PaperTable, fill: boolean = !!form.fillA4, value?: (box: string) => string): { left: number; top: number; scale: number } {
  if (!fill) return { left: form.left, top: form.top, scale: 1 };
  const [pageW, pageH] = form.page === "portrait" ? [210, 297] : [297, 210];
  const width = form.head[0]?.cells.reduce((a, c) => a + c.w, 0) ?? pageW;
  const height =
    [...form.head, ...form.body, ...form.foot].reduce((a, r) => a + r.h, 0) +
    (form.lines ? form.lines.h * form.lines.count : 0) +
    (form.fitGrown && value ? grownBy(form, value) : 0);
  // An HR paper keeps its margin at the foot of every page too (§277), and each page it draws for itself fits inside them.
  const room = (form.clearFoot ? pageH - A4_MARGIN_MM - 13 : form.ownWords ? pageH - A4_MARGIN_MM - 10 : pageH - A4_MARGIN_MM - 6) - (form.fitSlack ?? 0);
  const pages: number[] = [0];
  for (const r of [...form.head, ...form.body, ...form.foot]) {
    if (r.pb) pages.push(0);
    pages[pages.length - 1] += r.h;
  }
  const tallest = form.ownWords && form.flows && pages.length > 1 ? room / Math.max(...pages) : Infinity;
  const scale = Math.floor(Math.min((pageW - 2 * A4_MARGIN_MM) / width, form.flows ? tallest : room / height) * 1000) / 1000;
  // (an HR paper held by the page's height stands in the middle of its width: F/HR/14 was 12 mm from the left, 42 from the right, §285)
  const left = form.ownWords ? Math.max(A4_MARGIN_MM, Math.round(((pageW - width * scale) / 2) * 100) / 100) : A4_MARGIN_MM;
  return { left, top: A4_MARGIN_MM, scale };
}
