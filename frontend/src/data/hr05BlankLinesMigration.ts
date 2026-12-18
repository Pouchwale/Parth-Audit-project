import type { LogSheetData, RecordInstance } from "../types";
import { recordRepository } from "./repositories/recordRepository";
import { appendHistory, diffRecordData, historyOf, makeEntry } from "../engine/recordHistory";
import { mayWriteRecordsOf } from "../engine/departmentScope";
import { HR05_DOC, hr05SpareLinesOff } from "../engine/hr05SpareLines";

// F/HR/05's two blank spare lines off the forms still open, once, with a line in each form's history (REQUIREMENTS §449,
// engine/hr05SpareLines.ts). Submitted and verified forms are not touched. Run again it changes nothing.

export const HR05_BLANK_NOTE = "The two blank lines under topic 5 taken off: a further topic is added with + (REQUIREMENTS §449)";
const OPEN = ["Scheduled", "Due", "In Progress", "Rejected"];

/** Every open F/HR/05 form; returns how many changed. */
export function hr05BlankLinesRemoved(): number {
  if (!mayWriteRecordsOf(HR05_DOC)) return 0;
  const updates: RecordInstance[] = [];
  for (const r of recordRepository.snapshot()) {
    if (r.documentId !== HR05_DOC || !OPEN.includes(r.status) || !r.data) continue;
    const data = hr05SpareLinesOff(r.data as LogSheetData);
    if (data === r.data) continue;
    const entry = appendHistory({ ...r, history: [] }, makeEntry("edited", "System", { changes: diffRecordData(r.data, data), note: HR05_BLANK_NOTE })).history![0];
    updates.push({ ...r, data, history: [...historyOf(r), entry] });
  }
  if (updates.length) recordRepository.upsertMany(updates);
  return updates.length;
}
