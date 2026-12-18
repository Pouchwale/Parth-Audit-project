// F/HR/05: the printed topic lines take the Date of Joining as their Planned Date; a line the person adds - under the
// topics or between them - stays blank for them to date, and a date cleared by hand stays cleared (REQUIREMENTS §448).
// Run: npm run test:unit -- hr05AddedTopicDate
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData } from "../src/types";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { emptyLogRows, blankLogRow } from "../src/engine/recordDefaults";
import { ADDED_LINE, followHeader } from "../src/engine/headerFollowers";

const layout = () => getLogSheetLayout("hr-induction-staff")!;

function joinedSheet(): LogSheetData {
  ensureMasterSeeded();
  const printed = emptyLogRows("hr-induction-staff").map((r, i) => ({ ...r, id: `p${i}` }));
  assert.equal(printed.length, 7);
  const before: LogSheetData = { header: { dateOfJoining: "" }, rows: printed };
  return followHeader(layout(), before, { header: { dateOfJoining: "2025-08-01" }, rows: printed });
}

test("every printed F/HR/05 line takes the joining date", () => {
  const joined = joinedSheet();
  const date = String(joined.rows[0].plannedDate);
  assert.match(date, /^2025-08-0\d$/);
  assert.ok(joined.rows.every((r) => r.plannedDate === date));
});

test("a line added under the topics, or between them, stays blank; it keeps its own date when the joining date moves", () => {
  const joined = joinedSheet();
  const under = { ...blankLogRow(layout(), "added-under"), parameter: "Machine safety" };
  const between = { ...blankLogRow(layout(), "added-between") };
  const rows = [...joined.rows.slice(0, 2), between, ...joined.rows.slice(2), under];
  const saved = followHeader(layout(), joined, { ...joined, rows });
  for (const id of ["added-under", "added-between"]) {
    const row = saved.rows.find((r) => r.id === id)!;
    assert.equal(String(row.plannedDate ?? ""), "", `${id}: no Planned Date`);
    assert.equal(row[ADDED_LINE], "1");
  }
  // Saved again (another box typed): still blank.
  const again = followHeader(layout(), saved, { ...saved, header: { ...saved.header, name: "Nisarg" } });
  assert.equal(String(again.rows.find((r) => r.id === "added-under")!.plannedDate ?? ""), "");
  // Dated by hand, then the joining date changes: printed lines move, the added one keeps its own.
  const dated: LogSheetData = { ...again, rows: again.rows.map((r) => (r.id === "added-under" ? { ...r, plannedDate: "2025-08-20" } : r)) };
  const moved = followHeader(layout(), dated, { ...dated, header: { ...dated.header, dateOfJoining: "2025-08-11" } });
  assert.equal(String(moved.rows.find((r) => r.id === "p0")!.plannedDate), "2025-08-11");
  assert.equal(moved.rows.find((r) => r.id === "added-under")!.plannedDate, "2025-08-20");
  assert.equal(String(moved.rows.find((r) => r.id === "added-between")!.plannedDate ?? ""), "");
});

test("a Planned Date the person clears stays cleared", () => {
  const joined = joinedSheet();
  const cleared: LogSheetData = { ...joined, rows: joined.rows.map((r) => (r.id === "p6" ? { ...r, plannedDate: "" } : r)) };
  const saved = followHeader(layout(), joined, cleared);
  assert.equal(String(saved.rows.find((r) => r.id === "p6")!.plannedDate ?? ""), "");
});
