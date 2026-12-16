import type { LogSheetData, LogSheetRow, RecordInstance } from "../types";
import { recordRepository } from "./repositories/recordRepository";
import { mayWriteRecordsOf } from "../engine/departmentScope";
import { deleteRecordWithTrail } from "../engine/recordCrud";
import { appendHistory, makeEntry } from "../engine/recordHistory";
import { STORE_REGISTER_ID } from "../engine/sharpTools";
import { formatDisplayDate } from "../utils/date";

// F/STR/02 STARTED BY HAND ONLY (the owner, 16-Dec-2026, REQUIREMENTS §446). From 24-Nov-2026 to 16-Dec-2026 the register
// was Automatic and Daily, so a blank sheet was made for every day - the dates the owner asked to be removed. On 16-Dec it
// was set to Manual start on the Indexing page (version 10): nothing falls due, a sheet is started with New record.
//
// 1. Every Live F/STR/02 sheet made before that day that holds nothing in any line and was never submitted, verified or
//    rejected is deleted, with a line in the deleted records. A sheet with anything written on it stays.
// 2. The sheet dated 15-12-2026 holds February 2026's issues (18 to 28 Feb, typed on 15-Dec by mistake): it is dated
//    18-02-2026, its first line's day, with a line in its history. Its lines and its sign-off are not changed.
// Runs at every start: once done, nothing to do and nothing written.

const MADE_BEFORE = "2026-12-16T04:00:00.000Z";
export const STR02_EMPTY_NOTE = "Blank F/STR/02 sheet made by the old daily schedule; the register is started by hand only (owner, 16-Dec-2026, REQUIREMENTS §446)";
const FEBRUARY_SHEET = "rec-mwztpdty-242-d2as2x";
const FEBRUARY_DATE = "2026-02-18";

const holds = (row: LogSheetRow): boolean =>
  Object.entries(row).some(([k, v]) => k !== "id" && k !== "date" && v !== null && v !== undefined && String(v).trim() !== "");

export function str02SheetsCleaned(): number {
  if (!mayWriteRecordsOf(STORE_REGISTER_ID)) return 0;
  let done = 0;
  const records = recordRepository.queryUnscoped({ documentId: STORE_REGISTER_ID, isDemo: false });
  for (const r of records) {
    if (r.submittedAt || r.verifiedAt || r.rejectedAt) continue;
    if (!(String(r.createdAt ?? "") < MADE_BEFORE)) continue;
    const rows = ((r.data as LogSheetData | undefined)?.rows ?? []) as LogSheetRow[];
    if (rows.some(holds)) continue;
    deleteRecordWithTrail(r, "System", STR02_EMPTY_NOTE);
    done += 1;
  }
  const feb = records.find((r) => r.id === FEBRUARY_SHEET) as RecordInstance<LogSheetData> | undefined;
  if (feb && feb.dueDate === "2026-12-15") {
    const lines = (feb.data?.rows ?? []).filter(holds);
    if (lines.length > 0 && lines.every((row) => String(row.date ?? "").startsWith("2026-02"))) {
      const note = `Dated ${formatDisplayDate(FEBRUARY_DATE)} (was ${formatDisplayDate(feb.dueDate)}): its lines are February 2026's issues, typed on 15-12-2026 by mistake (owner, 16-Dec-2026, REQUIREMENTS §446).`;
      recordRepository.upsert(
        appendHistory(
          { ...feb, dueDate: FEBRUARY_DATE, periodKey: `${STORE_REGISTER_ID}:${FEBRUARY_DATE}:p-moved-feb` },
          makeEntry("edited", "System", { note, changes: [{ field: "dueDate", label: "Dated", before: feb.dueDate, after: FEBRUARY_DATE }] }),
        ),
      );
      done += 1;
    }
  }
  return done;
}
