// THE PAGE OF A FORMAT, CHANGED FROM INDEXING (REQUIREMENTS §412; the owner, 30-Nov-2026: "all the formats should be totally
// editable from indexing ... i dont have to come back to the backened to make any of the change").
//
// A format drawn as its paper is a list of rows and cells (data/seed/qcPaperTables.ts). They could only be changed in the
// code; now the super admin changes them in the page designer (indexing/PageDesigner.tsx) and the page as changed is kept
// here: its lines, gaps, heights, widths, words, boxes, page breaks and how it fits A4.
//
//   * SAVED AS AN INDEX VERSION, compared, restored and reset like every other change. Each page has a timeline, and a
//     SIGNED RECORD KEEPS THE PAGE IT WAS SIGNED ON.
//   * A ROW AND A CELL KEEP THEIR PLACE (PaperRow.rk, PaperCell.pk) however the page is rearranged: a record knows its
//     typed-over words and the rows it put in or took off by that place.
//   * NOTHING A RECORD HOLDS IS LOST. A box taken off the page stays on the format (PaperTable.offPaper); one added gets a
//     key nothing has had before. A box that must be filled before a record is submitted cannot be taken off.

import type { LogColumn, LogHeaderField, LogSheetLayout } from "../frontend/src/types";
import type { PaperCell, PaperRow, PaperTable } from "../frontend/src/data/seed/qcPaperTables";
import { readIndexState, type IndexState } from "./indexState";

export interface PageDesign {
  paper: PaperTable;
  /** Boxes and columns added with the page, laid over the format's own. */
  fields?: LogHeaderField[];
  columns?: LogColumn[];
}

/** A page from a moment on (null = back to the issued one). */
export interface PageEntry {
  design: PageDesign | null;
  since: string;
  by: string;
  version: number;
}

/** A format drawn on more than one page keeps each by itself: "sys-objectives#H2". */
export const documentOfPage = (pageKey: string): string => pageKey.split("#")[0];

export function pageEntryFor(pageKey: string, asOf?: string, state: IndexState = readIndexState()): PageEntry | undefined {
  const timeline = state.pages?.[pageKey];
  if (!timeline?.length) return undefined;
  if (!asOf) return timeline[timeline.length - 1];
  let found: PageEntry | undefined;
  for (const e of timeline) if (e.since <= asOf) found = e;
  return found;
}

/** The page as designed in Indexing, in force at `asOf` (now when not given); undefined while it is the issued one. */
export const pageDesignFor = (pageKey: string, asOf?: string, state: IndexState = readIndexState()): PageDesign | undefined => pageEntryFor(pageKey, asOf, state)?.design ?? undefined;

/** Whether any page of this format was ever designed (its Word and Excel are then drawn from the page, not the old file). */
export const hasPageDesign = (documentId: string): boolean => {
  const pages = readIndexState().pages;
  return !!pages && Object.keys(pages).some((k) => documentOfPage(k) === documentId && pages[k].length > 0);
};

const layouts = new WeakMap<LogSheetLayout, { entry: PageDesign; out: LogSheetLayout }>();

/** The layout with the boxes and columns a page design added; the same object when it added none. */
export function withDesignFields(layout: LogSheetLayout, design: PageDesign | undefined): LogSheetLayout {
  if (!design?.fields?.length && !design?.columns?.length) return layout;
  const known = layouts.get(layout);
  if (known?.entry === design) return known.out;
  const taken = new Set([...layout.headerFields, ...(layout.footerFields ?? [])].map((f) => f.key));
  const cols = new Set(layout.columns.map((c) => c.key));
  const fields = (design.fields ?? []).filter((f) => !taken.has(f.key));
  const columns = (design.columns ?? []).filter((c) => !cols.has(c.key));
  const out =
    fields.length || columns.length
      ? { ...layout, ...(fields.length ? { footerFields: [...(layout.footerFields ?? []), ...fields] } : {}), ...(columns.length ? { columns: [...layout.columns, ...columns] } : {}) }
      : layout;
  layouts.set(layout, { entry: design, out });
  return out;
}

export function withPageFields(documentId: string, layout: LogSheetLayout | undefined, asOf?: string): LogSheetLayout | undefined {
  return layout ? withDesignFields(layout, pageDesignFor(documentId, asOf)) : layout;
}

// ---------------------------------------------------------------------------------------------------------------------
// the page being changed

