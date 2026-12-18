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
  // The lines the format prints (F/HR/05's seven): a line added past them is the person's own (REQUIREMENTS §448).
  const printed = layout.rowMode.kind === "fixedRows" ? layout.rowMode.rows.length : Number.POSITIVE_INFINITY;
  const rows: LogSheetRow[] = next.rows.map((row, index) => {
    let out = row;
    for (const { key, from, workingDay, printedLinesOnly } of followers) {
      if (printedLinesOnly && index >= printed) continue;
      const boxNow = text(next.header?.[from]);
      const was = text(before?.header?.[from]);
      const now = workingDay ? onWorkingDay(boxNow) : boxNow;
      const cell = text(row[key]);
      const follows = cell === "" || (was !== "" && (cell === was || (!!workingDay && cell === onWorkingDay(was))));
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
