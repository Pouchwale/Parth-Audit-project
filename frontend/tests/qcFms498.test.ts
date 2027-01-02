// THE QA TASK LIST SET BY ITSELF (REQUIREMENTS §498; the owner, 2-Jan-2027): "automatically set the whatever the
// responsibility given in pdf so name present in pdf that much only names i want there no more or less".
// Run: npm run test:unit -- qcFms498
import test from "node:test";
import assert from "node:assert/strict";
import { EMPTY_FMS, composeFmsWrite, readFms, taskDays, type QcFms } from "../src/engine/qcFms";
import { QA_TASK_LIST, QA_TASK_LIST_ID, QA_TASK_LIST_PEOPLE, accountFor, applyQaTaskList, qaStartDate } from "../src/engine/qcFmsTaskList";

const meet = { email: "meet@example.com", name: "Meet Patel", departments: ["QC"] };
const roshni = { email: "roshni@example.com", name: "Roshni Senma", departments: ["QC"] };
const harsh = { email: "harsh@example.com", name: "Harsh Parmar", departments: ["QC"] };
const kapila = { email: "kapila@example.com", name: "Kapila B Barad", departments: ["QC"] };
const arun = { email: "arun@example.com", name: "Arunkumar Shrimali", departments: ["QC"] };
const vinay = { email: "vinay@example.com", name: "Vinay Bhojak", departments: ["QC"] };
const NOW = new Date(2027, 0, 2, 10, 30); // Saturday 2-Jan-2027, 10:30 at the plant

test("the list is the PDF's: five people, 84 lines, the counts under each name", () => {
  assert.deepEqual(
    QA_TASK_LIST_PEOPLE.map((p) => p.pdfName),
    ["Meet", "Arun", "Roshni", "Harsh", "Kapila"]
  );
  const counts = Object.fromEntries(Object.entries(QA_TASK_LIST).map(([k, v]) => [k, v.length]));
  assert.deepEqual(counts, { meet: 11, arun: 7, roshni: 13, harsh: 27, kapila: 26 });
  // A line that says how often keeps to it.
  for (const lines of Object.values(QA_TASK_LIST)) {
    for (const [, r, f] of lines) {
      if (/\bDaily\b/.test(r)) assert.equal(f, "daily", r);
      if (/\bMonthly\b/.test(r)) assert.equal(f, "monthly", r);
    }
  }
});

test("first time: the team is the PDF's people only; each gets their list; Arun waits for his account", () => {
  const before: QcFms = {
    ...EMPTY_FMS,
    members: [{ id: "vinay@example.com", name: "Vinay Bhojak" }, { id: "meet@example.com", name: "Meet Patel" }],
    tasks: [{ id: "old", title: "Old task", assignees: ["vinay@example.com", "meet@example.com"], frequency: "daily", startDate: "2027-01-01", time: "17:00", createdAt: "2027-01-01T03:00:00.000Z", createdBy: "k" }],
  };
  const r = applyQaTaskList(before, [meet, roshni, harsh, kapila, vinay], NOW, "kapila@example.com");
  assert.equal(r.changed, true);
  assert.deepEqual(r.waiting, ["Arunkumar Shrimali"]);
  assert.deepEqual(r.next.members.map((m) => m.id).sort(), ["harsh@example.com", "kapila@example.com", "meet@example.com", "roshni@example.com"]);
  assert.deepEqual(r.next.tasks.find((t) => t.id === "old")?.assignees, ["meet@example.com"], "Vinay off the running task");
  const mine = (id: string) => r.next.tasks.filter((t) => t.assignees.includes(id) && t.id.startsWith(QA_TASK_LIST_ID));
  assert.equal(mine("meet@example.com").length, 11);
  assert.equal(mine("roshni@example.com").length, 13);
  assert.equal(mine("harsh@example.com").length, 27);
  assert.equal(mine("kapila@example.com").length, 26);
  assert.equal(mine("meet@example.com")[0].title, "RM – Flexo/Pouch: Vendor COA filing");
  assert.deepEqual(r.next.preset, { id: QA_TASK_LIST_ID, applied: ["meet", "roshni", "harsh", "kapila"] });

  // Nothing set twice.
  const again = applyQaTaskList(r.next, [meet, roshni, harsh, kapila, vinay], NOW, "kapila@example.com");
  assert.equal(again.changed, false);

  // Kapila adds Vinay back afterwards: he stays.
  const withVinay = { ...r.next, members: [...r.next.members, { id: "vinay@example.com", name: "Vinay Bhojak" }] };
  assert.equal(applyQaTaskList(withVinay, [meet, roshni, harsh, kapila, vinay], NOW, "k").changed, false);

  // Arun's account comes: his 7 go in, nobody else's list again.
  const later = applyQaTaskList(withVinay, [meet, roshni, harsh, kapila, vinay, arun], new Date(2027, 0, 4, 9), "k");
  assert.equal(later.changed, true);
  assert.equal(later.next.tasks.filter((t) => t.assignees.includes("arun@example.com")).length, 7);
  assert.equal(later.next.tasks.length, withVinay.tasks.length + 7);
  assert.ok(later.next.members.some((m) => m.id === "vinay@example.com"));
  assert.equal(later.next.tasks.find((t) => t.id === `${QA_TASK_LIST_ID}-arun-1`)?.startDate, "2027-01-05");
});

