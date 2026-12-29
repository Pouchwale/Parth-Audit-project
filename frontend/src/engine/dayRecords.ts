import type { LogSheetData, RecordInstance } from "../types";
import { getLogSheetLayout } from "../data/seed/logSheetLayouts";

// SEVERAL RECORDS A DAY, THE DAY PICKED ON A CALENDAR (the owner, 29-Dec-2026, REQUIREMENTS §459, §460: "don't list just add
// calendar button so user will click on any date ... and that date will open here and he can fill records"). F/QC/13, 34, 35, 36
// and 37 are filled once a job: their page has a Calendar button, and the day picked opens with its records and New record.

export const MANY_A_DAY: readonly string[] = ["qc-inprocess-printing", "qc-inspection-printed-film", "qc-inspection-slitting", "qc-inspection-sb-lamination", "qc-inspection-pouching"];

const text = (v: unknown): string => String(v ?? "").trim();

/** A sheet the schedule made that nobody started: still Scheduled or Due, never signed, and no box of a line written. */
export function unstartedSheet(r: RecordInstance): boolean {
  if (r.status !== "Scheduled" && r.status !== "Due") return false;
  if (r.submittedAt || r.verifiedAt || r.rejectedAt || r.correction) return false;
  // The printed words (test parameter, specification) are on every sheet: only the boxes a person writes in count.
  const boxes = (getLogSheetLayout(r.documentId)?.columns ?? []).filter((c) => !c.fixed).map((c) => c.key);
  return ((r.data as LogSheetData | undefined)?.rows ?? []).every((row) => boxes.every((k) => text(row[k]) === ""));
}

/** One day's records, the first started first. */
export function recordsOnDay(records: readonly RecordInstance[], date: string): RecordInstance[] {
  return records.filter((r) => r.dueDate === date).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
}
