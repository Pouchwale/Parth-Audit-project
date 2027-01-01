// A SCORE FOR A DAY, A MONTH, A YEAR OR FROM – TO, AND EVERY MONTH'S SCORE (REQUIREMENTS §486; the owner, 1-Jan-2027):
// "every month scoring show be visible and in that give filter like particular day, date, month, year ... score is only
// based that if assigned document to the user". Run: npm run test:unit -- scoreFilter486
import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { setAccessRules, setAccessScope, setDepartmentScope } from "../src/engine/departmentScope";
import type { Person } from "../src/engine/performance";
import { createDefaultData } from "../src/engine/recordDefaults";
import { asKind, coversMonth, filterRange, isAhead, monthsShown, stepFilter, thisMonthFilter, yearsOffered, type ScoreFilter } from "../src/engine/scoreFilter";

if (typeof (globalThis as { location?: unknown }).location === "undefined") {
  Object.defineProperty(globalThis, "location", { value: { hash: "#/dashboard", hostname: "localhost" }, configurable: true, writable: true });
}
const { monthScorecards, periodScorecards, teamFrom } = await import("../src/components/common/TeamScoreCard");

ensureDocumentsSeeded();
ensureMasterSeeded();

const TODAY = "2027-01-01";
const month = (year: number, m: number): ScoreFilter => ({ kind: "month", year, month: m - 1 });
const range = (f: ScoreFilter) => [filterRange(f).from, filterRange(f).to];
const named = (list: { year: number; month: number }[]) => list.map((m) => `${m.year}-${m.month + 1}`);

test("each filter covers its own days", () => {
  assert.deepEqual(range({ kind: "day", date: "2026-12-29" }), ["2026-12-29", "2026-12-29"]);
  assert.equal(filterRange({ kind: "day", date: "2026-12-29" }).label, "Tue 29-12-2026");
  assert.deepEqual(range(month(2028, 2)), ["2028-02-01", "2028-02-29"]);
  assert.deepEqual(range({ kind: "year", year: 2026 }), ["2026-01-01", "2026-12-31"]);
  assert.deepEqual(range({ kind: "dates", from: "2026-12-20", to: "2026-12-05" }), ["2026-12-05", "2026-12-20"], "turned about");
});

test("changing the kind keeps to the same days, never after today", () => {
  assert.deepEqual(asKind(month(2026, 11), "day", TODAY), { kind: "day", date: "2026-11-30" });
  assert.deepEqual(asKind(thisMonthFilter(TODAY), "day", TODAY), { kind: "day", date: TODAY });
  assert.deepEqual(asKind({ kind: "day", date: "2026-11-09" }, "month", TODAY), month(2026, 11));
  assert.deepEqual(asKind({ kind: "year", year: 2026 }, "month", TODAY), month(2026, 12));
  assert.deepEqual(asKind(month(2026, 11), "dates", TODAY), { kind: "dates", from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(asKind(month(2026, 11), "year", TODAY), { kind: "year", year: 2026 });
});

test("before and after step over a year's end and stop at today", () => {
  assert.deepEqual(stepFilter(month(2027, 1), -1, TODAY), month(2026, 12));
  assert.equal(stepFilter(month(2027, 1), 1, TODAY), null);
  assert.deepEqual(stepFilter({ kind: "day", date: "2026-12-31" }, 1, TODAY), { kind: "day", date: TODAY });
  assert.equal(stepFilter({ kind: "day", date: TODAY }, 1, TODAY), null);
  assert.equal(stepFilter({ kind: "year", year: 2027 }, 1, TODAY), null);
});

test("twelve months are always shown: the last twelve, or the year chosen", () => {
  const last12 = named(monthsShown(thisMonthFilter(TODAY), TODAY));
  assert.equal(last12.length, 12);
  assert.deepEqual([last12[0], last12[11]], ["2026-2", "2027-1"], "January does not open on an empty year");
  const y = monthsShown({ kind: "year", year: 2027 }, TODAY);
  assert.deepEqual([named(y)[0], named(y)[11]], ["2027-1", "2027-12"]);
  assert.deepEqual([isAhead(y[0], TODAY), isAhead(y[1], TODAY)], [false, true]);
  assert.equal(named(monthsShown(month(2025, 6), TODAY))[0], "2025-1", "an older month: its own year");
  assert.equal(coversMonth({ kind: "day", date: "2026-12-29" }, { year: 2026, month: 11 }), true);
  assert.equal(coversMonth(month(2026, 11), { year: 2026, month: 11 }), false);
  assert.deepEqual(yearsOffered("2025-03-01", TODAY), [2027, 2026, 2025]);
  assert.deepEqual(yearsOffered(null, TODAY), [2027]);
});

const byNumber = (formatNo: string) => documentRepository.getAllUnscoped().find((d) => d.formatNo === formatNo)!;
function record(formatNo: string, dueDate: string, filled: boolean): RecordInstance {
  const doc = byNumber(formatNo);
  return {
    id: `s486-${doc.id}-${dueDate}`,
    documentId: doc.id,
    periodKey: `${doc.id}:s486:${dueDate}`,
    dueDate,
    status: filled ? "Submitted" : "Due",
    isDemo: false,
    data: createDefaultData(doc, dueDate, masterRepository.get()),
    submittedAt: filled ? `${dueDate}T06:00:00.000Z` : undefined,
    submittedBy: filled ? "Raghunath Mane" : undefined,
    createdAt: `${dueDate}T03:00:00.000Z`,
    updatedAt: `${dueDate}T03:00:00.000Z`,
  } as RecordInstance;
}

test("every month's score is the month's own, and only the documents assigned to a person count", () => {
  // F/MNT/04 is Raghunath Mane's by the owner's table; F/QC/13 is not.
  recordRepository.upsertMany([
    record("F/MNT/04", "2026-11-02", true),
    record("F/MNT/04", "2026-11-09", false),
    record("F/MNT/04", "2026-12-07", true),
    record("F/QC/13", "2026-11-03", false),
  ]);
  const people: Person[] = [{ id: "r", name: "Raghunath Mane", role: "staff", departments: ["MNT"], email: "raghunath.mane@gpp.local" }];
  setAccessScope({ email: "admin@gpp.local", role: "admin", departments: [] }, null);
  try {
    const months = monthsShown(thisMonthFilter(TODAY), TODAY);
    const all = monthScorecards(people, months, TODAY, false);
    const line = (i: number) => teamFrom(all[i]).lines[0];
    const nov = months.findIndex((m) => m.month === 10);
    assert.deepEqual([line(nov).due, line(nov).done, line(nov).minus], [2, 1, -50], "F/QC/13 is not his: 2 due, not 3");
    assert.deepEqual([line(nov + 1).due, line(nov + 1).minus], [1, 0]);
    assert.equal(line(0).due, 0);
    // The strip and the filter can never disagree.
    months.forEach((m, i) => {
      const own = teamFrom(periodScorecards(people, filterRange({ kind: "month", ...m }), TODAY, false));
      assert.deepEqual(teamFrom(all[i]), own, `${m.year}-${m.month + 1}`);
    });
    const day = teamFrom(periodScorecards(people, filterRange({ kind: "day", date: "2026-11-09" }), TODAY, false)).lines[0];
    assert.deepEqual([day.due, day.done, day.minus], [1, 0, -100], "one day on its own");
  } finally {
    setDepartmentScope(null);
    setAccessRules(null);
  }
});
