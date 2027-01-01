// QUALITY CONTROL'S FILLED PAPERS FOUND IN THE COMPANY'S FILES (REQUIREMENTS §465): put on file once, as the paper has them,
// for QC to check and sign; and F-QC-14's Pouch sheet with its record of 18/01/2025.
// Run: npm run test:unit -- qcPapersOnFile465
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData, RecordInstance } from "../src/types";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { ensureSeeded as ensureRecordsSeeded, recordRepository } from "../src/data/repositories/recordRepository";
import { settingsRepository } from "../src/data/repositories/settingsRepository";
import { qcInspectionShellsCleaned } from "../src/data/qcInspectionCleanup";
import { qcPaperRecordId, qcPapersOnFile } from "../src/data/qcSuppliedOnFile";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { QC_PAPERS_ON_FILE } from "../src/data/seed/qcPapersOnFile";
import { departmentOfDocument } from "../src/data/seed/departments";
import { prepareKnownParts } from "../src/engine/knownParts";
import { judge } from "../src/engine/latenessCore";
import { deleteRecordWithTrail } from "../src/engine/recordCrud";
import { isOverdue } from "../src/engine/recordLifecycle";
import { computeReminders } from "../src/engine/reminders";

ensureDocumentsSeeded();
ensureMasterSeeded();
ensureRecordsSeeded();

const added = qcPapersOnFile();
const of = (key: string) => recordRepository.getById(qcPaperRecordId(key)) as RecordInstance<LogSheetData>;
const column = (key: string, col: string) => of(key).data.rows.map((r) => r[col]);

test("each paper is a Live record of its own date, In Progress, nobody's submission or approval written", () => {
  assert.equal(added.length, 9, "QC's seven, and F/SYS/18 and F/SYS/19 (§490)");
  assert.equal(qcPapersOnFile().length, 0, "run again it adds nothing");
  for (const p of QC_PAPERS_ON_FILE) {
    const r = of(p.key);
    assert.deepEqual([r.documentId, r.dueDate, r.status, r.isDemo, r.filedFromPaper], [p.documentId, p.date, "In Progress", false, true], p.key);
    assert.ok(!r.submittedAt && !r.verifiedAt && !r.data.header?.approvedBy, `${p.key}: QC signs it`);
    assert.equal(r.history?.[0].action, "imported");
    assert.ok(String(r.history?.[0].note).includes(p.file), `${p.key}: the file it came from`);
    // Every key written is a box of the format.
    const layout = getLogSheetLayout(p.documentId)!;
    const boxes = new Set([...layout.headerFields, ...(layout.footerFields ?? [])].map((f) => f.key));
    const cols = new Set(layout.columns.map((c) => c.key));
    for (const k of Object.keys(p.header ?? {})) assert.ok(boxes.has(k), `${p.key}: ${k}`);
    for (const line of p.lines) for (const k of Object.keys(line)) assert.ok(cols.has(k) || (layout.rowMode.kind === "timeSlots" && k === layout.rowMode.slotKey), `${p.key}: ${k}`);
  }
});

test("F/QC/08: the 64 instruments, numbered reports 01 to 62, the two of 2026 without one", () => {
  const rows = of("calibration-master-list-2026").data.rows;
  assert.equal(rows.length, 64);
  assert.deepEqual([rows[0].instrumentName, rows[0].instrumentIdNo, rows[0].reportNumber], ["Bursting Strength Tester (PG)", "QC-02/8", "CAL/LPI/GP-25/01"]);
  rows.slice(0, 62).forEach((r, i) => {
    assert.equal(r.reportNumber, `CAL/LPI/GP-25/${String(i + 1).padStart(2, "0")}`);
    assert.deepEqual([r.currentCalibrationDate, r.nextDueDate], ["2025-09-21", "2026-09-21"]);
  });
  assert.deepEqual([rows[62].instrumentIdNo, rows[62].currentCalibrationDate, rows[62].nextDueDate, rows[62].reportNumber], ["QC-90", "2026-06-02", "2027-06-01", ""]);
  assert.deepEqual([rows[63].instrumentIdNo, rows[63].currentCalibrationDate, rows[63].nextDueDate, rows[63].calibrationAgency], ["QC-91", "2026-05-29", "2027-05-28", ""]);
  assert.ok(rows.every((r) => r.initialCalibrationDate === "" && r.remarks === ""), "what the list does not have is blank");
});

