// F/SYS/05's AUDIT DATES BY THE SYSTEM, TWICE A YEAR (the owner, 30-Dec-2026, REQUIREMENTS §469).
// Held to it: each department gets one Plan date in January-June and one in July-December, written dd.mm in that month's
// Plan cell; never a Thursday, a company holiday or a national holiday; the Actual date is the planned day or a little
// later in the same month and is written only once its day has come; a second run writes nothing; a person's own dates stay.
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

function datesOf(row: Record<string, string>, which: "Plan" | "Actual") {
  return AUDIT_SCHEDULE_MONTH_KEYS.map((m, i) => ({ i, v: row[`${m}${which}`] ?? "" })).filter((x) => x.v);
}

test("§469 2026, filled on 30-Dec-2026: two audits a year for every department, none on a day off", () => {
  const rows = auditScheduleDue(blank(), 2026, "2026-12-30", closed)!;
  assert.ok(rows);
  const table: string[] = [];
  for (const row of rows) {
    const plans = datesOf(row, "Plan");
    const actuals = datesOf(row, "Actual");
    assert.equal(plans.length, 2, row.department);
    assert.ok(plans[0].i <= 5 && plans[1].i >= 6, `${row.department}: one in each half`);
    assert.deepEqual(actuals.map((a) => a.i), plans.map((p) => p.i), `${row.department}: Actual under the planned month`);
    for (const { i, v } of [...plans, ...actuals]) {
      assert.match(v, /^\d\d\.\d\d$/);
      const iso = isoFrom(v, 2026);
      assert.equal(Number(iso.slice(5, 7)) - 1, i, `${v} in its month's column`);
      assert.notEqual(new Date(iso).getDay(), 4, `${row.department} ${v} is a Thursday`);
      assert.ok(!isAuditDayOff(iso, closed), `${row.department} ${v} is a day off`);
    }
    for (let k = 0; k < 2; k++) assert.ok(isoFrom(actuals[k].v, 2026) >= isoFrom(plans[k].v, 2026), "done on or after the day planned");
    table.push(`${row.department.padEnd(44)} plan ${plans.map((p) => p.v).join(", ")}  actual ${actuals.map((a) => a.v).join(", ")}`);
  }
  console.log(table.join("\n"));
  assert.equal(auditScheduleDue(rows, 2026, "2026-12-30", closed), null, "a second run writes nothing");
});

test("§469 a year not yet begun: Plan dates only, Actual waits for its day", () => {
  const rows = auditScheduleDue(blank(), 2027, "2026-12-30", closed)!;
  for (const row of rows) {
    assert.equal(datesOf(row, "Plan").length, 2);
    assert.equal(datesOf(row, "Actual").length, 0);
  }
  // Half-way through 2027: January-June's Actual in, July-December's still waiting.
  const mid = auditScheduleDue(rows, 2027, "2027-06-30", closed)!;
  for (const row of mid) assert.deepEqual(datesOf(row, "Actual").map((a) => a.i <= 5), [true]);
});

test("§469 the same dates every time; never 26 Jan, 15 Aug or 2 Oct", () => {
  assert.deepEqual(auditScheduleDue(blank(), 2026, "2026-12-30", closed), auditScheduleDue(blank(), 2026, "2026-12-30", closed));
  for (const d of ["2030-01-26", "2030-08-15", "2030-10-02"]) assert.ok(isAuditDayOff(d, () => false), d);
  assert.ok(isAuditDayOff("2026-12-24", () => false), "a Thursday");
});

test("§469 a person's own writing stays; a carried X keeps its month", () => {
  const rows = blank();
  rows[0] = { department: rows[0].department, marPlan: "12.03", marActual: "13.03" }; // a person's January-June
  rows[1] = { department: rows[1].department, aprPlan: "X" }; // carried from last year
  const out = auditScheduleDue(rows, 2026, "2026-12-30", closed)!;
  assert.equal(out[0].marPlan, "12.03");
  assert.equal(out[0].marActual, "13.03");
  assert.equal(datesOf(out[0], "Plan").length, 2, "July-December still filled");
  assert.match(out[1].aprPlan, /^\d\d\.04$/);
  assert.match(out[1].aprActual, /^\d\d\.04$/);
  assert.equal(paperDay("2026-06-17"), "17.06");
});
