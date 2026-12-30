// A TIME FROM - TO IN ONE CELL (F/SYS/06's Audit Time, the owner, 30-Dec-2026, REQUIREMENTS §475).
// Run: npm run test:unit -- timeRange475
import test from "node:test";
import assert from "node:assert/strict";
import { clockWords, QUARTER_HOURS, timeRangeOf, timeRangeWords } from "../src/engine/timeRange";
import { SYS_INTERNAL_AUDIT_LAYOUTS } from "../src/data/seed/sysInternalAuditLayouts";

test("§475 From 9:00 and To 13:30 write 9:00 am to 1:30 pm, and read back", () => {
  assert.equal(timeRangeWords("09:00", "13:30"), "9:00 am to 1:30 pm");
  assert.deepEqual(timeRangeOf("9:00 am to 1:30 pm"), { from: "09:00", to: "13:30" });
  assert.deepEqual(timeRangeOf("9:00 AM to 1:30 PM"), { from: "09:00", to: "13:30" });
});

test("§475 one end picked, then the other", () => {
  assert.equal(timeRangeWords("09:00", ""), "9:00 am to");
  assert.deepEqual(timeRangeOf("9:00 am to"), { from: "09:00", to: "" });
  assert.equal(timeRangeWords("", "13:30"), "to 1:30 pm");
  assert.deepEqual(timeRangeOf("to 1:30 pm"), { from: "", to: "13:30" });
  assert.equal(timeRangeWords("", ""), "");
});

test("§475 noon, midnight and words that are not a range", () => {
  assert.equal(clockWords("00:00"), "12:00 am");
  assert.equal(clockWords("12:15"), "12:15 pm");
  assert.deepEqual(timeRangeOf("12:00 am to 12:00 pm"), { from: "00:00", to: "12:00" });
  assert.deepEqual(timeRangeOf("Whole day"), { from: "", to: "" });
  assert.equal(QUARTER_HOURS.length, 96);
  assert.equal(QUARTER_HOURS[37], "09:15");
});

test("§475 F/SYS/06's Audit Time is a From - To", () => {
  assert.equal(SYS_INTERNAL_AUDIT_LAYOUTS["sys-audit-plan"].columns.find((c) => c.key === "auditTime")?.timeRange, true);
});
