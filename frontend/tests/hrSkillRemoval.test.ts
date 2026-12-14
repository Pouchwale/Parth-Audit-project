// A PERSON REMOVED FROM HR MASTER DATA IS TAKEN OFF F/HR/03 FROM THAT YEAR ON; EARLIER YEARS' SHEETS KEEP THEM (REQUIREMENTS §439).
// The owner, 14-Dec-2026: "if the person is deleted in 2026 year than their data till 2025 should remain intact and after
// removal he should not appear in hr 3 format". And a person added comes on (§290), proved again here end to end.
// Run: npm run test:unit -- hrSkillRemoval
import test from "node:test";
import assert from "node:assert/strict";
import type { HrMasterPerson, LogSheetData, LogSheetRow, RecordInstance } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { hrMasterRepository } from "../src/data/repositories/hrMasterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { createRecordForDocument } from "../src/engine/recordCrud";
import { fileNewOperators, removeFromSkillMatrix } from "../src/engine/hrMasterFiling";
import { SEED_HR_SKILL_MATRIX } from "../src/data/seed/hrRecords";

ensureDocumentsSeeded();
ensureMasterSeeded();
// The matrix on file (status as on 01.09.2026, 58 operators), as on the plant.
recordRepository.upsert(structuredClone(SEED_HR_SKILL_MATRIX) as RecordInstance);

const opts = { actorName: "Test HR", isDemo: false, todayISO: "2026-12-14" };
const sheets = (): RecordInstance<LogSheetData>[] =>
  (recordRepository.query({ documentId: "hr-skill-matrix", isDemo: false }) as RecordInstance<LogSheetData>[]).slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
const sheetOf = (year: string) => sheets().find((s) => s.dueDate.startsWith(year))!;
const names = (sheet: RecordInstance<LogSheetData>) => (sheet.data?.rows ?? []).map((r) => String(r.name ?? ""));

function addPerson(values: Partial<HrMasterPerson>): HrMasterPerson {
  const person = hrMasterRepository.add({}, opts.actorName);
  for (const [key, value] of Object.entries(values)) hrMasterRepository.update(person.id, key as "fullName", String(value), opts.actorName);
  return hrMasterRepository.get(person.id)!;
}

test("added: an operator comes on this year's F/HR/03; removed: off it, and last year's sheet keeps them", () => {
  const doc = documentRepository.getById("hr-skill-matrix")!;
  const before2026 = names(sheetOf("2026")).length;

  // An operator added to the sheet comes on F/HR/03 (§290).
  const added = addPerson({ fullName: "Ramesh Test Vaghela", gp3No: "GP3-9901", designation: "Operator", subDepartment: "Printing", machine: "Gallus" });
  const filed = fileNewOperators(opts);
  assert.deepEqual(filed.filed.map((f) => f.name), ["Ramesh Test Vaghela"]);
  assert.ok(names(sheetOf("2026")).includes("Ramesh Test Vaghela"));
  assert.equal(names(sheetOf("2026")).length, before2026 + 1);

  // Last year's sheet carries them too (written on paper then), and is verified.
  const old = createRecordForDocument(doc, { dateISO: "2025-09-01", isDemo: false }).record as RecordInstance<LogSheetData>;
  const line2026 = sheetOf("2026").data!.rows.find((r) => r.name === "Ramesh Test Vaghela")!;
  const oldRows: LogSheetRow[] = [{ ...line2026, id: "old-1" }, { id: "old-2", name: "Someone Else Kept", designation: "Printing" }];
  recordRepository.upsert({ ...old, status: "Verified", data: { header: { statusAsOn: "01.09.2025" }, rows: oldRows } } as RecordInstance);
  const old2025 = JSON.stringify(sheetOf("2025").data);

  // This year's sheet is verified as well: taking the line off sends it back.
  recordRepository.upsert({ ...sheetOf("2026"), status: "Verified" } as RecordInstance);

  const off = removeFromSkillMatrix(hrMasterRepository.get(added.id)!, opts);
  hrMasterRepository.remove(added.id);
  assert.equal(off.removed.length, 1);
  assert.equal(off.removed[0].year, "2026");
  assert.equal(off.removed[0].reopened, true);
  assert.equal(off.keptEarlier, 1);
  assert.deepEqual(off.unclear, []);

  const now2026 = sheetOf("2026");
  assert.ok(!names(now2026).includes("Ramesh Test Vaghela"), "off this year's F/HR/03");
  assert.equal(names(now2026).length, before2026, "nobody else taken off");
  assert.notEqual(now2026.status, "Verified");
  assert.ok(JSON.stringify(now2026.history ?? []).includes("Removed from HR Master Data"), "the history says why");

  // 2025 exactly as it was, still verified, with them on it.
  assert.equal(JSON.stringify(sheetOf("2025").data), old2025);
  assert.equal(sheetOf("2025").status, "Verified");
  assert.ok(names(sheetOf("2025")).includes("Ramesh Test Vaghela"));

  // Nothing puts them back.
  assert.deepEqual(fileNewOperators(opts).filed, []);
  assert.ok(!names(sheetOf("2026")).includes("Ramesh Test Vaghela"));
});

test("a person not on F/HR/03 (staff, say) is removed without touching it", () => {
  const before = JSON.stringify(sheetOf("2026").data);
  const staff = addPerson({ fullName: "Kiran Test Officer", designation: "Executive", department: "ADMIN" });
  const off = removeFromSkillMatrix(staff, opts);
  hrMasterRepository.remove(staff.id);
  assert.deepEqual(off, { removed: [], unclear: [], keptEarlier: 0 });
  assert.equal(JSON.stringify(sheetOf("2026").data), before);
});
