// F/QC/35, 36 and 37: no daily dates, a new sheet every time New is pressed, the daily blanks go (REQUIREMENTS §458).
// Run: npm run test:unit -- qcByHand
import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { QC_BY_HAND, qcInspectionShellsCleaned } from "../src/data/qcInspectionCleanup";
import { newRecordFromButton } from "../src/engine/newRecord";
import { createDefaultData } from "../src/engine/recordDefaults";
import { deletionLog } from "../src/engine/recordCrud";

ensureDocumentsSeeded();
ensureMasterSeeded();

for (const id of QC_BY_HAND) {
  test(`${id}: as required with no override and with Daily set`, () => {
    assert.equal(documentRepository.getById(id)!.schedule.type, "as-required");
    const m = masterRepository.get();
    masterRepository.update({ scheduleOverrides: { ...(m.scheduleOverrides ?? {}), [id]: { schedule: { type: "daily" }, frequency: "Daily", since: "2026-11-01" } as never } });
    assert.equal(documentRepository.getById(id)!.schedule.type, "as-required");
    assert.equal(documentRepository.getById(id)!.frequency, "As Required");
  });

  test(`${id}: the daily blanks go, others stay, and New makes one every time`, () => {
    const doc = documentRepository.getById(id)!;
    const at = "2026-12-01T05:00:00.000Z";
    const sheet = (k: string, status: RecordInstance["status"], observation = "", extra: Partial<RecordInstance> = {}): RecordInstance => {
      const data = createDefaultData(doc, "2026-12-10", masterRepository.get()) as { header: object; rows: { observation?: unknown }[] };
      return { id: `${id}-${k}`, documentId: id, periodKey: `${id}:${k}`, dueDate: "2026-12-10", status, isDemo: false,
        data: { ...data, rows: data.rows.map((r, i) => ({ ...r, observation: i === 0 ? observation : "" })) } as never, createdAt: at, updatedAt: at, ...extra };
    };
    recordRepository.upsertMany([
      sheet("due", "Due"), sheet("ahead", "Scheduled"), sheet("written", "Due", "Pass"),
      sheet("started", "In Progress"), sheet("signed", "Submitted", "", { submittedAt: at }),
    ]);
    assert.equal(qcInspectionShellsCleaned(), 2);
    const ids = () => recordRepository.queryUnscoped({ documentId: id, isDemo: false }).map((r) => r.id);
    assert.deepEqual(ids().sort(), ["signed", "started", "written"].map((k) => `${id}-${k}`));
    assert.ok(deletionLog().some((d) => d.recordId === `${id}-due`));
    for (let i = 0; i < 4; i++) assert.equal(newRecordFromButton(doc, false, "2026-12-28").existed, false);
    assert.equal(ids().length, 7);
    assert.equal(qcInspectionShellsCleaned(), 0);
  });
}
