// Everyone of a designation, filled at once from HR Master Data (REQUIREMENTS §442).
// Run: npm run test:unit -- hrDesignationForms
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData, RecordInstance } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { ensureSeeded as ensureHrSeeded, hrMasterRepository } from "../src/data/repositories/hrMasterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { createRecordForDocument } from "../src/engine/recordCrud";
import { designationsOnSheet, formsForDesignation, peopleOfDesignation } from "../src/engine/hrMasterFiling";
import { hrMasterLinkFor } from "../src/engine/hrMaster";

const DOC = "hr-induction-staff";
const opts = { actorName: "test", isDemo: false };

test("a one-person form for everyone of a designation: one record each, filled, the blank one on screen used, once", () => {
  ensureDocumentsSeeded();
  ensureMasterSeeded();
  ensureHrSeeded();
  hrMasterRepository.add({ fullName: "Asha Test One", gp3No: "GP3-9801", department: "QC", designation: "Test Supervisor" }, "test");
  hrMasterRepository.add({ fullName: "Bina Test Two", gp3No: "GP3-9802", department: "Stores", designation: "test  supervisor" }, "test");
  hrMasterRepository.add({ fullName: "Chetan Test Three", gp3No: "GP3-9803", department: "Printing", designation: "Test Supervisor" }, "test");
  const listed = designationsOnSheet().find((d) => d.designation.toLowerCase() === "test supervisor");
  assert.equal(listed?.count, 3, "one entry, spacing and case aside");
  assert.equal(peopleOfDesignation("Test Supervisor").length, 3);

  const link = hrMasterLinkFor(DOC)!;
  const doc = documentRepository.getById(DOC)!;
  const before = recordRepository.queryUnscoped({ documentId: DOC, isDemo: false }).length;
  const current = createRecordForDocument(doc, { isDemo: false }).record as RecordInstance<LogSheetData>;
  const out = formsForDesignation(link, "Test Supervisor", current, opts);
  assert.equal(out.recordIds.length, 3);
  assert.equal(out.made, 2);
  assert.equal(out.current?.person.fullName, "Asha Test One");
  assert.equal(out.current?.data.header.name, "Asha Test One");
  assert.equal(recordRepository.queryUnscoped({ documentId: DOC, isDemo: false }).length, before + 3);
  const names = out.recordIds.filter((id) => id !== current.id).map((id) => (recordRepository.getById(id)!.data as LogSheetData).header.name);
  assert.deepEqual(names.sort(), ["Bina Test Two", "Chetan Test Three"]);

  // Again: nobody gets a second form.
  recordRepository.upsert({ ...current, data: out.current!.data });
  const again = formsForDesignation(link, "Test Supervisor", current, opts);
  assert.equal(again.made, 0);
  assert.equal(again.already, 3);
});

test("a scheduled one-person format (F/HR/11): every person still gets a record of their own (REQUIREMENTS §443)", () => {
  const ID = "hr-training-effectiveness";
  const link = hrMasterLinkFor(ID)!;
  // As on the plant, where F/HR/11 has a frequency: one sheet a month, so a "new" record was the month's own sheet.
  documentRepository.upsert({ ...documentRepository.getById(ID)!, schedule: { type: "monthly", dayOfMonth: 1 } });
  const doc = documentRepository.getById(ID)!;
  for (const [n, g] of [["Dev Test Four", "GP3-9811"], ["Esha Test Five", "GP3-9812"], ["Farhan Test Six", "GP3-9813"]]) hrMasterRepository.add({ fullName: n, gp3No: g, department: "QC", designation: "Test Executive" }, "test");
  const current = createRecordForDocument(doc, { isDemo: false }).record as RecordInstance<LogSheetData>;
  const out = formsForDesignation(link, "Test Executive", current, opts);
  assert.deepEqual(out.unclear, []);
  assert.equal(out.recordIds.length, 3);
  assert.equal(new Set(out.recordIds).size, 3, "three different records");
  assert.equal(out.made, 2);
});
