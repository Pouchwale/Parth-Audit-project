// F/SYS/05: EACH DEPARTMENT ITS OWN MONTH AND DATE (the owner, 1-Jan-2027, REQUIREMENTS §491: "make sure every department
// has unique date and month"). From 2027 the six departments share no month in either half, so no two share a date; an X
// the system put earlier in a shared month (audit not yet done) moves to a free month; a person's X stays where it is;
// a second run writes nothing; 2026 is left as it was.
// Run: npm run test:unit -- auditSchedule491
import test from "node:test";
import assert from "node:assert/strict";
import { auditMonth, auditScheduleDue, isAuditDayOff } from "../src/engine/auditScheduleDates";
import { AUDIT_SCHEDULE_DEPARTMENTS, AUDIT_SCHEDULE_MONTH_KEYS } from "../src/data/seed/sysInternalAuditLayouts";
import { SEED_MASTER_DATA } from "../src/data/seed/masterData";

const holidays = new Set((SEED_MASTER_DATA.holidays ?? []).map((h) => h.date));
const closed = (iso: string) => holidays.has(iso);
const blank = () => AUDIT_SCHEDULE_DEPARTMENTS.map((department) => ({ department }) as Record<string, string>);
const planMonths = (row: Record<string, string>) => AUDIT_SCHEDULE_MONTH_KEYS.map((m, i) => (row[`${m}Plan`] ? i : -1)).filter((i) => i >= 0);
const actualOf = (row: Record<string, string>, m: number) => row[`${AUDIT_SCHEDULE_MONTH_KEYS[m]}Actual`] ?? "";

test("2027 on 31-Dec-2027: six departments, six different months in each half, twelve different dates, none a day off", () => {
  const rows = auditScheduleDue(blank(), 2027, "2027-12-31", closed)!;
  const h1 = rows.map((r) => planMonths(r).filter((m) => m < 6));
  const h2 = rows.map((r) => planMonths(r).filter((m) => m >= 6));
  assert.ok(h1.every((x) => x.length === 1) && h2.every((x) => x.length === 1));
  assert.equal(new Set(h1.flat()).size, 6, "January-June: a month each");
  assert.equal(new Set(h2.flat()).size, 6, "July-December: a month each");
  const dates = rows.flatMap((r) => planMonths(r).map((m) => actualOf(r, m)));
  assert.equal(new Set(dates).size, 12, "twelve different dates");
  for (const d of dates) assert.ok(!isAuditDayOff(`2027-${d.slice(3, 5)}-${d.slice(0, 2)}`, closed), d);
  assert.equal(auditScheduleDue(rows, 2027, "2027-12-31", closed), null, "a second run writes nothing");
});

test("system X's sharing a month (audit not done) are moved apart; a person's X stays", () => {
  const rows = blank();
  // The X's the old rule put in 2027 (each department's own hashed month): some share one.
  rows.forEach((r) => {
    r[`${AUDIT_SCHEDULE_MONTH_KEYS[auditMonth(r.department, 2027, 0)]}Plan`] = "X";
  });
  assert.ok(new Set(rows.map((r) => auditMonth(r.department, 2027, 0))).size < 6, "the old rule had two departments in one month");
  // A person planned Personnel in June by hand (not the system's month for it).
  const personnel = rows[5];
  for (const m of AUDIT_SCHEDULE_MONTH_KEYS.slice(0, 6)) delete personnel[`${m}Plan`];
  const own = [0, 1, 2, 3, 4, 5].find((m) => m !== auditMonth(personnel.department, 2027, 0) && m !== auditMonth(personnel.department, 2026, 0))!;
  personnel[`${AUDIT_SCHEDULE_MONTH_KEYS[own]}Plan`] = "X";
  const out = auditScheduleDue(rows, 2027, "2027-01-01", closed)!;
  const h1 = out.map((r) => planMonths(r).filter((m) => m < 6));
  assert.ok(h1.every((x) => x.length === 1), JSON.stringify(h1));
  assert.equal(new Set(h1.flat()).size, 6, "no two departments share a month");
  assert.deepEqual(h1[5], [own], "the person's month stays");
});

test("2026 keeps the rule it was filled by", () => {
  const rows = auditScheduleDue(blank(), 2026, "2026-12-30", closed)!;
  rows.forEach((r) => assert.ok(planMonths(r).includes(auditMonth(r.department, 2026, 0)), r.department));
});
