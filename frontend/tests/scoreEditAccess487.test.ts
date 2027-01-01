// THE SCORE FOLLOWS EDIT ACCESS (REQUIREMENTS §487; the owner, 1-Jan-2027: "from now onwards score will be decided on
// Edit access only so if any id has edit access on any document then only that basis only he score will be calculated
// and score will be only affected if assigned task will be not completed on time").
//
// A person answers for exactly the documents their level is Edit on (Users & Access, for the document or its module,
// or the rules' default). Read or Write is not enough. A record handed in on time takes nothing off; one handed in late
// or never handed in does. Replaces §485, which scored a person with nothing of their own on what they handed in.
// Run: npm run test:unit -- scoreEditAccess487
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

function record(formatNo: string, dueDate: string, handedInBy?: string, handedInOn?: string): RecordInstance {
  const doc = byNumber(formatNo);
  const at = `${handedInOn ?? dueDate}T06:00:00.000Z`;
  return {
    id: `edit-${doc.id}-${dueDate}-${handedInBy ?? "none"}`,
    documentId: doc.id,
    periodKey: `${doc.id}:edit:${dueDate}:${handedInBy ?? "none"}`,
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

test("Edit on the QC module scores a person on QC; Write or Read does not", () => {
  const due = addDays(todayISO(), -5);
  const rules = {
    version: 1,
    people: {
      "roshni.senma@gmail.com": { modules: { QC: "edit" } },
      "harsh.parmar@gmail.com": { modules: { QC: "write" } },
    },
    responsibility: {},
  };
  const card = cardsWith(rules, [record("F/QC/30", due, "Harsh Parmar")], ["F/QC/30"]);
  assert.equal(card("r").answers, true, "Roshni Senma has Edit on QC: she has a score");
  assert.equal(card("h").answers, false, "Harsh Parmar has Write only: no score, though he handed the record in");
  assert.equal(card("a").answers, false, "the super admin is never scored");
});

test("the score only drops for a task not done on time", () => {
  const today = todayISO();
  const due = addDays(today, -6);
  const rules = { version: 1, people: { "roshni.senma@gmail.com": { modules: { QC: "edit" } } }, responsibility: {} };
  const onTime = cardsWith(rules, [record("F/QC/30", due, "Roshni Senma")], ["F/QC/30"]);
  assert.equal(onTime("r").overdue, 0);
  assert.equal(onTime("r").minus, 0, "handed in on its day: nothing off");
  assert.equal(onTime("r").score, 100);
  const missed = cardsWith(rules, [record("F/QC/30", due, "Roshni Senma"), record("F/QC/30", addDays(due, 1))], ["F/QC/30"]);
  assert.equal(missed("r").overdue, 1, "the record nobody handed in counts against everyone with Edit on it");
  assert.ok(missed("r").minus < 0, "a task not done takes score off");
  assert.equal(missed("k").overdue, 1, "Kapila Barad has Edit on F/QC/30 too");
  const late = cardsWith(rules, [record("F/QC/30", due, "Roshni Senma", addDays(due, 5))], ["F/QC/30"]);
  assert.equal(late("r").late, 1, "handed in five days after its day: late");
  assert.ok((late("r").score ?? 100) < 100, "a late task takes score off");
});

test("Edit on one document scores that document only", () => {
  const due = addDays(todayISO(), -5);
  const qc30 = byNumber("F/QC/30").id;
  const rules = { version: 1, people: { "roshni.senma@gmail.com": { documents: { [qc30]: "edit" } } }, responsibility: {} };
  const card = cardsWith(rules, [record("F/QC/30", due), record("F/QC/01", due)], ["F/QC/30", "F/QC/01"]);
  assert.equal(card("r").overdue, 1, "F/QC/30 only");
  assert.deepEqual(card("r").documents.map((d) => d.doc.formatNo), ["F/QC/30"]);
});
