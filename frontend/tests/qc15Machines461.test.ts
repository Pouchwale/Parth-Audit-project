// F/QC/15-A to G: the machine box is a drop-down of the plant's printing machines (REQUIREMENTS §461, the owner 29-Dec-2026).
// Run: npm run test:unit -- qc15Machines461
import test from "node:test";
import assert from "node:assert/strict";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { LINE_CLEARANCE_MACHINES } from "../src/data/seed/qcLineClearanceLayouts";

const SEVEN = [
  "qc-line-clearance-printing",
  "qc-line-clearance-punching",
  "qc-line-clearance-qc-machine",
  "qc-line-clearance-qc-manual",
  "qc-line-clearance-slitting",
  "qc-line-clearance-sleeve-gluing",
  "qc-line-clearance-sleeve-cutting",
];

test("§461 the list is the owner's five machines, in his order", () => {
  assert.deepEqual(LINE_CLEARANCE_MACHINES, ["Gallus", "Lombardi", "AKO 520", "AKO 320", "AKO 670"]);
});

test("§461 every one of F/QC/15-A to G picks its machine from that list, still carried to the next sheet", () => {
  for (const id of SEVEN) {
    const layout = getLogSheetLayout(id);
    assert.ok(layout, id);
    const box = layout!.headerFields.find((f) => f.key === "machineName");
    assert.ok(box, `${id} has its machine box`);
    assert.equal(box!.type, "select", id);
    assert.deepEqual(box!.options, LINE_CLEARANCE_MACHINES, id);
    assert.equal(box!.autoFill?.carryForward, true, id);
  }
});
