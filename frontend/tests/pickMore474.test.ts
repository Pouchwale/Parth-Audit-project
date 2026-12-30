// SEVERAL NAMES IN ONE CELL, JOINED WITH " / " (F/SYS/06's Auditee, the owner, 30-Dec-2026, REQUIREMENTS §474).
// Run: npm run test:unit -- pickMore474
import test from "node:test";
import assert from "node:assert/strict";
import { pickedNames, withPickedName } from "../src/engine/pickMore";
import { INTERNAL_AUDITEES, SYS_INTERNAL_AUDIT_LAYOUTS } from "../src/data/seed/sysInternalAuditLayouts";

test("§474 names picked one after another are joined with /", () => {
  let cell = "";
  cell = withPickedName(cell, "Shail Patel", " / ");
  assert.equal(cell, "Shail Patel");
  cell = withPickedName(cell, "Kapila Barad", " / ");
  assert.equal(cell, "Shail Patel / Kapila Barad");
  cell = withPickedName(cell, "Virat Rajgor", " / ");
  assert.equal(cell, "Shail Patel / Kapila Barad / Virat Rajgor");
  assert.deepEqual(pickedNames(cell, " / "), ["Shail Patel", "Kapila Barad", "Virat Rajgor"]);
});

test("§474 a name already in the cell is not added twice; typed words are kept", () => {
  assert.equal(withPickedName("Shail Patel / Kapila Barad", "kapila barad", " / "), "Shail Patel / Kapila Barad");
  assert.equal(withPickedName("Production team ", "Akash Patel", " / "), "Production team / Akash Patel");
  assert.equal(withPickedName("Shail Patel/Akash Patel", "Akash Patel", " / "), "Shail Patel/Akash Patel");
});

test("§474 F/SYS/06's Auditee offers its six names to pick more of", () => {
  const auditee = SYS_INTERNAL_AUDIT_LAYOUTS["sys-audit-plan"].columns.find((c) => c.key === "auditee");
  assert.deepEqual(auditee?.pickMore, { names: INTERNAL_AUDITEES, joiner: " / " });
});
