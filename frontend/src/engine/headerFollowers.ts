import type { LogSheetData, LogSheetLayout, LogSheetRow } from "../types";
import { masterRepository } from "../data/repositories/masterRepository";
import { nextWorkingDay } from "./holidays";

// A COLUMN THAT FOLLOWS A HEADER BOX (REQUIREMENTS §159; the owner, 2-Nov-2026):
// "in HR 05 the planned date is filled according to date of joining of the
// user which user will select." The induction record's Planned Date on every
// topic line is the new employee's Date of Joining — the day the induction is
// planned for — so when that box is chosen (typed, fetched from HR Master
// Data, or written by Mitra) every line's Planned Date takes it.
//
// A column says which box it follows with autoFill.fromHeader (types/logSheet.ts).
// The rule is the same wherever a record is saved:
//   - a line's cell that is blank takes the box's value;
//   - a cell that still holds the box's PREVIOUS value moves with it (the joining
//     date corrected from the 5th to the 7th moves every planned date that was
//     the 5th), and is cleared when the box is cleared;
//   - a cell the person wrote differently is theirs, and is left alone.
// Nothing is written when the box is blank and the cell did not follow it.

const text = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

/** A line's own mark: the person added it on the sheet (F/HR/05's further topic, REQUIREMENTS §448). Never printed. */
export const ADDED_LINE = "addedLine";

/** The columns of this layout that follow a header box, with the box each follows. */
export function headerFollowers(layout: LogSheetLayout): { key: string; from: string; workingDay?: boolean; printedLinesOnly?: boolean }[] {
  return layout.columns.flatMap((c) =>
    c.autoFill?.fromHeader && !c.fixed && !c.computed && !c.linkedFrom
      ? [{ key: c.key, from: c.autoFill.fromHeader, ...(c.autoFill.workingDay ? { workingDay: true } : {}), ...(c.autoFill.printedLinesOnly ? { printedLinesOnly: true } : {}) }]
      : []
  );
}

// F/HR/05's Planned Date is the first day of joining and never a holiday (REQUIREMENTS §303).
const onWorkingDay = (value: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? nextWorkingDay(value, masterRepository.get()) : value);

/**
 * `next` with every following column's cells brought in line with its header box, given the record as it was
 * before the change (`before`; absent for a record just made). The data is returned as it came when there is
 * nothing to change.
 */
export function followHeader(layout: LogSheetLayout, before: LogSheetData | undefined, next: LogSheetData): LogSheetData {
  const followers = headerFollowers(layout);
  if (followers.length === 0 || !Array.isArray(next.rows)) return next;
  let changed = false;
  // A LINE THE PERSON ADDS IS THEIRS TO DATE (the owner, 18-Dec-2026, F/HR/05, REQUIREMENTS §448): a line that was not on
  // the record before this save is marked as added - wherever + put it, between the printed topics or under them - and
  // a printedLinesOnly column never fills it. Nor does such a column fill a blank cell unless the box itself has just
  // changed, so a date the person cleared stays cleared.
  const ownLines = followers.some((f) => f.printedLinesOnly);
  const knownIds = new Set((before?.rows ?? []).map((r) => r.id));
  const rows: LogSheetRow[] = next.rows.map((row) => {
    let out = row;
    if (ownLines && before && before.rows?.length && !knownIds.has(row.id) && !row[ADDED_LINE]) {
      out = { ...row, [ADDED_LINE]: "1" };
      changed = true;
    }
    for (const { key, from, workingDay, printedLinesOnly } of followers) {
      if (printedLinesOnly && out[ADDED_LINE]) continue;
      const boxNow = text(next.header?.[from]);
      const was = text(before?.header?.[from]);
      const now = workingDay ? onWorkingDay(boxNow) : boxNow;
      const cell = text(row[key]);
      const boxChanged = !before || was !== boxNow;
      const follows = (cell === "" && (!printedLinesOnly || boxChanged)) || (was !== "" && (cell === was || (!!workingDay && cell === onWorkingDay(was))));
      if (!follows || cell === now) continue;
      if (now === "" && cell === "") continue;
      if (out === row) out = { ...row };
      out[key] = now;
      changed = true;
    }
    return out;
  });
  return changed ? { ...next, rows } : next;
}
