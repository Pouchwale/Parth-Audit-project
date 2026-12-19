import type { LogSheetData, LogSheetRow, RecordInstance } from "../types";
import { documentRepository } from "../data/repositories/documentRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { getLogSheetLayout } from "../data/seed/logSheetLayouts";
import { POUCH_CUTTER_ID, POUCH_SCISSOR_ID } from "../data/seed/prdPouch10ab";
import { blankLogRow } from "./recordDefaults";
import { generateId } from "../utils/id";
import { compareISO, todayISO } from "../utils/date";
import { mayWriteRecordsOf } from "./departmentScope";
import { diffRecordData, makeEntry } from "./recordHistory";
import { fieldLabels } from "./recordPatch";
import { NONE, STORE_REGISTER_ID } from "./sharpTools";
import { systemFills } from "../../../indexing/modes";

// F/STR/02'S POUCH LINES INTO F/PRD/10A AND F/PRD/10B (the owner, 19-Dec-2026, REQUIREMENTS §454: "when user fill str-02 and select
// department pouch then only according to that enteries should come in prd-10-A and Prd-10-B ... str-02 is already filled of
// november month so do add that data"). A line of F/STR/02 whose DEPARTMENT is Pouch and whose tool is a scissor goes to F/PRD/10A,
// a cutter blade to F/PRD/10B: one line a date (the date's entries added up), QTY. ISSUED and RETURN QTY. as the store wrote them,
// shift A, Broken and New "-" (§262), the supervisor's sign and the remarks left to the person. One sheet a month, made by DCRS for
// every month F/STR/02 has such an entry in. A line a person changed or signed is theirs and stays; an F/STR/02 line changed later
// changes the line DCRS wrote; a submitted sheet is never touched.

/** Which of F/STR/02's tools each sheet takes. */
export const POUCH_TOOLS: Record<string, RegExp> = {
  [POUCH_SCISSOR_ID]: /scis+[eo]r/i,
  [POUCH_CUTTER_ID]: /cutter/i,
};
export const POUCH_TOOL_DOCS = Object.keys(POUCH_TOOLS);

export const POUCH_FILL_NOTE = "Filled from F/STR/02's Pouch lines (REQUIREMENTS §454): the quantities issued and returned as the store wrote them. Check them, write any broken or new, and sign.";

/** The mark on a line DCRS wrote: its figures as written. Never printed. */
export const POUCH_MARK = "fromStore";

const blank = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
const num = (v: unknown): number => (blank(v) || !Number.isFinite(Number(v)) ? 0 : Number(v));
const FIGURES = ["date", "shift", "qtyIssued", "qtyReturned", "brokenQty", "newQtyIssued"];
const WRITTEN = ["qtyIssued", "qtyReturned", "brokenQty", "newQtyIssued", "supervisorSign", "remarks"];

export const pouchFingerprint = (row: Partial<LogSheetRow>): string => FIGURES.map((k) => String(row[k] ?? "").trim()).join("|");

/** Whether a line is still as DCRS wrote it from F/STR/02: its mark matches, nobody signed it or wrote a remark. */
export function pouchLineFromStore(row: LogSheetRow): boolean {
  const mark = row[POUCH_MARK];
  return typeof mark === "string" && mark === pouchFingerprint(row) && blank(row.supervisorSign) && blank(row.remarks);
}

