// MY DOCUMENTS, FOLDER BY MODULE (REQUIREMENTS §489): only the documents a person holds at Edit, one folder per module,
// modules and documents in order. Read or Write leaves a document out, and a module with none at Edit has no folder.
// Run: npm run test:unit -- myEditFolders489
import test from "node:test";
import assert from "node:assert/strict";
import { documentRepository, ensureSeeded } from "../src/data/repositories/documentRepository";
import { docStatus, editFolders, folderProgress, STATUS_ORDER } from "../src/engine/editFolders";

ensureSeeded();
const all = documentRepository.getAllUnscoped();
const byNumber = (n: string) => all.find((d) => d.formatNo === n)!;

test("only Edit documents, one folder per module, in order", () => {
  const docs = ["F/QC/30", "F/QC/01", "F/HR/01", "F/MNT/01", "F/PUR/01"].map(byNumber);
  const levels: Record<string, string> = { "F/QC/30": "edit", "F/QC/01": "edit", "F/HR/01": "edit", "F/MNT/01": "write", "F/PUR/01": "read" };
  const folders = editFolders(docs, (d) => levels[d.formatNo]);
  assert.deepEqual(folders.map((f) => f.module), [byNumber("F/HR/01").module, byNumber("F/QC/01").module].sort());
  const qc = folders.find((f) => f.module === byNumber("F/QC/01").module)!;
  assert.deepEqual(qc.documents.map((d) => d.formatNo), ["F/QC/01", "F/QC/30"], "numbers in order, 01 before 30");
  assert.equal(folders.some((f) => f.module === byNumber("F/MNT/01").module), false, "Write is not Edit: no Maintenance folder");
  assert.equal(folders.some((f) => f.module === byNumber("F/PUR/01").module), false, "Read: no Purchase folder");
});

test("one folder per module however finely the documents are grouped", () => {
  const docs = ["F/QC/30", "F/QC/01"].map(byNumber);
  const folders = editFolders(docs, () => "edit", () => "Quality Control");
  assert.deepEqual(folders.map((f) => f.module), ["Quality Control"]);
  assert.equal(folders[0].documents.length, 2);
});

test("nothing at Edit: no folders", () => {
  assert.deepEqual(editFolders(all.slice(0, 20), () => "read"), []);
});

const line = (o: Partial<{ due: number; onTime: number; late: number; overdue: number; pending: number; openToday: number }>) => ({ due: 0, onTime: 0, late: 0, overdue: 0, pending: 0, openToday: 0, ...o });

test("each document's status: today first, then missed, done, later, nothing", () => {
  assert.equal(docStatus(line({ openToday: 1, pending: 1, overdue: 1 })), "today");
  assert.equal(docStatus(line({ due: 3, onTime: 2, overdue: 1 })), "missed");
  assert.equal(docStatus(line({ due: 3, onTime: 2, late: 1 })), "done");
  assert.equal(docStatus(line({ pending: 2 })), "later");
  assert.equal(docStatus(line({})), "none");
  assert.equal(docStatus(undefined), "none");
  assert.ok(STATUS_ORDER.today < STATUS_ORDER.missed && STATUS_ORDER.missed < STATUS_ORDER.done);
});

test("a folder's progress adds up its documents", () => {
  const docs = ["F/QC/30", "F/QC/01", "F/HR/01"].map(byNumber);
  const lines: Record<string, ReturnType<typeof line>> = {
    "F/QC/30": line({ due: 4, onTime: 3, late: 1, openToday: 1, pending: 1 }),
    "F/QC/01": line({ due: 2, onTime: 1, overdue: 1 }),
  };
  assert.deepEqual(folderProgress(docs, (d) => lines[d.formatNo]), { due: 7, done: 5, today: 1, missed: 1 });
});
