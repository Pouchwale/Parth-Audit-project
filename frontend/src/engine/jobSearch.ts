// The FG code / PO number search of F/QC/13, 34, 35, 36 and 37 (REQUIREMENTS §467): which records match what was typed.
// Kept apart from the box (components/records/JobSearch.tsx) so it can be tested without a browser.
import type { LogSheetData, RecordInstance } from "../types/record";

/** The five formats the search covers, in the order the owner's picture lists them. */
export const JOB_SEARCH_DOCUMENT_IDS: readonly string[] = [
  "qc-inspection-pouching", // F/QC/37
  "qc-inspection-sb-lamination", // F/QC/36
  "qc-inspection-slitting", // F/QC/35
  "qc-inspection-printed-film", // F/QC/34
  "qc-inprocess-printing", // F/QC/13
];

/** Lower case, letters and digits only: what is compared. */
export function jobKey(text: string | undefined): string {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export interface JobHit {
  record: RecordInstance;
  fg: string;
  po: string;
  job: string;
}

/** The records whose FG code or PO number holds the query, newest first. */
export function findJobs(records: RecordInstance[], query: string): JobHit[] {
  const q = jobKey(query);
  if (!q) return [];
  const hits: JobHit[] = [];
  for (const r of records) {
    const h = (r.data as Partial<LogSheetData> | undefined)?.header ?? {};
    const fg = h.fgCode || h.itemCode || "";
    const po = h.poNumber || h.poNo || "";
    if (jobKey(fg).includes(q) || jobKey(po).includes(q)) hits.push({ record: r, fg, po, job: h.jobName || "" });
  }
  hits.sort((a, b) => (b.record.dueDate || "").localeCompare(a.record.dueDate || "") || (b.record.updatedAt || "").localeCompare(a.record.updatedAt || ""));
  return hits;
}

