// F/QC/13, 34, 35, 36 and 37: the day picked on the calendar takes as many records as needed (REQUIREMENTS §459, §460).
// Run: npm run test:unit -- dayRecords
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { MANY_A_DAY, recordsOnDay, unstartedSheet } from "../src/engine/dayRecords";
import { newRecordFromButton } from "../src/engine/newRecord";
import { createDefaultData } from "../src/engine/recordDefaults";

ensureDocumentsSeeded();
ensureMasterSeeded();
const TODAY = "2026-12-29";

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
    const on = (d: string) => recordsOnDay(mine(), d);
    assert.equal(on(TODAY).length, 4);
    assert.equal(on("2026-12-05").length, 3);
    assert.equal(new Set(mine().map((r) => r.periodKey)).size, 7);
  });
}

test("the five pages open a day from the Calendar button, with no list of empty days", () => {
  const page = readFileSync(path.join(process.env.DCRS_REPO_ROOT ?? process.cwd(), "frontend", "src", "pages", "DocumentRecordsPage.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.match(page, /\{byDay && \([\s\S]{0,80}<DayCalendar/);
  assert.match(page, /onPick=\{openDay\}/);
  assert.match(page, /newRecordFromButton\(doc, isDemo, day \?\? usual\)/);
  assert.doesNotMatch(page, /daysOfMonth/);
});
