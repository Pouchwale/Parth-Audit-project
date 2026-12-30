// THE INTERNAL AUDIT CHAIN F/SYS/05 -> 06 -> 10 -> 03 (the owner, 30-Dec-2026, REQUIREMENTS §480).
// Run: npm run test:unit -- internalAuditChain480
import test from "node:test";
import assert from "node:assert/strict";
import {
  actualDateOf,
  auditDaysOfSchedule,
  auditTimesFor,
  auditeeFor,
  auditorFor,
  changeRequestFromNc,
  ncItemsOf,
  ncReportNo,
  planDateFor,
  planFor,
} from "../src/engine/internalAuditChain";
import { timeRangeOf } from "../src/engine/timeRange";
import { AUDIT_SCHEDULE_DEPARTMENTS, INTERNAL_AUDITORS } from "../src/data/seed/sysInternalAuditLayouts";

const open = () => false;

test("§480 F/SYS/05's Actual days are the audit days, a person's date included", () => {
  assert.equal(actualDateOf("17.06", 2027, 5), "2027-06-17");
  assert.equal(actualDateOf("5/2/27", 2027, 1), "2027-02-05");
  assert.equal(actualDateOf("17.07", 2027, 5), ""); // not the month's own
  assert.equal(actualDateOf("done", 2027, 5), "");
  const rows = [{ id: "r1", department: "PERSONNEL", marPlan: "X", marActual: "09.03" }];
  const days = auditDaysOfSchedule(rows, 2027, "2027-03-31", open);
  assert.ok(days.some((d) => d.date === "2027-03-09" && d.department === "PERSONNEL" && d.month === "mar"));
  // The system's own day for the second half is not there before its time.
  assert.ok(days.every((d) => d.date <= "2027-03-31"));
});

test("§480 the plan: a week before, never on a Thursday; auditor never the auditee; times 9 am to 6 pm", () => {
  const planDate = planDateFor("2027-03-18", open); // 18-Mar-2027 is a Thursday, so the 11th is too
  assert.notEqual(new Date(`${planDate}T00:00:00`).getDay(), 4);
  assert.ok(planDate < "2027-03-11");
  for (const department of AUDIT_SCHEDULE_DEPARTMENTS) {
    for (const date of ["2027-02-05", "2027-08-12", "2028-01-20"]) {
      const auditor = auditorFor(date, department);
      assert.ok((INTERNAL_AUDITORS as readonly string[]).includes(auditor));
      assert.notEqual(auditor, auditeeFor(department), `${department} ${date}`);
    }
  }
  for (const date of ["2027-02-05", "2027-08-12", "2027-11-03"]) {
    const times = auditTimesFor(date, AUDIT_SCHEDULE_DEPARTMENTS.slice(0, 2));
    let last = "";
    for (const t of times) {
      const { from, to } = timeRangeOf(t);
      assert.ok(from >= "09:00" && to <= "18:00" && from < to, t);
      assert.ok(!last || from > last, "the second after the first");
      last = to;
    }
  }
  const plan = planFor("2027-03-09", ["PERSONNEL"], "01/2027", "2027-03-02");
  assert.equal(plan.header.auditSrNo, "01/2027");
  assert.equal(plan.header.auditTeamLeader, "Kapila Barad");
  assert.equal(plan.lines[0].function, "PERSONNEL");
  assert.equal(plan.lines[0].summaryName, "PERSONNEL");
  assert.equal(plan.lines[0].auditee, "Vinay Bhojak");
  assert.ok(plan.header.auditor1Department);
});

test("§480 the NC counts make the reports, and the report number is the paper's", () => {
  assert.deepEqual(ncItemsOf("Nil"), []);
  assert.deepEqual(ncItemsOf("N.A."), []);
  assert.deepEqual(ncItemsOf("0"), []);
  assert.equal(ncItemsOf("2").length, 2);
  assert.deepEqual(ncItemsOf("4.2.1, 4.7.6"), [{ clause: "4.2.1" }, { clause: "4.7.6" }]);
  assert.equal(ncReportNo("2024-04-10", 3), "Apr -24/03");
  assert.equal(ncReportNo("2025-02-17", 2), "Feb -25/02");
});

test("§480 an NC report makes its document change request, the NC as its reason", () => {
  const req = changeRequestFromNc({
    reportNo: "Apr -27/03",
    reportDate: "2027-04-12",
    deptAreaFunction: "PERSONNEL",
    clauseNo: "6.5.1",
    ncFindingStatement: "Beard snood not worn.",
    correctiveAction: "SOP revised.",
    auditorName: "Akash Patel",
  });
  assert.equal(req.requestSource, "Audit Observation");
  assert.equal(req.requestType, "Existing Document Change");
  assert.match(req.reasonForChange, /Apr -27\/03 of 12\.04\.2027/);
  assert.match(req.reasonForChange, /clause 6\.5\.1/);
  assert.match(req.reasonForChange, /Beard snood/);
  assert.equal(req.requestedByName, "Akash Patel");
});
