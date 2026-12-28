import type { LogSheetData, RecordInstance } from "../types";
import { recordRepository } from "./repositories/recordRepository";
import { getLogSheetLayout } from "./seed/logSheetLayouts";
import { mayWriteRecordsOf } from "../engine/departmentScope";
import { deleteRecordsWithTrail } from "../engine/recordCrud";

// F/QC/35, 36 AND 37 STARTED BY HAND ONLY (the owner, 28-Dec-2026, REQUIREMENTS §458). They were Daily, so a blank sheet was
// made for every day. Every Live sheet the schedule made that nobody started (still Scheduled or Due) and that holds no
// observation is deleted, with a line in the deleted records. A sheet started, written on or signed stays. Runs at every start.

export const QC_BY_HAND: readonly string[] = ["qc-inspection-slitting", "qc-inspection-sb-lamination", "qc-inspection-pouching"];
export const QC_EMPTY_NOTE = "Blank sheet made by the old daily schedule; the record is started by hand only (owner, 28-Dec-2026, REQUIREMENTS §458)";

const text = (v: unknown): string => String(v ?? "").trim();

export function isBlankDailyShell(r: RecordInstance): boolean {
  if (r.isDemo || (r.status !== "Scheduled" && r.status !== "Due")) return false;
  if (r.submittedAt || r.verifiedAt || r.rejectedAt || r.correction) return false;
  // The printed words (test parameter, specification) are on every sheet: only the boxes a person writes in count.
  const boxes = (getLogSheetLayout(r.documentId)?.columns ?? []).filter((c) => !c.fixed).map((c) => c.key);
  return ((r.data as LogSheetData | undefined)?.rows ?? []).every((row) => boxes.every((k) => text(row[k]) === ""));
}

export function qcInspectionShellsCleaned(): number {
  const blank = QC_BY_HAND.filter((id) => mayWriteRecordsOf(id)).flatMap((id) => recordRepository.queryUnscoped({ documentId: id, isDemo: false }).filter(isBlankDailyShell));
  return deleteRecordsWithTrail(blank, "System", QC_EMPTY_NOTE);
}
