import type { Cell, ExportBlock, PaperCellSpec } from "./documentExport";
import { wrappedHeight } from "./calibrationExcel";

// F/HR/17 - THE DAILY PEST CONTROL MONITORING REGISTER, DOWNLOADED AS WORD AND AS EXCEL AS ITS PAGES ARE PRINTED (the owner,
// 31-Oct-2026, and 1-Jan-2027 of both files opened: "it is not proper so do fix it", REQUIREMENTS §492). The register on the
// page (components/records/DailyRegisterSheet.tsx) is three A4 portrait pages, each under its header box (the company, the
// title underlined, "Format No.: | Rev No: | Date: | Page No.:"): page 1 the two instructions and the table of the ten check
// points, as close as the screen shows them (§495); page 2 the days 1-19; page 3 the days from the 20th and the SUMMARY OF
// ACTIONS TAKEN, these two filled to their foot, as they print. DATE, TIME OF CHECKING and CHECKER stand down both heading rows and the CHECK POINTS heading across the
// ten; a closed day is H O L I D A Y and its reason across the ten. The words and bound values are the page's, so a file
// edited in Word or Excel reads back as every download does. A single day's record is not this page and downloads as before.

export const DAILY_PEST = "daily-pest-monitoring";
/** The register's page margins (pt): the 12 mm the page prints with. */
export const REGISTER_MARGINS = { top: 34, right: 34, bottom: 34, left: 34 };

const WIDTH = 527; // A4 portrait less its 12 mm margins, in points
const PAGE = 754; // ...and its height, less what Word adds to its rows' edges, so no page runs over onto another
const FACE = "Calibri"; // the face the register prints in
const HAIR = 4; // half a point, in eighths
const NONE: PaperCellSpec["borders"] = [0, 0, 0, 0];
const SHADE = "#D9D9D9"; // the page's grey headings
// Every table's edges fall on the same few lines, so the Excel sheet has no sliver columns between them.
const GRID = [36, ...Array.from({ length: 10 }, () => 29.5), 86, 110];
const BAND = [124.5, 147.5, 145, 110];
const SUMMARY = [95, 177, 145, 110];
const POINTS = [65.5, 461.5];
const HEADER = [36, 26, 26];
const GAP = 10;
const HEAD = 26; // a heading row
const POINT = 28.5; // a check point's line: the screen's 38 px (§495)
type Text = Extract<ExportBlock, { kind: "text" }>;
type Table = Extract<ExportBlock, { kind: "table" }>;
type Paper = Extract<ExportBlock, { kind: "paper" }>;
type Row = Paper["rows"][number];

const text = (c: Cell | undefined): string => (c?.text ?? "").trim();
const quarter = (pt: number): number => Math.floor(pt * 4) / 4;
const tall = (rows: Row[]): number => rows.reduce((sum, r) => sum + (r.height ?? 0), 0);
const isTitle = (b: ExportBlock | undefined): b is Text => b?.kind === "text" && !!b.title;
const isGrid = (b: ExportBlock): b is Table => b.kind === "table" && !b.band && /^Check points/i.test(text(b.rows[0]?.[1]));
const isPoints = (b: ExportBlock): b is Table => b.kind === "table" && !b.band && /^Sr\. No/i.test(text(b.rows[0]?.[0])) && /^Check Point$/i.test(text(b.rows[0]?.[1]));
const isSummary = (b: ExportBlock): b is Table => b.kind === "table" && !b.band && /^Date of observation/i.test(text(b.rows[0]?.[0]));

/** The height of each line sharing `room`: a line whose words need more than its share takes what they need, the others the rest. */
function shared(needs: number[], room: number, least: number): number[] {
  let each = room / Math.max(1, needs.length);
  for (let i = 0; i < needs.length; i++) {
    const more = needs.filter((n) => n > each);
    const rest = (room - more.reduce((a, n) => a + n, 0)) / Math.max(1, needs.length - more.length);
    if (rest >= each) break;
    each = rest;
  }
  return needs.map((n) => Math.max(least, quarter(each), n));
}

