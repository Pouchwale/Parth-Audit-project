// F/SYS/06: AN AUDITOR'S DEPARTMENT FROM THE NAME, F/SYS/05'S DEPARTMENTS ON THE FUNCTION BOXES (the owner, 30-Dec-2026,
// REQUIREMENTS §473).
// Run: npm run test:unit -- auditorDepartments473
import test from "node:test";
import assert from "node:assert/strict";
import { AUDIT_DEPARTMENTS_LIST, auditorDepartmentFill, SYS_INTERNAL_AUDIT_LAYOUTS } from "../src/data/seed/sysInternalAuditLayouts";

test("§473 each of the six names brings the owner's department", () => {
  const want: Record<string, string> = {
    "Kapila Barad": "PSTL/Manager - Lab",
    "Shashank Sheth": "External Expert",
    "Shail Patel": "CEO",
    "Akash Patel": "Manager - Production",
    "Vinay Bhojak": "Human Resource (HR)",
    "Virat Rajgor": "Director - Operations",
  };
  for (const [name, dept] of Object.entries(want)) {
    assert.deepEqual(auditorDepartmentFill("sys-audit-plan", "auditor1Name", name), { auditor1Department: dept });
    assert.deepEqual(auditorDepartmentFill("sys-audit-plan", "auditor2Name", ` ${name.toLowerCase()} `), { auditor2Department: dept });
  }
});

test("§473 another name, box or format fills nothing", () => {
  assert.equal(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "Some Other Name"), null);
  assert.equal(auditorDepartmentFill("sys-audit-plan", "auditTeamLeader", "Kapila Barad"), null);
  assert.equal(auditorDepartmentFill("sys-audit-nc", "auditorName", "Kapila Barad"), null);
});

test("§473 F/SYS/06's Function and F/SYS/10's Dept. / Area / Function offer the departments", () => {
  const plan = SYS_INTERNAL_AUDIT_LAYOUTS["sys-audit-plan"];
  const nc = SYS_INTERNAL_AUDIT_LAYOUTS["sys-audit-nc"];
  assert.equal(plan.columns.find((c) => c.key === "function")?.list, AUDIT_DEPARTMENTS_LIST);
  assert.equal(nc.headerFields.find((f) => f.key === "deptAreaFunction")?.list, AUDIT_DEPARTMENTS_LIST);
});

test("§476 the name taken away takes its department; a typed department stays", () => {
  const h = { auditor1Name: "Kapila Barad", auditor1Department: "PSTL/Manager - Lab" };
  assert.deepEqual(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "", h), { auditor1Department: "" });
  assert.deepEqual(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "Kapila Bara", h), { auditor1Department: "" });
  assert.deepEqual(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "Some Other Name", h), { auditor1Department: "" });
  const typed = { auditor1Name: "Kapila Barad", auditor1Department: "Quality" };
  assert.equal(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "Kapila Bara", typed), null);
  assert.deepEqual(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "", typed), { auditor1Department: "" });
  assert.equal(auditorDepartmentFill("sys-audit-plan", "auditor1Name", "", { auditor1Name: "x" }), null);
});

test("§477 the audit summary: departments on Dept. Name, N.A. / Nil / Closed on the rest", async () => {
  const { AUDIT_NC_STATES, AUDIT_NC_STATES_LIST } = await import("../src/data/seed/sysInternalAuditLayouts");
  assert.deepEqual([...AUDIT_NC_STATES], ["N.A.", "Nil", "Closed"]);
  const cols = SYS_INTERNAL_AUDIT_LAYOUTS["sys-audit-plan"].columns;
  assert.equal(cols.find((c) => c.key === "summaryName")?.list, AUDIT_DEPARTMENTS_LIST);
  for (const k of ["criticalNc", "criticalStatus", "majorNc", "majorStatus", "minorNc", "minorStatus"]) {
    assert.equal(cols.find((c) => c.key === k)?.list, AUDIT_NC_STATES_LIST, k);
  }
});