test("F-QC-30: a day's readings each on its hour, the hours the page did not reach left blank", () => {
  const first = of("viscosity-2026-09-06").data.rows;
  assert.equal(first.length, 23);
  assert.deepEqual(first.map((r) => r.time), (getLogSheetLayout("qc-viscosity")!.rowMode as { slots: string[] }).slots);
  assert.deepEqual([first[7].time, first[7].viscosity, first[7].testedBy], ["16:00", 19.9, "Jeni"]);
  assert.deepEqual([first[22].time, first[22].viscosity, first[22].testedBy], ["07:00", 19.76, "Singh"]);
  const second = of("viscosity-2026-09-07").data.rows;
  assert.deepEqual(second.slice(0, 5).map((r) => r.viscosity), [19.59, 19.4, 19.63, 20.12, undefined]);
  assert.ok(second.slice(4).every((r) => r.viscosity === undefined && r.testedBy === undefined && r.time));
});

test("F-QC-32, F-QC-40.C, F/QC/35 and F/QC/37 as their pages read", () => {
  assert.deepEqual(column("adhesive-mixing-2026-09-06", "viscosity"), [19.9, 19.76, 19.89, 20.15, 20.12]);
  assert.deepEqual(column("adhesive-mixing-2026-09-06", "time"), ["16:30", "21:00", "02:50", "06:00", "11:20"], "4:30 is the afternoon, as 4:00 is on that day's viscosity page");
  const hot = of("hot-room-2026-09-05").data.rows;
  assert.equal(hot.length, 13);
  assert.deepEqual(hot.map((r) => r.date).filter((d) => ["2026-08-28", "2026-09-03", "2026-09-04"].includes(String(d))), []);
  assert.ok(hot.every((r) => ["t0830", "t1230", "t1630", "t2030", "t0030", "t0430"].every((k) => Number(r[k]) >= 44 && Number(r[k]) <= 46 && r[`${k}Sign`] === undefined)));
  assert.deepEqual(column("slitting-2026-02-28", "observation"), ["L1 = 0.267 kg", "Pass", "460 mm"]);
  assert.equal(column("slitting-2026-02-28", "parameter")[2], "SLITTED ROLL WIDTH (mm)");
  assert.deepEqual(column("pouching-2025-04-30", "observation"), ["191", "127", "10", "-", "-", "75", "-", "77.2", "4.14", "CenterSeal", "PASS"]);
});

test("none is late, reminded or scored, and the clean-ups leave them", () => {
  settingsRepository.update({ liveStartDate: "2026-10-14" });
  const ids = new Set(added.map((r) => r.id));
  assert.ok(!computeReminders(false).some((x) => ids.has(x.recordId)));
  for (const r of added) {
    assert.equal(isOverdue(r, "2026-12-29"), false, r.id);
    assert.equal(judge(r, documentRepository.getByIdUnscoped(r.documentId)!, "2026-12-29").outcome, "notCounted", r.id);
  }
  qcInspectionShellsCleaned();
  assert.ok(added.every((r) => recordRepository.getById(r.id)));
});

test("a new sheet takes no reading of an old paper", () => {
  for (const id of ["qc-viscosity", "qc-adhesive-mixing", "qc-temperature"]) {
    const prior = added.find((r) => r.documentId === id);
    const fresh = prepareKnownParts(documentRepository.getByIdUnscoped(id)!, "2026-12-30", masterRepository.get(), prior)!.data as LogSheetData;
    assert.ok(fresh.rows.every((r) => !r.viscosity && !r.t0830), id);
  }
});

test("a paper somebody deleted is not put back", () => {
  deleteRecordWithTrail(of("slitting-2026-02-28"), "Test", "entered twice");
  assert.equal(qcPapersOnFile().length, 0);
  assert.ok(!recordRepository.getById(qcPaperRecordId("slitting-2026-02-28")));
});

test("F-QC-14 Pouch: QC's document, six inspectors, eight checks, its sheet of 18/01/2025 on file", () => {
  const doc = documentRepository.getByIdUnscoped("qc-test-reliability-pouch")!;
  assert.deepEqual([doc.formatNo, doc.schedule.type, departmentOfDocument(doc.id, doc.formatNo)], ["F-QC-14", "as-required", "QC"]);
  const layout = getLogSheetLayout(doc.id)!;
  assert.equal(layout.paperTitle, "INTERNAL TEST RELIABILITY RECORD - POUCH");
  assert.equal(layout.columns.filter((c) => c.key.startsWith("reading")).length, 6);
  assert.equal(layout.footerFields?.length, 8);
  const r = recordRepository.getById("qc-test-reliability-pouch-2025-01") as RecordInstance<LogSheetData>;
  assert.deepEqual([r.dueDate, r.status, r.data.rows.length], ["2025-01-18", "Verified", 24]);
  assert.deepEqual([r.data.header?.inspector2, r.data.header?.inspector6, r.data.header?.fgCode], ["Harsh Parmar", "Kunjal", "FGPO2229"]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => r.data.rows[3][`reading${i}`]), ["L:193 & W:141", "L:194 & W:141", "L:193 & W:141", "L:193 & W:140", "L:194 & W:140", "L:193 & W:141"]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => r.data.rows[14][`reading${i}`]), ["850", "800", "800", "800", "800", "900"]);
});