function cell(c: Cell | undefined, size: number, bold: boolean, align: PaperCellSpec["align"], more: Partial<PaperCellSpec> = {}): PaperCellSpec {
  return { ...(c ?? { text: "" }), size, bold, align, valign: "center", font: FACE, borders: [HAIR, HAIR, HAIR, HAIR], ...more };
}

/** The header box every page stands under: the company, the title (underlined), the band of four, each its label and its value. */
function header(company: string, title: string, band: Cell[], first: boolean): Paper {
  const pairs: Cell[] = [];
  for (let i = 0; i + 1 < band.length && pairs.length < 4; i += 2) {
    const label = `${text(band[i])} `;
    const v = band[i + 1] ?? { text: "" };
    pairs.push({ text: `${label}${v.text}`, ...(v.parts ? { parts: [{ text: label }, ...v.parts] } : {}) });
  }
  const rows: Row[] = [
    { height: HEADER[0], cells: [cell({ text: company }, 31, true, "center", { colSpan: 4 })] },
    { height: HEADER[1], cells: [cell({ text: title }, 25, true, "center", { colSpan: 4, underline: true })] },
    { height: HEADER[2], cells: BAND.map((_, i) => cell(pairs[i], 22, false, "left")) },
  ];
  return { kind: "paper", widths: BAND, rows, spaceAfter: GAP, ...(first ? {} : { pageBreakBefore: true }) };
}

/** Page 1's instructions: lines of words without rules, each as tall as it wraps. */
function words(lines: string[]): Paper {
  return {
    kind: "paper",
    widths: [WIDTH],
    rows: lines.map((l) => ({ height: quarter(wrappedHeight(l, WIDTH - 11, 23, 0.5) + 5), cells: [cell({ text: l }, 23, true, "left", { borders: NONE })] })),
    spaceAfter: GAP,
  };
}

/**
 * The ten check points: the shaded heading, then each point's number and words, a line as tall as the screen's (the owner,
 * 1-Jan-2027, §495: "there is so much space in between question"); they had shared all that the page had left.
 */
function points(table: Table): Paper {
  const lines = table.rows.slice(Math.max(1, table.headerRows));
  // Every line alike, as on the screen: as tall as the one that needs the most (Calibri's letters are 0.46 of their size wide).
  const each = Math.max(POINT, ...lines.map((r) => quarter(wrappedHeight(text(r[1]), POINTS[1] - 11, 22, 0.46))));
  return {
    kind: "paper",
    widths: POINTS,
    spaceAfter: 1,
    rows: [
      { height: HEAD, cells: POINTS.map((_, i) => cell({ text: text(table.rows[0]?.[i]) }, 20, true, "center", { fill: SHADE, borders: NONE })) },
      ...lines.map((r) => ({
        height: each,
        cells: [cell(r[0], 22, true, "center", { borders: NONE }), cell(r[1], 22, false, "left", { borders: NONE })],
      })),
    ],
  };
}

