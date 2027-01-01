// EVERY USER HAS A SCORE (REQUIREMENTS §485; the owner, 1-Jan-2027: "why Roshni Senma and Harsh Parmar score is not
// coming as she is filling records of qc ... i want to see score of all user").
//
// The scores counted a QC record only against the people the owner's table names Responsible (Kapila Barad, Ajay Zala,
// Ankur). A person the super admin gave Write on Users & Access filled QC records and was listed with "Answers for no
// document in view, so there is no score". Now a person the owner's table names Responsible for nothing (not the super
// admin) is scored on the records they handed in themselves; what nobody handed in stays with the Responsible people,
// so nobody else's score moves.
// Run: npm run test:unit -- scoreAllUsers485
import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { scoreAnswerRule, setAccessRules, setAccessScope, setDepartmentScope } from "../src/engine/departmentScope";
import type { AccessAccount } from "../src/engine/accessRules";
import { scorecards, type Person } from "../src/engine/performance";
import { createDefaultData } from "../src/engine/recordDefaults";
import { addDays, todayISO } from "../src/utils/date";

ensureDocumentsSeeded();
ensureMasterSeeded();

const BOSS: AccessAccount = { email: "admin@gpp.local", role: "admin", departments: [] };
const byNumber = (formatNo: string) => documentRepository.getAllUnscoped().find((d) => d.formatNo === formatNo)!;

function record(formatNo: string, dueDate: string, handedInBy?: string): RecordInstance {
  const doc = byNumber(formatNo);
  const at = `${dueDate}T06:00:00.000Z`;
  return {
    id: `all-${doc.id}-${dueDate}-${handedInBy ?? "none"}`,
    documentId: doc.id,
    periodKey: `${doc.id}:all:${dueDate}:${handedInBy ?? "none"}`,
    dueDate,
    status: handedInBy ? "Submitted" : "Due",
    isDemo: false,
    data: createDefaultData(doc, dueDate, masterRepository.get()),
    createdAt: `${dueDate}T03:00:00.000Z`,
    updatedAt: at,
    ...(handedInBy ? { submittedAt: at, submittedBy: handedInBy, history: [{ action: "submitted", at, by: handedInBy }] } : {}),
  } as RecordInstance;
}

const people: Person[] = [
  { id: "k", name: "Kapila Barad", role: "staff", departments: ["QC"], email: "kapila.barad@gpp.local" },
  { id: "r", name: "Roshni Senma", role: "staff", departments: [], email: "roshni.senma@gmail.com" },
  { id: "h", name: "Harsh Parmar", role: "staff", departments: [], email: "harsh.parmar@gmail.com" },
  { id: "a", name: "Super Admin", role: "admin", departments: [], email: "admin@gpp.local" },
];

function cardsWith(rules: unknown, records: RecordInstance[], numbers: string[]) {
  const today = todayISO();
  setAccessScope(BOSS, rules);
  try {
    const cards = scorecards(records, numbers.map(byNumber), people, { from: addDays(today, -10), to: today }, today, undefined, scoreAnswerRule());
    return (id: string) => cards.byPerson.find((p) => p.person.id === id)!;
  } finally {
    setDepartmentScope(null);
    setAccessRules(null);
  }
}

test("a person given Write on QC but named Responsible for nothing is scored on the QC records they handed in", () => {
  const due = addDays(todayISO(), -5);
  const rules = { version: 1, people: { "roshni.senma@gmail.com": { modules: { QC: "write" } } }, responsibility: {} };
  const card = cardsWith(rules, [record("F/QC/30", due, "Roshni Senma"), record("F/QC/30", addDays(due, 1))], ["F/QC/30"]);
  assert.equal(card("r").answers, true, "Roshni Senma has a score");
  assert.equal(card("r").due, 1, "only the record she handed in");
  assert.equal(card("r").overdue, 0, "the record nobody handed in stays with the Responsible people");
  assert.ok(card("r").documents.some((d) => d.doc.formatNo === "F/QC/30"), "F/QC/30 is behind her score");
  assert.equal(card("k").overdue, 1, "Kapila Barad, Responsible for F/QC/30, still carries the one nobody handed in");
});

test("a person who handed nothing in, or the super admin, gets no made-up score", () => {
  const due = addDays(todayISO(), -5);
  const rules = { version: 1, people: { "roshni.senma@gmail.com": { modules: { QC: "write" } } }, responsibility: {} };
  const card = cardsWith(rules, [record("F/QC/30", due, "Super Admin")], ["F/QC/30"]);
  assert.equal(card("r").answers, false, "nothing of hers in the period");
  assert.equal(card("a").answers, false, "the super admin is never scored");
  assert.equal(card("k").due, 1, "the super admin's hand-in counts for the Responsible person, as before");
});

test("a person the rules give nothing of their own is scored on the records they handed in", () => {
  const due = addDays(todayISO(), -5);
  const rules = { version: 1, people: { "harsh.parmar@gmail.com": {} }, responsibility: {} };
  const card = cardsWith(rules, [record("F/QC/30", due, "Harsh Parmar"), record("F/QC/30", addDays(due, 1))], ["F/QC/30"]);
  assert.equal(card("h").answers, true, "Harsh Parmar has a score");
  assert.equal(card("h").due, 1, "only the record he handed in");
  assert.equal(card("h").overdue, 0, "the record nobody handed in is not his");
  assert.deepEqual(card("h").departments, ["QC"]);
  assert.equal(card("a").answers, false, "the super admin is still listed without a score");
});