export type PartName = "head" | "body" | "lines" | "foot";
export interface Loc {
  part: PartName;
  r: number;
  c: number;
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const round = (n: number): number => Math.round(n * 100) / 100;
const NEAR = 0.36;
let minted = 0;
const uid = (): string => `n${Date.now().toString(36)}${(minted++).toString(36)}`;

/** Every row and cell marked with its place on the issued page. */
export function withPlaces(form: PaperTable): PaperTable {
  const out = copy(form);
  const mark = (rows: PaperRow[], row0: number) =>
    rows.forEach((r, i) => {
      r.rk ??= String(row0 + i);
      r.cells.forEach((c, ci) => void (c.pk ??= `${row0 + i}:${ci}`));
    });
  mark(out.head, 0);
  mark(out.body, out.head.length);
  mark(out.foot, out.head.length + out.body.length + (out.lines?.count ?? 0));
  return out;
}

/** Where a drawn cell ("12:3", data-pt-cell) is on the page. */
export function locate(form: PaperTable, place: string): Loc | null {
  const [n, c] = place.split(":").map(Number);
  if (!Number.isInteger(n) || !Number.isInteger(c)) return null;
  const body = form.head.length;
  const lines = body + form.body.length;
  const foot = lines + (form.lines?.count ?? 0);
  const at: Loc =
    n < body ? { part: "head", r: n, c } : n < lines ? { part: "body", r: n - body, c } : n < foot ? { part: "lines", r: 0, c } : { part: "foot", r: n - foot, c };
  return cellAt(form, at) ? at : null;
}

/** How a cell of the page is drawn (its data-pt-cell; a register's line: its first). */
export function placeOf(form: PaperTable, loc: Loc): string {
  const row0 = loc.part === "head" ? 0 : loc.part === "body" ? form.head.length : loc.part === "lines" ? form.head.length + form.body.length : form.head.length + form.body.length + (form.lines?.count ?? 0);
  return `${row0 + loc.r}:${loc.c}`;
}

const rowsOf = (form: PaperTable, part: PartName): PaperRow[] => (part === "lines" ? (form.lines ? [form.lines as unknown as PaperRow] : []) : form[part]);
export const rowAt = (form: PaperTable, loc: Loc): PaperRow | undefined => rowsOf(form, loc.part)[loc.r];
export const cellAt = (form: PaperTable, loc: Loc): PaperCell | undefined => rowAt(form, loc)?.cells[loc.c];
const allRows = (form: PaperTable): PaperRow[] => [...form.head, ...form.body, ...rowsOf(form, "lines"), ...form.foot];
const startOf = (row: PaperRow, c: number): number => round(row.cells.slice(0, c).reduce((a, x) => a + x.w, 0));
export const tableWidth = (form: PaperTable): number => round(Math.max(0, ...allRows(form).map((r) => startOf(r, r.cells.length))));

const indexAt = (row: PaperRow | undefined, x: number): number => {
  if (!row) return -1;
  let at = 0;
  for (let i = 0; i < row.cells.length; i++) {
    if (Math.abs(at - x) < NEAR) return i;
    at += row.cells[i].w;
  }
  return -1;
};

/** The cell that runs down over the skipped cell at `x` of row `r`. */
function ownerOf(rows: PaperRow[], r: number, x: number): PaperCell | null {
  for (let j = r - 1; j >= 0; j--) {
    const i = indexAt(rows[j], x);
    const cell = i >= 0 ? rows[j].cells[i] : undefined;
    if (!cell) return null;
    if (!cell.skip) return (cell.rs ?? 1) > r - j ? cell : null;
  }
  return null;
}

const blankLike = (c: PaperCell, w = c.w): PaperCell => ({
  w,
  t: "",
  pk: uid(),
  ...(c.edges !== undefined ? { edges: c.edges } : {}),
  ...(c.pt !== undefined ? { pt: c.pt } : {}),
  ...(c.f !== undefined ? { f: c.f } : {}),
  ...(c.x !== undefined ? { x: c.x } : {}),
  ...(c.y !== undefined ? { y: c.y } : {}),
  ...(c.lh !== undefined ? { lh: c.lh } : {}),
  ...(c.vm ? { vm: true as const } : {}),
});

/** Every cell says which of its lines are ruled (a page ruled as one full grid says none), so that any line can go. */
export function withCellLines(form: PaperTable): PaperTable {
  if (form.rules === "cells") return form;
  const out = copy(form);
  for (const part of ["head", "body", "foot"] as const) {
    const rows = out[part];
    rows.forEach((row) => row.cells.forEach((c, i) => void (c.edges = ["l", "t", "r", "b"].filter((e) => !c.open?.includes(e) && !(e === "l" && row.cells[i - 1]?.open?.includes("r"))).join(""))));
    rows.forEach((row, r) =>
      row.cells.forEach((c, i) => {
        if (!c.open?.includes("b")) return;
        const under = rows[r + (c.rs ?? 1)];
        const at = indexAt(under, startOf(row, i));
        if (at >= 0) under.cells[at].edges = (under.cells[at].edges ?? "ltrb").replace("t", "");
      })
    );
  }
  out.lines?.cells.forEach((c) => void (c.edges ??= "ltrb"));
  out.rules = "cells";
  return out;
}

export function patchCell(form: PaperTable, loc: Loc, change: Partial<PaperCell>): PaperTable {
  const out = copy(form);
  const cell = cellAt(out, loc);
  if (!cell) return form;
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) delete (cell as unknown as Record<string, unknown>)[k];
    else (cell as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** One line of a cell ruled or not; the same line of the cell beside, above or under it goes with it. */
export function setLine(form: PaperTable, loc: Loc, edge: "l" | "t" | "r" | "b", on: boolean): PaperTable {
  const out = copy(withCellLines(form));
  const put = (c: PaperCell | undefined, e: string) => {
    if (c) c.edges = ["l", "t", "r", "b"].filter((k) => (k === e ? on : (c.edges ?? "ltrb").includes(k))).join("");
  };
  const row = rowAt(out, loc);
  const cell = cellAt(out, loc);
  if (!row || !cell) return form;
  put(cell, edge);
  const x0 = startOf(row, loc.c);
  const x1 = round(x0 + cell.w);
  if (edge === "l") put(row.cells[loc.c - 1], "r");
  if (edge === "r") put(row.cells[loc.c + 1], "l");
  if (edge === "t" || edge === "b") {
    // (a register's line is drawn again and again: its top is the line before its bottom)
    if (loc.part === "lines") put(cell, edge === "t" ? "b" : "t");
    const list: PaperRow[] = [...out.head, ...out.body, ...rowsOf(out, "lines"), ...out.foot];
    const at = list.indexOf(row);
    const other = list[edge === "t" ? at - 1 : at + (cell.rs ?? 1)];
    other?.cells.forEach((c, i) => {
      const s = startOf(other, i);
      if (!on ? s < x1 - NEAR && s + c.w > x0 + NEAR && s >= x0 - NEAR && s + c.w <= x1 + NEAR : false) put(c, edge === "t" ? "b" : "t");
    });
    if (!on && other) {
      // A wider cell beside it would still rule this line: it gives the line up, and the rest of its neighbours keep theirs.
      const i = other.cells.findIndex((c, k) => startOf(other, k) <= x0 + NEAR && startOf(other, k) + c.w >= x1 - NEAR && c.w > cell.w + NEAR);
      if (i >= 0) {
        const wide = other.cells[i];
        const ruled = (wide.edges ?? "ltrb").includes(edge === "t" ? "b" : "t");
        put(wide, edge === "t" ? "b" : "t");
        row.cells.forEach((c, k) => {
          if (ruled && k !== loc.c && !c.skip && startOf(row, k) >= startOf(other, i) - NEAR && startOf(row, k) + c.w <= startOf(other, i) + wide.w + NEAR && !(c.edges ?? "ltrb").includes(edge)) c.edges = `${c.edges ?? ""}${edge}`;
        });
      }
    }
  }
  return out;
}

export function patchRow(form: PaperTable, loc: Loc, change: Partial<Pick<PaperRow, "h" | "pb" | "head" | "stays">>): PaperTable {
  const out = copy(form);
  const row = rowAt(out, loc);
  if (!row) return form;
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined || (v as unknown) === false) delete (row as unknown as Record<string, unknown>)[k];
    else (row as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}

export function patchPage(form: PaperTable, change: Partial<Pick<PaperTable, "page" | "left" | "top" | "pt" | "font" | "fillA4" | "clearFoot" | "flows" | "fitSlack" | "fitGrown">>): PaperTable {
  const out = copy(form) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined || (v as unknown) === false) delete out[k];
    else out[k] = v;
  }
  return out as unknown as PaperTable;
}