/** The day grid, its lines sharing the page's room: DATE, the ten check points, TIME OF CHECKING, CHECKER. */
function grid(table: Table, room: number, spaceAfter: number): Paper {
  const head = table.rows[0] ?? [];
  const heading = (c: Cell | undefined, more: Partial<PaperCellSpec> = {}) => cell({ text: text(c) }, 20, true, "center", { fill: SHADE, ...more });
  const rows: Row[] = [
    // Centred over the ten, as the paper's and the page's (the owner, 7-Nov-2026, §198).
    { height: HEAD, cells: [heading(head[0], { vMerge: "restart" }), heading(head[1], { colSpan: 10 }), heading(head[11], { vMerge: "restart" }), heading(head[12], { vMerge: "restart" })] },
    {
      height: HEAD,
      cells: [
        heading(undefined, { vMerge: "continue" }),
        ...Array.from({ length: 10 }, (_, k) => heading(table.rows[1]?.[k + 1])),
        heading(undefined, { vMerge: "continue" }),
        heading(undefined, { vMerge: "continue" }),
      ],
    },
  ];
  const days: { needs: number; cells: PaperCellSpec[] }[] = [];
  for (const r of table.rows.slice(Math.max(2, table.headerRows))) {
    const row = Array.from({ length: 13 }, (_, i) => r[i] ?? { text: "" });
    // (the day's reason is written after the word since §181: "HOLIDAY — Weekly off")
    const holiday = /^H\s*O\s*L\s*I\s*D\s*A\s*Y\b(.*)$/is.exec(text(row[1]));
    const closed = holiday ? `H O L I D A Y${holiday[1]}` : "";
    const checks = holiday ? [cell({ text: closed }, 21, true, "center", { colSpan: 10 })] : row.slice(1, 11).map((c) => cell(c, 21, false, "center"));
    const cells = [cell(row[0], 21, true, "right"), ...checks, cell(row[11], 21, false, "center"), cell(row[12], 21, false, "center")];
    const needs = Math.max(wrappedHeight(closed, 295, 21), wrappedHeight(text(row[11]), GRID[11], 21), wrappedHeight(text(row[12]), GRID[12], 21));
    days.push({ needs, cells });
  }
  const heights = shared(days.map((d) => d.needs), room - 2 * HEAD, 20);
  rows.push(...days.map((d, i) => ({ height: heights[i], cells: d.cells })));
  return { kind: "paper", widths: GRID, rows, spaceAfter, cellPad: 60 };
}

/** The SUMMARY OF ACTIONS TAKEN IF PEST OBSERVED: its shaded heading over its table, in one box. */
function summary(heading: string, table: Table | undefined): Paper {
  const rows: Row[] = [{ height: HEAD, cells: [cell({ text: heading }, 21, true, "left", { fill: SHADE, colSpan: 4 })] }];
  if (table) {
    rows.push({ height: HEAD, cells: SUMMARY.map((_, i) => cell({ text: text(table.rows[0]?.[i]) }, 20, true, "left", { fill: SHADE })) });
    for (const r of table.rows.slice(Math.max(1, table.headerRows))) {
      const row = SUMMARY.map((_, i) => r[i] ?? { text: "" });
      rows.push({ height: Math.max(30, ...row.map((c, i) => wrappedHeight(text(c), SUMMARY[i] - 7, 21))), cells: row.map((c) => cell(c, 21, false, "left")) });
    }
  }
  return { kind: "paper", widths: SUMMARY, rows, spaceAfter: 1, cellPad: 60 };
}

/** The register's pages as Word tables, or null where the blocks are not the monthly register (a single day's record). */
export function dailyPestRegister(blocks: ExportBlock[]): ExportBlock[] | null {
  if (!blocks.some(isGrid)) return null;
  // A page starts at the company's name followed by the page's title.
  const starts = blocks.flatMap((b, i) => (isTitle(b) && isTitle(blocks[i + 1]) ? [i] : []));
  if (starts.length === 0) return null;
  const out: ExportBlock[] = [];
  starts.forEach((start, p) => {
    const part = blocks.slice(start, starts[p + 1] ?? blocks.length);
    const band = part.find((b): b is Table => b.kind === "table" && !!b.band)?.rows[0] ?? [];
    const top = header((part[0] as Text).text, (part[1] as Text).text, band, p === 0);
    const texts = part.slice(2).flatMap((b) => (b.kind === "text" && b.text.trim() ? [b.text.trim()] : []));
    const heading = texts.find((t) => /^SUMMARY OF ACTIONS/i.test(t));
    const lines = texts.filter((t) => t !== heading);
    const said = lines.length ? words(lines) : undefined;
    const actions = part.find(isSummary);
    const below = actions || heading ? summary(heading ?? "SUMMARY OF ACTIONS TAKEN IF PEST OBSERVED", actions) : undefined;
    // What the page's days have to share: all that its other tables leave.
    const room = PAGE - tall(top.rows) - GAP - (said ? tall(said.rows) + GAP : 0) - (below ? tall(below.rows) + GAP : 0);
    out.push(top);
    if (said) out.push(said);
    for (const b of part) {
      if (isPoints(b)) out.push(points(b));
      else if (isGrid(b)) out.push(grid(b, room, below ? GAP : 1));
    }
    if (below) out.push(below);
  });
  return out;
}
