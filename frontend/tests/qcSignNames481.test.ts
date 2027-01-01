// QC'S SIGN LIST (REQUIREMENTS §481): four names on every QC document, added to and deleted from in the app.
import test from "node:test";
import assert from "node:assert/strict";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { departmentOfDocument } from "../src/data/seed/departments";
import { addQcSignName, deleteQcSignName, isSignLine, qcSignBoxes, qcSignNames } from "../src/engine/qcSignNames";
import { qcNameLists, QC_PEOPLE_LIST } from "../src/engine/calibrationSigner";

ensureDocumentsSeeded();
const boxes = (id: string) => qcSignBoxes(id, getLogSheetLayout(id));

test("§481 the list starts as the owner's four names, and is changed by adding and deleting", () => {
  assert.deepEqual(qcSignNames(), ["Kapila Barad", "Roshni Senma", "Harsh Parmar", "Meet Patel"]);
  assert.equal(addQcSignName("  New   Person ", "QC"), null);
  assert.deepEqual(qcSignNames().slice(-1), ["New Person"]);
  assert.match(addQcSignName("new person", "QC")!, /already/);
  assert.match(addQcSignName("  ", "QC")!, /Type a name/);
  assert.equal(deleteQcSignName("Meet Patel", "QC"), null);
  assert.deepEqual(qcSignNames(), ["Kapila Barad", "Roshni Senma", "Harsh Parmar", "New Person"]);
  for (const n of qcSignNames()) deleteQcSignName(n, "QC");
  assert.deepEqual(qcSignNames(), [], "an emptied list stays empty");
});

test("§481 every QC document's sign boxes offer it; an operator's, a customer's and a reading's do not", () => {
  const found: Record<string, string[]> = {};
  for (const d of documentRepository.getAll()) if (departmentOfDocument(d.id) === "QC") found[d.id] = boxes(d.id);
  if (process.env.SHOW) console.log(JSON.stringify(found, null, 1));
  const none = Object.keys(found).filter((id) => found[id].length === 0 && getLogSheetLayout(id));
  // F/QC/11 and F/QC/42 sign on a line, not in a column; the rest print no sign box.
  assert.deepEqual(none.sort(), ["qc-calibration-master-list", "qc-coa-label", "qc-coa-sleeve", "qc-gsm-plate-calibration", "qc-minutes-of-meetings", "qc-portable-items"]);
  assert.deepEqual(boxes("qc-bopp-film"), ["inspectedBy", "approvedBy"]);
  assert.deepEqual(boxes("qc-line-clearance-printing"), ["verifiedByIpqcClearance", "verifiedByIpqcNewJob"]);
  assert.deepEqual(boxes("qc-inprocess-printing"), ["qaPerson", "signOffName", "qaSign"]);
  assert.deepEqual(boxes("qc-test-reliability-label"), ["inspector1", "inspector2", "inspector3", "inspector4"]);
  assert.deepEqual(boxes("qc-ruler-verification"), ["performedBy"]);
  assert.deepEqual(boxes("prd-sharp-object-issue"), []);
});

test("§481 F/QC/42's CHECKED BY and VERIFIED BY lines offer it in every month", () => {
  const line = { id: "r", parameter: "STOP WATCH - CHECKED BY – QC SUPERVISOR", m04: "", m05: "" } as never;
  assert.deepEqual(qcNameLists("qc-portable-items", line, undefined), { m04: QC_PEOPLE_LIST, m05: QC_PEOPLE_LIST });
  assert.equal(isSignLine("qc-portable-items", { id: "r", parameter: "STOP WATCH - DATE" } as never), false);
});