export function setLineCount(form: PaperTable, count: number): PaperTable {
  if (!form.lines) return form;
  return { ...copy(form), lines: { ...copy(form.lines), count: Math.max(1, Math.min(200, Math.round(count))) } };
}

/**
 * A cell made this wide: the line between it and the next one (for the last cell, the one before) moves, on every row that
 * has that line, so the page's columns stay straight. Never under 2 mm.
 */
export function setCellWidth(form: PaperTable, loc: Loc, width: number): PaperTable {
  const out = copy(form);
  const row = rowAt(out, loc);
  const cell = cellAt(out, loc);
  if (!row || !cell || row.cells.length < 2) return form;
  const last = loc.c === row.cells.length - 1;
  const edge = last ? startOf(row, loc.c) : round(startOf(row, loc.c) + cell.w);
  let d = last ? cell.w - width : width - cell.w;
  const pairs: [PaperCell, PaperCell][] = [];
  for (const r of allRows(out)) for (let i = 0; i + 1 < r.cells.length; i++) if (Math.abs(startOf(r, i + 1) - edge) < NEAR) pairs.push([r.cells[i], r.cells[i + 1]]);
  for (const [a, b] of pairs) d = Math.max(Math.min(0, 2 - a.w), Math.min(Math.max(0, b.w - 2), d));
  if (Math.abs(d) < 0.005) return form;
  for (const [a, b] of pairs) {
    a.w = round(a.w + d);
    b.w = round(b.w - d);
  }
  return out;
}

