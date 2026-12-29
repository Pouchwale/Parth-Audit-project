import type { LogSheetData, RecordInstance } from "../types";
import { getLogSheetLayout } from "../data/seed/logSheetLayouts";
import { compareISO, daysInMonth, pad2 } from "../utils/date";

// SEVERAL RECORDS A DAY, EVERY DAY OF THE MONTH LISTED (the owner, 29-Dec-2026, REQUIREMENTS §459: "every date and day user has
// to create multiple records in same date so list the days of every months"). F/QC/13, 34, 35, 36 and 37 are filled once a job,
// so their page lists the month's days, each with its records and a New record of its own.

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

export interface DayOfMonth {
  date: string;
  /** Its day has not come: listed, but nothing is started on it yet (REQUIREMENTS §201). */
  coming: boolean;
  /** The day's records, the first started first. */
  records: RecordInstance[];
}

/** Every day of a month (0-11): today and the days gone by, latest first, then the days still to come, in order. */
export function daysOfMonth(year: number, month: number, records: readonly RecordInstance[], today: string): DayOfMonth[] {
  const days: DayOfMonth[] = [];
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const date = `${year}-${pad2(month + 1)}-${pad2(d)}`;
    const own = records.filter((r) => r.dueDate === date).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
    days.push({ date, coming: compareISO(date, today) > 0, records: own });
  }
  return [...days.filter((d) => !d.coming).reverse(), ...days.filter((d) => d.coming)];
}
