// A PERSON'S DOCUMENTS BEHIND THEIR SCORE (REQUIREMENTS §464; the owner, 29-Dec-2026): "when we click the particular
// persons score ... which documents were assigned to that person, which all documents they filled and which documents
// they did not fill". The scorecard gives every person every document they answer for — the ones with nothing due too —
// with the dates they missed, and documentGroups sorts them into not filled, filled and nothing due.
// Run: npm run test:unit -- personDocuments464
import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { scoreAnswerRule, setAccessRules, setAccessScope, setDepartmentScope } from "../src/engine/departmentScope";
import type { AccessAccount } from "../src/engine/accessRules";
import { documentGroups, scorecards, type Person } from "../src/engine/performance";
import { createDefaultData } from "../src/engine/recordDefaults";
import { addDays, todayISO } from "../src/utils/date";

ensureDocumentsSeeded();
ensureMasterSeeded();

const BOSS: AccessAccount = { email: "admin@gpp.local", role: "admin", departments: [] };
const byNumber = (formatNo: string) => documentRepository.getAllUnscoped().find((d) => d.formatNo === formatNo)!;

function record(formatNo: string, dueDate: string, submittedOn?: string): RecordInstance {
  const doc = byNumber(formatNo);
  return {
    id: `p464-${doc.id}-${dueDate}`,
    documentId: doc.id,
    periodKey: `${doc.id}:p464:${dueDate}`,
    dueDate,
    status: submittedOn ? "Submitted" : "Due",
    isDemo: false,
    data: createDefaultData(doc, dueDate, masterRepository.get()),
    submittedAt: submittedOn ? `${submittedOn}T06:00:00.000Z` : undefined,
    submittedBy: submittedOn ? "Raghunath Mane" : undefined,
    createdAt: `${dueDate}T03:00:00.000Z`,
    updatedAt: `${dueDate}T03:00:00.000Z`,
  } as RecordInstance;
}

const people: Person[] = [
  { id: "r", name: "Raghunath Mane", role: "staff", departments: ["MNT"], email: "raghunath.mane@gpp.local" },
  { id: "a", name: "Super Admin", role: "admin", departments: [], email: "admin@gpp.local" },
];

function cardsFor(records: RecordInstance[], numbers: string[]) {
  const today = todayISO();
  setAccessScope(BOSS, null);
  try {
    return scorecards(records, numbers.map(byNumber), people, { from: addDays(today, -20), to: today }, today, undefined, scoreAnswerRule());
  } finally {
    setDepartmentScope(null);
    setAccessRules(null);
  }
}

test("every document given to a person is listed: not filled with its dates, filled, and nothing due", () => {
  const today = todayISO();
  const d1 = addDays(today, -12);
  const d2 = addDays(today, -6);
  // F/MNT/03, 04 and 05 are Raghunath Mane's (the owner's table). 03: two records never done. 04: one filled on its day. 05: nothing.
  const cards = cardsFor([record("F/MNT/03", d1), record("F/MNT/03", d2), record("F/MNT/04", d1, d1)], ["F/MNT/03", "F/MNT/04", "F/MNT/05"]);
  const r = cards.byPerson.find((p) => p.person.id === "r")!;
  const ids = (list: { doc: { formatNo: string } }[]) => list.map((d) => d.doc.formatNo);
  assert.deepEqual(ids(r.documents).sort(), ["F/MNT/03", "F/MNT/04", "F/MNT/05"], "all three documents, the one with nothing due too");
  const g = documentGroups(r.documents);
  assert.deepEqual(ids(g.notFilled), ["F/MNT/03"]);
  assert.deepEqual(ids(g.filled), ["F/MNT/04"]);
  assert.deepEqual(ids(g.nothingDue), ["F/MNT/05"]);
  assert.deepEqual(g.notFilled[0].missed, [d1, d2], "the dates never filled, oldest first");
  assert.equal(g.notFilled[0].overdue, 2);
  assert.equal(g.filled[0].onTime, 1);
  assert.equal(r.documents[0].doc.formatNo, "F/MNT/03", "not filled comes first");
  // The list adds up to the score's own figures.
  assert.equal(r.documents.reduce((n, d) => n + d.overdue, 0), r.overdue);
  assert.equal(r.documents.reduce((n, d) => n + d.due, 0), r.due);
});

test("the super admin answers for no document and is given none", () => {
  const cards = cardsFor([], ["F/MNT/03"]);
  const a = cards.byPerson.find((p) => p.person.id === "a")!;
  assert.equal(a.answers, false);
  assert.deepEqual(a.documents, []);
});
