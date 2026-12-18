// F/HR/05: only the printed topic lines take the Date of Joining as their Planned Date; a line added below them stays
// blank for the person to date (REQUIREMENTS §448).
// Run: npm run test:unit -- hr05AddedTopicDate
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData } from "../src/types";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { emptyLogRows, blankLogRow } from "../src/engine/recordDefaults";
import { followHeader } from "../src/engine/headerFollowers";

test("an added F/HR/05 line does not take the joining date; the printed ones do", () => {
  ensureMasterSeeded();
  const layout = getLogSheetLayout("hr-induction-staff")!;
  const printed = emptyLogRows("hr-induction-staff");
  assert.equal(printed.length, 7);
  const before: LogSheetData = { header: { dateOfJoining: "" }, rows: printed };
  const joined = followHeader(layout, before, { header: { dateOfJoining: "2025-08-01" }, rows: printed });
  const date = String(joined.rows[0].plannedDate);
  assert.match(date, /^2025-08-0\d$/);
  assert.ok(joined.rows.every((r) => r.plannedDate === date), "every printed line follows the joining date");

  // The person adds a line: saved, it stays blank.
  const added = { ...blankLogRow(layout, "row-added"), parameter: "Machine safety" };
  const withAdded: LogSheetData = { ...joined, rows: [...joined.rows, added] };
  const saved = followHeader(layout, joined, withAdded);
  assert.equal(String(saved.rows[7].plannedDate ?? ""), "", "the added line has no Planned Date of its own yet");

  // The joining date changed: printed lines move, the added one (dated by hand) keeps its own.
  const dated: LogSheetData = { ...saved, rows: saved.rows.map((r, i) => (i === 7 ? { ...r, plannedDate: "2025-08-20" } : r)) };
  const moved = followHeader(layout, dated, { ...dated, header: { dateOfJoining: "2025-08-11" } });
  assert.equal(String(moved.rows[0].plannedDate), "2025-08-11");
  assert.equal(moved.rows[7].plannedDate, "2025-08-20");
});
