// F/QC/13, 34, 35, 36 and 37: every day of the month listed, New record on each, as many as needed (REQUIREMENTS §459).
// Run: npm run test:unit -- dayRecords
import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { MANY_A_DAY, daysOfMonth, unstartedSheet } from "../src/engine/dayRecords";
import { newRecordFromButton } from "../src/engine/newRecord";
import { createDefaultData } from "../src/engine/recordDefaults";

ensureDocumentsSeeded();
ensureMasterSeeded();
const TODAY = "2026-12-29";

test("every day of the month: today first, back to the 1st, then the days to come", () => {
  const days = daysOfMonth(2026, 11, [], TODAY);
  assert.equal(days.length, 31);
  assert.deepEqual([days[0].date, days[28].date, days[29].date, days[30].date], ["2026-12-29", "2026-12-01", "2026-12-30", "2026-12-31"]);
  assert.deepEqual(days.filter((d) => d.coming).map((d) => d.date), ["2026-12-30", "2026-12-31"]);
  assert.equal(daysOfMonth(2028, 1, [], TODAY).length, 29);
  assert.ok(daysOfMonth(2026, 10, [], TODAY).every((d) => !d.coming));
});

for (const id of MANY_A_DAY) {
  test(`${id}: four records on today and three on an earlier day, each its own`, () => {
    const doc = documentRepository.getById(id)!;
    const mine = () => recordRepository.query({ documentId: id, isDemo: false }) as RecordInstance[];
    const at = "2026-12-01T05:00:00.000Z";
    // The schedule's own sheet of the day, not started: the empty day, and the day's first record.
    const shell: RecordInstance = { id: `${id}-shell`, documentId: id, periodKey: `${id}:${TODAY}`, dueDate: TODAY, status: "Due", isDemo: false, data: createDefaultData(doc, TODAY, masterRepository.get()), createdAt: at, updatedAt: at };
    recordRepository.upsertMany([shell]);
    assert.ok(unstartedSheet(mine().find((r) => r.id === shell.id)!));
    assert.equal(newRecordFromButton(doc, false, TODAY).record.id, shell.id);
    recordRepository.upsert({ ...shell, status: "In Progress" });
    for (let i = 0; i < 3; i++) assert.equal(newRecordFromButton(doc, false, TODAY).existed, false);
    for (let i = 0; i < 3; i++) assert.equal(newRecordFromButton(doc, false, "2026-12-05").record.dueDate, "2026-12-05");
    const days = daysOfMonth(2026, 11, mine(), TODAY);
    const on = (d: string) => days.find((x) => x.date === d)!.records;
    assert.equal(on(TODAY).length, 4);
    assert.equal(on("2026-12-05").length, 3);
    assert.equal(new Set(mine().map((r) => r.periodKey)).size, 7);
  });
}
