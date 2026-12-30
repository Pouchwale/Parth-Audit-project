// F/SYS/10: COMMON HYGIENE NCs TO PICK (the owner, 30-Dec-2026, REQUIREMENTS §478).
// Run: npm run test:unit -- hygieneNc478
import test from "node:test";
import assert from "node:assert/strict";
import { HYGIENE_NCS, hygieneNcFill } from "../src/data/seed/sysAuditHygieneNcs";

const nc = (label: string) => HYGIENE_NCS.find((n) => n.label === label)!;

test("§478 the list holds the owner's examples, each with a clause, root cause and actions", () => {
  for (const label of ["Beard snood not worn", "Nail polish found", "Long nails found"]) assert.ok(nc(label), label);
  assert.match(nc("Long nails found").correction, /nail cutter/i);
  assert.match(nc("Nail polish found").correction, /nail polish remover/i);
  assert.equal(nc("Beard snood not worn").clause, "6.5.1");
  assert.equal(new Set(HYGIENE_NCS.map((n) => n.label)).size, HYGIENE_NCS.length);
  for (const n of HYGIENE_NCS) for (const k of ["finding", "clause", "rootCause", "correction", "correctiveAction"] as const) assert.ok(n[k].trim(), `${n.label} ${k}`);
});

test("§478 a pick on an empty report fills the finding, clause, root cause, actions, PERSONNEL and Non-Conformance", () => {
  const n = nc("Long nails found");
  assert.deepEqual(hygieneNcFill({}, n.label), {
    ncFindingStatement: n.finding,
    clauseNo: "6.2.1",
    rootCause: n.rootCause,
    correctionAction: n.correction,
    correctiveAction: n.correctiveAction,
    deptAreaFunction: "PERSONNEL",
    ncType: "Non-Conformance",
  });
});

test("§478 a second pick changes what the first filled; typed words and chosen boxes stay", () => {
  const first = { ...hygieneNcFill({}, "Nail polish found")! };
  const second = hygieneNcFill(first, "Long nails found")!;
  assert.equal(second.rootCause, nc("Long nails found").rootCause);
  assert.equal(second.correctionAction, nc("Long nails found").correction);
  assert.equal(second.deptAreaFunction, undefined);
  const typed = { ...first, rootCause: "Our own root cause", deptAreaFunction: "SITE STANDARDS", ncType: "Observation" };
  const third = hygieneNcFill(typed, "Long nails found")!;
  assert.equal(third.rootCause, undefined);
  assert.equal(third.ncFindingStatement, nc("Long nails found").finding);
  assert.equal(third.deptAreaFunction, undefined);
  assert.equal(third.ncType, undefined);
  assert.equal(hygieneNcFill({}, "Not on the list"), null);
});