/** What F/STR/02 says was issued and returned to the pouching department, of a sheet's tool, by date. */
export function pouchStoreDays(store: readonly Pick<RecordInstance, "status" | "data" | "isDemo">[], documentId: string): Map<string, { issued: number; returned: number }> {
  const tool = POUCH_TOOLS[documentId];
  const days = new Map<string, { issued: number; returned: number }>();
  if (!tool) return days;
  for (const r of store) {
    if (r.isDemo || r.status === "Rejected") continue;
    for (const row of (r.data as LogSheetData | undefined)?.rows ?? []) {
      const date = String(row.date ?? "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/pouch/i.test(String(row.department ?? "")) || !tool.test(String(row.sharpToolDescription ?? ""))) continue;
      if (blank(row.qtyIssued) && blank(row.returnQty)) continue;
      const day = days.get(date) ?? { issued: 0, returned: 0 };
      day.issued += num(row.qtyIssued);
      day.returned += num(row.returnQty);
      days.set(date, day);
    }
  }
  return days;
}

/**
 * A month's lines: a person's lines as they stand, and a line DCRS writes for every date of the month (up to today) F/STR/02 has an
 * entry for and no person's line has; in date order. Lines with nothing written go.
 */
export function pouchMonthRows(documentId: string, rows: readonly LogSheetRow[], days: Map<string, { issued: number; returned: number }>, month: string, today: string): LogSheetRow[] {
  const layout = getLogSheetLayout(documentId);
  const persons = rows.filter((r) => !pouchLineFromStore(r) && WRITTEN.some((k) => !blank(r[k])));
  const theirs = new Set(persons.map((r) => String(r.date ?? "").slice(0, 10)));
  const ours = rows.filter((r) => pouchLineFromStore(r));
  const out: LogSheetRow[] = [...persons];
  for (const [date, day] of days) {
    if (date.slice(0, 7) !== month || compareISO(date, today) > 0 || theirs.has(date)) continue;
    const before = ours.find((r) => String(r.date ?? "").slice(0, 10) === date);
    const line: LogSheetRow = {
      ...(layout ? blankLogRow(layout, before?.id ?? generateId("row")) : { id: before?.id ?? generateId("row") }),
      date,
      shift: "A",
      qtyIssued: day.issued,
      qtyReturned: day.returned,
      brokenQty: NONE,
      newQtyIssued: NONE,
      supervisorSign: "",
      remarks: "",
    } as LogSheetRow;
    line[POUCH_MARK] = pouchFingerprint(line);
    out.push(line);
  }
  const order = (r: LogSheetRow) => `${String(r.date ?? "").slice(0, 10) || "9999"}|${String(r.shift ?? "")}`;
  return out.sort((a, b) => order(a).localeCompare(order(b)));
}

const OPEN = ["Scheduled", "Due", "In Progress"];

/**
 * Brings F/PRD/10A and 10B up to F/STR/02: the sheet of every month F/STR/02 has a Pouch line of its tool in is made when missing and
 * its lines written. A month's sheet is the first one made for the month; a submitted one is left. Returns the sheets made or changed.
 */
export function syncPouchToolSheets(today = todayISO()): RecordInstance[] {
  const store = recordRepository.queryUnscoped({ documentId: STORE_REGISTER_ID, isDemo: false });
  const at = new Date().toISOString();
  const changed: RecordInstance[] = [];
  for (const id of POUCH_TOOL_DOCS) {
    const doc = documentRepository.getByIdUnscoped(id);
    const layout = getLogSheetLayout(id);
    if (!doc || !layout || !mayWriteRecordsOf(id) || !systemFills(id)) continue;
    const days = pouchStoreDays(store, id);
    const records = recordRepository.queryUnscoped({ documentId: id, isDemo: false }).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const months = new Set<string>([...days.keys()].filter((d) => compareISO(d, today) <= 0).map((d) => d.slice(0, 7)));
    for (const r of records) if (OPEN.includes(r.status)) months.add(r.dueDate.slice(0, 7));
    for (const month of [...months].sort()) {
      let record = records.find((r) => r.dueDate.slice(0, 7) === month);
      if (record && !OPEN.includes(record.status)) continue;
      const before = record?.data as LogSheetData | undefined;
      const rows = pouchMonthRows(id, before?.rows ?? [], days, month, today);
      if (!record) {
        if (rows.length === 0) continue;
        const dueDate = `${month}-01`;
        record = { id: generateId("rec"), documentId: id, periodKey: `${id}:${dueDate}:pouch-month`, dueDate, status: "In Progress", isDemo: false, data: { header: {}, rows: [] }, createdAt: at, updatedAt: at };
      }
      // (a sheet with no line at all keeps one blank line to write on)
      const next: LogSheetData = { header: { ...((record.data as LogSheetData | undefined)?.header ?? {}) }, rows: rows.length ? rows : (before?.rows ?? []) };
      const changes = diffRecordData(record.data, next, fieldLabels(doc.kind, doc.id))?.filter((c) => !c.field.endsWith(POUCH_MARK));
      const same = JSON.stringify(record.data) === JSON.stringify(next);
      if (same) continue;
      const entry = { ...makeEntry("prepared", "Assistant", { note: POUCH_FILL_NOTE, ...(changes?.length ? { changes } : {}) }), at };
      changed.push({ ...record, data: next, status: "In Progress", updatedAt: at, history: [...(record.history ?? []), entry] });
    }
  }
  if (changed.length > 0) recordRepository.upsertMany(changed);
  return changed;
}