/** The whole table made this wide, each column its share. */
export function setTableWidth(form: PaperTable, width: number): PaperTable {
  const now = tableWidth(form);
  if (!(width > 20) || !(now > 0)) return form;
  const k = width / now;
  const out = copy(form);
  for (const r of allRows(out)) {
    let x = 0;
    let to = 0;
    for (const c of r.cells) {
      x += c.w;
      const end = round(x * k);
      c.w = round(end - to);
      to = end;
    }
  }
  return out;
}

/** An empty row put in above or under this one: a gap with no lines, or one ruled as this row is. */
export function insertRow(form: PaperTable, loc: Loc, where: "above" | "below", kind: "gap" | "same"): PaperTable {
  if (loc.part === "lines") return form;
  const out = copy(kind === "gap" ? withCellLines(form) : form);
  const rows = out[loc.part];
  const like = rows[loc.r];
  if (!like) return form;
  const at = where === "above" ? loc.r : loc.r + 1;
  // A cell running down past this place runs down over the new row too.
  const next = rows[at];
  const over = (next?.cells ?? []).map((c, i) => (c.skip ? ownerOf(rows, at, startOf(next, i)) : null));
  const crossed = over.some(Boolean);
  let cells: PaperCell[];
  if (crossed) {
    cells = next.cells.map((c, i) => (over[i] ? { w: c.w, skip: true, pk: uid(), ...(c.edges !== undefined ? { edges: c.edges } : {}) } : { ...blankLike(c), ...(kind === "gap" ? { edges: "" } : {}) }));
    new Set(over).forEach((o) => o && (o.rs = (o.rs ?? 1) + 1));
  } else cells = kind === "gap" ? [{ w: startOf(like, like.cells.length), t: "", edges: "", pk: uid() }] : like.cells.map((c) => blankLike(c));
  const row: PaperRow = { h: kind === "gap" ? 5 : like.h, cells, rk: uid() };
  // A row put in above the one that starts a page starts it in its place.
  if (where === "above" && like.pb) {
    row.pb = true;
    delete like.pb;
  }
  rows.splice(at, 0, row);
  return out;
}

/** This row taken off; a cell running down over it, or starting on it, keeps its other rows. */
export function deleteRow(form: PaperTable, loc: Loc): PaperTable {
  if (loc.part === "lines") return form;
  const out = copy(form);
  const rows = out[loc.part];
  const row = rows[loc.r];
  if (!row) return form;
  const next = rows[loc.r + 1];
  row.cells.forEach((c, i) => {
    const x = startOf(row, i);
    if (c.skip) {
      const owner = ownerOf(rows, loc.r, x);
      if (owner) owner.rs = (owner.rs ?? 1) - 1;
    } else if ((c.rs ?? 1) > 1 && next) {
      const at = indexAt(next, x);
      if (at >= 0 && next.cells[at].skip) next.cells[at] = { ...c, w: next.cells[at].w, rs: (c.rs as number) - 1 };
    }
  });
  if (row.pb && next) next.pb = true;
  rows.splice(loc.r, 1);
  for (const r of rows) for (const c of r.cells) if (c.rs !== undefined && c.rs <= 1) delete c.rs;
  return out;
}

const spans = (r: PaperRow | undefined): boolean => !!r?.cells.some((c) => c.skip || (c.rs ?? 1) > 1);

