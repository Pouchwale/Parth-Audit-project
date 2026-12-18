import type { LogSheetData } from "../types";
import { paperTableFor } from "../data/seed/qcPaperTables";
import { paperRowKeyOfLine, paperRowRemoved } from "./paperRows";
import { ADDED_LINE } from "./headerFollowers";

// F/HR/05: NO BLANK LINES BY DEFAULT (the owner, 18-Dec-2026: "remove this two extra rows which is coming by default in HR-05
// and make sure when user want to add row then he can but by default don't add", REQUIREMENTS §449). The paper's two blank
// lines under topic 5 are taken off the form exactly as the × beside a line takes one off (engine/paperRows.ts, §276): the
// format and its drawn paper are unchanged, so every signed form and every row a person put in stays where it is, + adds a
// further topic as before, and a line taken off can be brought back. Only a spare line with nothing written in it goes.

export const HR05_DOC = "hr-induction-staff";
/** The record's lines the paper's two spare lines are written on (after the five topics). */
const SPARE_LINES = [5, 6];
const said = (v: unknown) => String(v ?? "").trim() !== "";

/** The form with its blank spare lines taken off; the same data where there is nothing to take off. */
export function hr05SpareLinesOff(data: LogSheetData): LogSheetData {
  const form = paperTableFor(HR05_DOC);
  if (!form?.ownWords || !Array.isArray(data?.rows)) return data;
  let out = data;
  for (const n of SPARE_LINES) {
    const row = out.rows[n];
    if (!row || row[ADDED_LINE] || said(row.parameter) || said(row.responsibility) || said(row.actualDate)) continue;
    const key = paperRowKeyOfLine(form, n);
    if (!key || out.words?.paperRows?.removed?.includes(key)) continue;
    out = paperRowRemoved(form, out, key);
  }
  return out;
}