test("no directory, or nobody found: nothing changes (a failed read never empties the team)", () => {
  const fms: QcFms = { ...EMPTY_FMS, members: [{ id: "vinay@example.com", name: "Vinay Bhojak" }] };
  assert.equal(applyQaTaskList(fms, [], NOW, "k").changed, false);
  assert.equal(applyQaTaskList(fms, [vinay], NOW, "k").changed, false);
});

test("finding the person: short first name, middle names, two of a name", () => {
  const arunP = QA_TASK_LIST_PEOPLE.find((p) => p.key === "arun")!;
  assert.equal((accountFor(arunP, [{ email: "a@example.com", name: "Arun Shrimali" }]) as { email: string }).email, "a@example.com");
  const meetP = QA_TASK_LIST_PEOPLE.find((p) => p.key === "meet")!;
  const two = [
    { email: "m1@example.com", name: "Meet Patel", departments: ["Production"] },
    { email: "m2@example.com", name: "Meet R Patel", departments: ["QC"] },
  ];
  assert.equal((accountFor(meetP, two) as { email: string }).email, "m2@example.com");
  assert.equal(accountFor(meetP, two.map((a) => ({ ...a, departments: ["QC"] }))), "ambiguous");
  assert.equal(accountFor(meetP, [{ email: "x@example.com", name: "Meet Shah" }]), undefined);
});

test("start days: daily and weekly the next day, monthly the 20th, 6-monthly 20 Jun/Dec, yearly 20 Dec", () => {
  assert.equal(qaStartDate("daily", "2027-01-02"), "2027-01-03");
  assert.equal(qaStartDate("daily", "2027-12-31"), "2028-01-01");
  assert.equal(qaStartDate("monthly", "2027-01-02"), "2027-01-20");
  assert.equal(qaStartDate("monthly", "2027-01-20"), "2027-02-20");
  assert.equal(qaStartDate("monthly", "2027-12-25"), "2028-01-20");
  assert.equal(qaStartDate("six-monthly", "2027-01-02"), "2027-06-20");
  assert.equal(qaStartDate("six-monthly", "2027-07-01"), "2027-12-20");
  assert.equal(qaStartDate("yearly", "2027-01-02"), "2027-12-20");
  // A weekly line falls on Saturdays only.
  const r = applyQaTaskList(EMPTY_FMS, [roshni], NOW, "k");
  const fly = r.next.tasks.find((t) => t.title === "Records: Fly catcher inspection and cleaning record")!;
  assert.deepEqual(taskDays(fly, "2027-01-01", "2027-01-20"), ["2027-01-09", "2027-01-16"]);
  // Nothing falls due on the day it is set.
  const daily = r.next.tasks.find((t) => t.title === "Records: Daily cleaning record")!;
  assert.deepEqual(taskDays(daily, "2027-01-02", "2027-01-03"), ["2027-01-03"]);
});

test("the mark survives storing, and a member's own Done write keeps it", () => {
  const r = applyQaTaskList(EMPTY_FMS, [meet], NOW, "k");
  const stored = JSON.stringify(r.next);
  assert.deepEqual(readFms(JSON.parse(stored)).preset, { id: QA_TASK_LIST_ID, applied: ["meet"] });
  const forged = { ...r.next, preset: undefined, tasks: [] };
  const out = JSON.parse(composeFmsWrite(stored, forged, { email: "meet@example.com", name: "Meet Patel" }, false));
  assert.deepEqual(out.preset, { id: QA_TASK_LIST_ID, applied: ["meet"] });
  assert.equal(out.tasks.length, 11);
});