/** This row one place up or down; null where a merged cell holds it. */
export function moveRow(form: PaperTable, loc: Loc, by: -1 | 1): PaperTable | null {
  if (loc.part === "lines") return null;
  const other = loc.r + by;
  if (!form[loc.part][other] || spans(form[loc.part][loc.r]) || spans(form[loc.part][other])) return null;
  const out = copy(form);
  const rows = out[loc.part];
  const [a, b] = by < 0 ? [rows[other], rows[loc.r]] : [rows[loc.r], rows[other]];
  // (the page still starts at the same place)
  const [pa, pb] = [a.pb, b.pb];
  if (pa) b.pb = true;
  else delete b.pb;
  if (pb) a.pb = true;
  else delete a.pb;
  [rows[loc.r], rows[other]] = [rows[other], rows[loc.r]];
  return out;
}

/** The rows a cell stands on: its own, and those it runs down over. */
function covered(form: PaperTable, loc: Loc): { row: PaperRow; i: number }[] {
  const rows = rowsOf(form, loc.part);
  const row = rows[loc.r];
  const x = startOf(row, loc.c);
  return Array.from({ length: row.cells[loc.c].rs ?? 1 }, (_, k) => ({ row: rows[loc.r + k], i: indexAt(rows[loc.r + k], x) })).filter((p) => p.i >= 0);
}

/** The cell cut in two side by side; the new one, at its right, is blank. */
export function splitCell(form: PaperTable, loc: Loc): PaperTable {
  const cell = cellAt(form, loc);
  if (!cell || cell.skip || cell.w < 4) return form;
  const out = copy(form);
  covered(out, loc).forEach(({ row, i }, k) => {
    const c = row.cells[i];
    const w = round(c.w / 2);
    const right: PaperCell = k === 0 ? { ...blankLike(c, round(c.w - w)), ...(c.rs ? { rs: c.rs } : {}) } : { w: round(c.w - w), skip: true, pk: uid() };
    c.w = w;
    row.cells.splice(i + 1, 0, right);
  });
  return out;
}

/** The cell joined with the one at its right (which goes); null where they are not as tall as each other. */
export function mergeRight(form: PaperTable, loc: Loc): PaperTable | null {
  const row = rowAt(form, loc);
  const a = row?.cells[loc.c];
  const b = row?.cells[loc.c + 1];
  if (!a || !b || a.skip || b.skip || (a.rs ?? 1) !== (b.rs ?? 1)) return null;
  const out = copy(form);
  const edges = `${(a.edges ?? "ltrb").replace("r", "")}${(b.edges ?? "ltrb").includes("r") ? "r" : ""}`;
  covered(out, loc).forEach(({ row: r, i }) => {
    r.cells[i].w = round(r.cells[i].w + r.cells[i + 1].w);
    r.cells.splice(i + 1, 1);
  });
  if (out.rules === "cells") cellAt(out, loc)!.edges = edges;
  return out;
}

/** The cell joined with the one under it (which goes); null where that one is not as wide. */
export function mergeDown(form: PaperTable, loc: Loc): PaperTable | null {
  if (loc.part === "lines") return null;
  const row = rowAt(form, loc);
  const a = row?.cells[loc.c];
  if (!row || !a || a.skip) return null;
  const under = form[loc.part][loc.r + (a.rs ?? 1)];
  const i = indexAt(under, startOf(row, loc.c));
  const b = i >= 0 ? under.cells[i] : undefined;
  if (!b || b.skip || Math.abs(b.w - a.w) > NEAR || under.pb) return null;
  const out = copy(form);
  cellAt(out, loc)!.rs = (a.rs ?? 1) + (b.rs ?? 1);
  out[loc.part][loc.r + (a.rs ?? 1)].cells[i] = { w: b.w, skip: true, pk: b.pk ?? uid() };
  return out;
}

