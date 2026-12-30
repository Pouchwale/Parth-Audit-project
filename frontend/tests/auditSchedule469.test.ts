// F/SYS/05's AUDITS PLANNED AND DONE BY THE SYSTEM, TWICE A YEAR (the owner, 30-Dec-2026, REQUIREMENTS §469).
// Held to it: each department gets an X under Plan in one month of January-June and one of July-December, and the day it
// was done (dd.mm) under Actual in that same month; never a Thursday, a company holiday or a national holiday; the Actual
// date is written only once its day has come; a second run writes nothing; an X a person puts gets its date; a person's
// own writing stays.
// Run: npm run test:unit -- auditSchedule469
import test from "node:test";
import assert from "node:assert/strict";
import { auditScheduleDue, isAuditDayOff, paperDay } from "../src/engine/auditScheduleDates";
import { AUDIT_SCHEDULE_DEPARTMENTS, AUDIT_SCHEDULE_MONTH_KEYS } from "../src/data/seed/sysInternalAuditLayouts";
import { SEED_MASTER_DATA } from "../src/data/seed/masterData";

const holidays = new Set((SEED_MASTER_DATA.holidays ?? []).map((h) => h.date));
const closed = (iso: string) => holidays.has(iso);
const blank = () => AUDIT_SCHEDULE_DEPARTMENTS.map((department) => ({ department }) as Record<string, string>);
const isoFrom = (cell: string, year: number) => `${year}-${cell.slice(3, 5)}-${cell.slice(0, 2)}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function cellsOf(row: Record<string, string>, which: "Plan" | "Actual") {
  return AUDIT_SCHEDULE_MONTH_KEYS.map((m, i) => ({ i, v: row[`${m}${which}`] ?? "" })).filter((x) => x.v);
}

test("§469 2026, filled on 30-Dec-2026: X twice a year for every department, its date done in that month, none on a day off", () => {
  const rows = auditScheduleDue(blank(), 2026, "2026-12-30", closed)!;
  assert.ok(rows);
  const table: string[] = [];
  for (const row of rows) {
    const plans = cellsOf(row, "Plan");
    const actuals = cellsOf(row, "Actual");
    assert.equal(plans.length, 2, row.department);
    assert.ok(plans.every((p) => p.v === "X"), `${row.department}: X under Plan`);
    assert.ok(plans[0].i <= 5 && plans[1].i >= 6, `${row.department}: one in each half`);
    assert.deepEqual(actuals.map((a) => a.i), plans.map((p) => p.i), `${row.department}: Actual under the planned month`);
    for (const { i, v } of actuals) {
      assert.match(v, /^\d\d\.\d\d$/);
      const iso = isoFrom(v, 2026);
      assert.equal(Number(iso.slice(5, 7)) - 1, i, `${v} in its month's column`);
      assert.notEqual(new Date(iso).getDay(), 4, `${row.department} ${v} is a Thursday`);
      assert.ok(!isAuditDayOff(iso, closed), `${row.department} ${v} is a day off`);
    }
    table.push(`${row.department.padEnd(44)} ${actuals.map((a) => `X ${MONTHS[a.i]} done ${a.v}`).join("   ")}`);
  }
  console.log(table.join("\n"));
  assert.equal(auditScheduleDue(rows, 2026, "2026-12-30", closed), null, "a second run writes nothing");
});

test("§469 a year not yet begun: X's only, each date waits for its day", () => {
  const rows = auditScheduleDue(blank(), 2027, "2026-12-30", closed)!;
  for (const row of rows) {
    assert.equal(cellsOf(row, "Plan").length, 2);
    assert.equal(cellsOf(row, "Actual").length, 0);
  }
  const mid = auditScheduleDue(rows, 2027, "2027-06-30", closed)!;
  for (const row of mid) assert.deepEqual(cellsOf(row, "Actual").map((a) => a.i <= 5), [true]);
});

test("§469 the same every time; never 26 Jan, 15 Aug, 2 Oct or a Thursday", () => {
  assert.deepEqual(auditScheduleDue(blank(), 2026, "2026-12-30", closed), auditScheduleDue(blank(), 2026, "2026-12-30", closed));
  for (const d of ["2030-01-26", "2030-08-15", "2030-10-02", "2026-12-24"]) assert.ok(isAuditDayOff(d, () => false), d);
});

test("§469 an X a person puts gets its date in that month; a person's own writing stays", () => {
  const rows = blank();
  rows[0] = { department: rows[0].department, marPlan: "X", marActual: "13.03" }; // planned and done by a person
  rows[1] = { department: rows[1].department, aprPlan: "X" }; // a person's X, no date yet
  rows[2] = { department: rows[2].department, febPlan: "X", mayPlan: "X" }; // two in a half: the person's own plan
  const out = auditScheduleDue(rows, 2026, "2026-12-30", closed)!;
  assert.equal(out[0].marActual, "13.03");
  assert.equal(cellsOf(out[0], "Plan").length, 2, "July-December still planned");
  assert.match(out[1].aprActual, /^\d\d\.04$/);
  assert.ok(!isAuditDayOff(isoFrom(out[1].aprActual, 2026), closed));
  assert.equal(cellsOf(out[2], "Actual").filter((a) => a.i <= 5).length, 0, "two X's in a half left alone");
  assert.equal(paperDay("2026-06-17"), "17.06");
});
