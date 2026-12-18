import type { LogSheetData, LogSheetRow } from "../types";
import { recordRepository } from "./repositories/recordRepository";
import { mayWriteRecordsOf } from "../engine/departmentScope";
import { deleteRecordWithTrail } from "../engine/recordCrud";

// F/HR/06 STARTED BY HAND ONLY (the owner, 18-Dec-2026, REQUIREMENTS §450). It was set to fall due Daily, so a blank sheet
// was made for every day. Every Live F/HR/06 sheet that holds nothing in any line and was never submitted, verified or
// rejected is deleted, with a line in the deleted records; a sheet with anything written on it stays. A sheet a person
// started with New record (In Progress, from 18-Dec-2026 16:00) stays too, blank or not. Runs at every start.

export const HR06_ID = "hr-induction-operators";
const STARTED_BY_HAND_FROM = "2026-12-18T10:30:00.000Z";
export const HR06_EMPTY_NOTE = "Blank F/HR/06 sheet made by the old daily schedule; the record is started by hand only (owner, 18-Dec-2026, REQUIREMENTS §450)";

const holds = (row: LogSheetRow): boolean =>
  Object.entries(row).some(([k, v]) => k !== "id" && k !== "date" && v !== null && v !== undefined && String(v).trim() !== "");

export function hr06SheetsCleaned(): number {
  if (!mayWriteRecordsOf(HR06_ID)) return 0;
  let done = 0;
  for (const r of recordRepository.queryUnscoped({ documentId: HR06_ID, isDemo: false })) {
    if (r.submittedAt || r.verifiedAt || r.rejectedAt) continue;
    if (r.status === "In Progress" && String(r.createdAt ?? "") >= STARTED_BY_HAND_FROM) continue;
    const rows = ((r.data as LogSheetData | undefined)?.rows ?? []) as LogSheetRow[];
    if (rows.some(holds)) continue;
    deleteRecordWithTrail(r, "System", HR06_EMPTY_NOTE);
    done += 1;
  }
  return done;
}