/** A cell running down over several rows is one cell on each of them again. */
export function unmerge(form: PaperTable, loc: Loc): PaperTable {
  const out = copy(form);
  const cell = cellAt(out, loc);
  if (!cell || (cell.rs ?? 1) < 2) return form;
  covered(out, loc).forEach(({ row, i }, k) => {
    if (k > 0) row.cells[i] = blankLike(cell, row.cells[i].w);
  });
  delete cell.rs;
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// boxes and columns

const HOLDS = ["t", "lab", "box", "col", "ln", "sentence", "pick", "over", "at", "num", "numFmt", "calc", "chart", "img", "bullets", "lines", "grow", "pw", "bs", "bsu", "ul", "rowKey", "rowTable", "once"] as const;

/** The cell holds this and nothing it held before. */
const emptied = (c: PaperCell): PaperCell => {
  const out = { ...c } as unknown as Record<string, unknown>;
  for (const k of HOLDS) delete out[k];
  return out as unknown as PaperCell;
};

function putCell(form: PaperTable, loc: Loc, make: (blank: PaperCell) => PaperCell): PaperTable {
  const out = copy(form);
  const row = rowAt(out, loc);
  if (!row?.cells[loc.c]) return form;
  row.cells[loc.c] = make(emptied(row.cells[loc.c]));
  return out;
}

/** Printed words in the cell, in place of what it held. */
export const putWords = (form: PaperTable, loc: Loc, text: string): PaperTable => putCell(form, loc, (c) => ({ ...c, t: text }));
/** One of the record's boxes fills the cell. */
export const putBox = (form: PaperTable, loc: Loc, key: string, severalLines = false): PaperTable =>
  putCell(form, loc, (c) => ({ ...c, box: key, ...(severalLines ? { lines: true as const, grow: true as const } : {}) }));
/** A column of a register in its line. */
export const putColumn = (form: PaperTable, loc: Loc, key: string): PaperTable => putCell(form, loc, (c) => ({ ...c, col: key }));

/**
 * A new column beside the one in this cell: the cell is cut in two on every line of the table, and its heading above with
 * it. Null where the cell is not a column of the table.
 */
export function insertColumn(form: PaperTable, loc: Loc, key: string, label: string): PaperTable | null {
  const row = rowAt(form, loc);
  const cell = cellAt(form, loc);
  if (!row || !cell?.col || cell.w < 6) return null;
  const x = startOf(row, loc.c);
  const w = cell.w;
  const same = (r: PaperRow) => {
    const i = indexAt(r, x);
    return i >= 0 && !r.cells[i].skip && Math.abs(r.cells[i].w - w) < NEAR ? i : -1;
  };
  const column = cell.col;
  let out = copy(form);
  const list: { part: PartName; r: number }[] = (["head", "body", "lines", "foot"] as PartName[]).flatMap((part) => rowsOf(out, part).map((_, r) => ({ part, r })));
  const first = list.findIndex(({ part, r }) => {
    const i = same(rowsOf(out, part)[r]);
    return i >= 0 && rowsOf(out, part)[r].cells[i].col === column;
  });
  let heading = -1;
  for (let k = first - 1; k >= 0 && heading < 0; k--) {
    const i = same(rowsOf(out, list[k].part)[list[k].r]);
    const c = i >= 0 ? rowsOf(out, list[k].part)[list[k].r].cells[i] : undefined;
    if (c && (c.t || c.lab) && !c.box && !c.col) heading = k;
  }
  list.forEach(({ part, r }, k) => {
    const i = same(rowsOf(out, part)[r]);
    if (i < 0) return;
    const c = rowsOf(out, part)[r].cells[i];
    const at: Loc = { part, r, c: i };
    if (k !== heading && c.col !== column) return;
    out = splitCell(out, at);
    const right: Loc = { ...at, c: i + 1 };
    const look = { ...(c.a ? { a: c.a } : {}), ...(c.b ? { b: c.b } : {}) };
    out = k === heading ? patchCell(out, right, { ...look, t: label }) : patchCell(out, right, { ...look, t: undefined, col: key, ...(c.ln !== undefined ? { ln: c.ln } : {}) });
  });
  return out;
}

/** The record's boxes and columns the page has a place for. */
export function onPage(form: PaperTable): { boxes: Set<string>; cols: Set<string> } {
  const boxes = new Set<string>();
  const cols = new Set<string>();
  const note = (o: { box?: string; col?: string }) => {
    if (o.box) boxes.add(o.box);
    if (o.col) cols.add(o.col);
  };
  for (const c of allRows(form).flatMap((r) => r.cells)) {
    if (c.box) boxes.add(c.box);
    else if (c.sentence) boxes.add(c.sentence.box);
    note({ col: c.col });
    c.pick?.forEach(note);
    c.over?.forEach((o) => {
      note(o);
      o.pick?.forEach(note);
    });
  }
  return { boxes, cols };
}

/** The design as it is kept: what the page has no place for listed, and a box added but never put on the page left out. */
export function settled(design: PageDesign, layout: LogSheetLayout, saved?: PageDesign): PageDesign {
  const { boxes, cols } = onPage(design.paper);
  const oldFields = new Set((saved?.fields ?? []).map((f) => f.key));
  const oldCols = new Set((saved?.columns ?? []).map((c) => c.key));
  const fields = (design.fields ?? []).filter((f) => boxes.has(f.key) || oldFields.has(f.key));
  const columns = (design.columns ?? []).filter((c) => cols.has(c.key) || oldCols.has(c.key));
  const next: PageDesign = { paper: design.paper, ...(fields.length ? { fields } : {}), ...(columns.length ? { columns } : {}) };
  const full = withDesignFields(layout, next);
  const off = [...[...full.headerFields, ...(full.footerFields ?? [])].filter((f) => !boxes.has(f.key)).map((f) => f.key), ...full.columns.filter((c) => !cols.has(c.key)).map((c) => c.key)];
  const paper = copy(design.paper);
  if (off.length) paper.offPaper = off;
  else delete paper.offPaper;
  return { ...next, paper };
}

/** Why this page cannot be saved, in words, or null when it can. `issued`: the page the format was issued with. */
export function pageProblem(design: PageDesign, layout: LogSheetLayout, issued: PaperTable): string | null {
  const { paper } = design;
  const full = withDesignFields(layout, design);
  const { boxes, cols } = onPage(paper);
  const was = onPage(issued);
  const name = (x: { label: string }) => `“${x.label.trim() || "box"}”`;
  const gone = [...full.headerFields, ...(full.footerFields ?? [])].find((f) => f.required && !boxes.has(f.key) && was.boxes.has(f.key)) ?? full.columns.find((c) => c.required && !cols.has(c.key) && was.cols.has(c.key));
  if (gone) return `${name(gone)} must be filled before a record can be submitted, so it cannot be taken off the page. Put it back, or first make it not required with Edit format.`;
  const fields = new Set([...full.headerFields, ...(full.footerFields ?? [])].map((f) => f.key));
  const columns = new Set(full.columns.map((c) => c.key));
  if ([...boxes].some((k) => !fields.has(k)) || [...cols].some((k) => !columns.has(k))) return "A box on the page is no longer on the format. Put words in its place.";
  if (paper.head.length + paper.body.length + paper.foot.length === 0) return "The page has no rows.";
  // A form that prints its lines draws each of them: its last line has to stay on the page.
  if (!paper.lines && layout.rowMode.kind === "fixedRows") {
    const lines = allRows(paper)
      .flatMap((r) => r.cells)
      .flatMap((c) => [...(c.col && c.ln !== undefined ? [c.ln] : []), ...(c.over ?? []).flatMap((o) => (o.col && o.ln !== undefined ? [o.ln] : [])), ...(c.pick ?? []).flatMap((p) => (p.col && p.ln !== undefined ? [p.ln] : []))]);
    if (lines.length > 0 && Math.max(...lines) + 1 !== layout.rowMode.rows.length) return `This format prints ${layout.rowMode.rows.length} lines, and the last one is not on the page. Put it back.`;
  }
  for (const r of allRows(paper)) {
    if (!(r.h > 0 && r.h <= 290)) return "A row's height must be between 0.1 and 290 mm.";
    if (r.cells.length === 0 || r.cells.some((c) => !(c.w > 0))) return "Every box needs a width.";
  }
  const width = tableWidth(paper);
  if (allRows(paper).some((r) => startOf(r, r.cells.length) > width + NEAR)) return "A row is wider than the table.";
  if (!(paper.left >= 0 && paper.top >= 0)) return "The page's margins cannot be less than 0.";
  if (!paper.fillA4 && !paper.ownWords && paper.left + width > (paper.page === "portrait" ? 210 : 297)) return "The table is wider than the paper. Make it narrower, or tick Fill the A4 page.";
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// what changed, in words

const said = (c: PaperCell): string => (c.lab ?? c.t ?? c.sentence?.before ?? (c.at ?? []).map((l) => l.t).join(" ") ?? "").replace(/\s+/g, " ").trim();
const clip = (s: string): string => (s.length > 40 ? `${s.slice(0, 38)}…` : s);

export interface PageChange {
  what: string;
  before: string;
  after: string;
}

const PAGE_WORDS: [keyof PaperTable, string][] = [
  ["page", "Paper direction"],
  ["left", "Left margin (mm)"],
  ["top", "Top margin (mm)"],
  ["font", "Letters"],
  ["pt", "Letter size"],
  ["fillA4", "Fill the A4 page"],
  ["clearFoot", "Space kept at the foot"],
  ["flows", "Runs over several pages"],
  ["fitSlack", "Spare space (mm)"],
  ["fitGrown", "Long answers kept on the page"],
];

const CELL_WORDS: [keyof PaperCell, string][] = [
  ["edges", "lines"],
  ["b", "bold"],
  ["u", "underline"],
  ["a", "alignment"],
  ["pt", "size"],
  ["f", "letters"],
  ["x", "space at left"],
  ["y", "space at top"],
  ["lh", "line spacing"],
  ["vm", "middle"],
  ["rs", "rows joined"],
  ["grow", "grows"],
  ["lines", "several lines"],
  ["fromTop", "starts at the top"],
];

/** Every difference between two pages, as the version keeps it. */
export function describePage(before: PageDesign, after: PageDesign): PageChange[] {
  const out: PageChange[] = [];
  const show = (v: unknown): string => (v === undefined || v === false ? "no" : v === true ? "yes" : String(v));
  for (const [k, label] of PAGE_WORDS) if (show(before.paper[k]) !== show(after.paper[k])) out.push({ what: label, before: show(before.paper[k]), after: show(after.paper[k]) });
  const listed = (form: PaperTable) => (["head", "body", "lines", "foot"] as PartName[]).flatMap((part) => rowsOf(form, part).map((row) => ({ row, id: part === "lines" ? "lines" : (row.rk ?? "") })));
  const a = listed(withPlaces(before.paper));
  const b = listed(withPlaces(after.paper));
  const aOf = new Map(a.map((x) => [x.id, x.row]));
  const bOf = new Map(b.map((x) => [x.id, x.row]));
  const rowName = (r: PaperRow) => {
    const words = r.cells.map(said).filter(Boolean).join(" | ");
    return words ? `Row “${clip(words)}”` : "Empty row";
  };
  if ((before.paper.lines?.count ?? 0) !== (after.paper.lines?.count ?? 0)) out.push({ what: "Ruled lines", before: String(before.paper.lines?.count ?? 0), after: String(after.paper.lines?.count ?? 0) });
  for (const { row, id } of a) if (!bOf.has(id)) out.push({ what: rowName(row), before: `${row.h} mm`, after: "taken off" });
  for (const { row, id } of b) {
    const was = aOf.get(id);
    if (!was) {
      out.push({ what: rowName(row), before: "", after: `added, ${row.h} mm` });
      continue;
    }
    if (was.h !== row.h) out.push({ what: `${rowName(row)} height`, before: `${was.h} mm`, after: `${row.h} mm` });
    if (!!was.pb !== !!row.pb) out.push({ what: `${rowName(row)} starts a new page`, before: show(was.pb), after: show(row.pb) });
    const cellsWere = new Map(was.cells.map((c, i) => [c.pk ?? String(i), c]));
    const keep = new Set<string>();
    row.cells.forEach((c, i) => {
      const key = c.pk ?? String(i);
      keep.add(key);
      const old = cellsWere.get(key);
      const name = `${rowName(row)}, box ${i + 1}`;
      if (!old) {
        out.push({ what: name, before: "", after: said(c) ? `added “${clip(said(c))}”` : "added" });
        return;
      }
      if (Math.abs(old.w - c.w) > 0.02) out.push({ what: `${name} width`, before: `${old.w} mm`, after: `${c.w} mm` });
      if (said(old) !== said(c)) out.push({ what: `${name} words`, before: clip(said(old)), after: clip(said(c)) });
      const looks = CELL_WORDS.filter(([k]) => JSON.stringify(old[k]) !== JSON.stringify(c[k]));
      if (looks.length) out.push({ what: `${name} look`, before: looks.map(([k, l]) => `${l}: ${show(old[k])}`).join(", "), after: looks.map(([k, l]) => `${l}: ${show(c[k])}`).join(", ") });
    });
    for (const [key, c] of cellsWere) if (!keep.has(key)) out.push({ what: rowName(row), before: said(c) ? `box “${clip(said(c))}”` : "a box", after: "joined or taken off" });
  }
  const order = (list: { id: string }[], other: Map<string, PaperRow>) => list.map((x) => x.id).filter((id) => other.has(id)).join(",");
  if (order(a, bOf) !== order(b, aOf)) out.push({ what: "Order of the rows", before: "as before", after: "changed" });
  const pa = onPage(before.paper);
  const pb = onPage(after.paper);
  const labelOf = (key: string) => [...(after.fields ?? []), ...(after.columns ?? []), ...(before.fields ?? []), ...(before.columns ?? [])].find((f) => f.key === key)?.label ?? key;
  for (const [was, now] of [
    [pa.boxes, pb.boxes],
    [pa.cols, pb.cols],
  ]) {
    for (const k of now) if (!was.has(k)) out.push({ what: `Box “${labelOf(k)}”`, before: "", after: "put on the page" });
    for (const k of was) if (!now.has(k)) out.push({ what: `Box “${labelOf(k)}”`, before: "on the page", after: "taken off (records keep what they hold)" });
  }
  // (anything else that differs is still said, so a change is never saved as none)
  const plain = (form: PaperTable) => JSON.stringify({ ...withPlaces(form), offPaper: undefined, designed: undefined });
  if (out.length === 0 && plain(before.paper) !== plain(after.paper)) out.push({ what: "Page", before: "as before", after: "changed" });
  return out;
}
