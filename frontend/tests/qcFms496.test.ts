// THE QC FMS (REQUIREMENTS §496; the owner, 1-Jan-2027): Kapila Barad gives tasks — once on a date, daily, weekly on
// a day, monthly, every 6 months, yearly — each by a time, to Roshni Senma, Harsh Parmar, Meet Patel and anyone she
// adds; each person completes them on their date and time, "and so on that also score will affect".
// Run: npm run test:unit -- qcFms496
import test from "node:test";
import assert from "node:assert/strict";
import { composeFmsWrite, judgeTask, managesFms, readFms, taskDays, taskDaysFor, type FmsTask, type QcFms } from "../src/engine/qcFms";
import { scorecards, type Person } from "../src/engine/performance";
import { isTestAccount } from "../src/engine/masterDataAccess";

const task = (over: Partial<FmsTask>): FmsTask => ({
  id: "t1",
  title: "Check the retained samples",
  assignees: ["roshni@example.com"],
  frequency: "once",
  startDate: "2027-01-04",
  time: "10:00",
  createdAt: "2027-01-01T09:00:00.000Z",
  createdBy: "kapila@example.com",
  ...over,
});

test("each frequency falls on the days it should", () => {
  assert.deepEqual(taskDays(task({}), "2027-01-01", "2027-01-31"), ["2027-01-04"]);
  // Daily skips the plant's closed days.
  const sundays = (d: string) => new Date(`${d}T12:00:00`).getDay() === 0;
  assert.deepEqual(taskDays(task({ frequency: "daily" }), "2027-01-01", "2027-01-11", sundays), ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-11"]);
  // Weekly on Friday (5) from 4-Jan.
  assert.deepEqual(taskDays(task({ frequency: "weekly", weekday: 5 }), "2027-01-01", "2027-01-31"), ["2027-01-08", "2027-01-15", "2027-01-22", "2027-01-29"]);
  // Monthly on the 31st: the last day in a shorter month.
  assert.deepEqual(taskDays(task({ frequency: "monthly", startDate: "2027-01-31" }), "2027-01-01", "2027-04-30"), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.deepEqual(taskDays(task({ frequency: "six-monthly", startDate: "2027-01-15" }), "2027-01-01", "2028-12-31"), ["2027-01-15", "2027-07-15", "2028-01-15", "2028-07-15"]);
  assert.deepEqual(taskDays(task({ frequency: "yearly", startDate: "2027-03-10" }), "2027-01-01", "2029-12-31"), ["2027-03-10", "2028-03-10", "2029-03-10"]);
  // A task never falls before the day it was given, and stops on its stop date.
  assert.deepEqual(
    taskDays(task({ frequency: "daily", startDate: "2026-12-01", createdAt: new Date("2027-01-03T08:00:00").toISOString(), stoppedOn: "2027-01-06" }), "2026-12-01", "2027-01-31"),
    ["2027-01-03", "2027-01-04", "2027-01-05"]
  );
  // Given at 17:43 to be done by 09:00: that day is not counted, the next one is.
  const late = new Date("2027-01-03T17:43:00").toISOString();
  assert.deepEqual(taskDays(task({ frequency: "daily", startDate: "2027-01-03", time: "09:00", createdAt: late }), "2027-01-01", "2027-01-05"), ["2027-01-04", "2027-01-05"]);
});

test("a day's task is judged on its date and time", () => {
  const t = task({});
  const at = (iso: string) => new Date(iso).getTime();
  const done = (iso: string) => ({ id: "x", taskId: "t1", date: "2027-01-04", person: "roshni@example.com", at: new Date(iso).toISOString() });
  assert.equal(judgeTask(t, "2027-01-04", undefined, at("2027-01-04T09:00:00")).outcome, "pending");
  assert.equal(judgeTask(t, "2027-01-04", undefined, at("2027-01-04T10:30:00")).outcome, "overdue");
  assert.equal(judgeTask(t, "2027-01-04", done("2027-01-04T09:59:00"), at("2027-01-05T00:00:00")).outcome, "onTime");
  const late = judgeTask(t, "2027-01-04", done("2027-01-05T11:00:00"), at("2027-01-06T00:00:00"));
  assert.equal(late.outcome, "late");
  assert.equal(late.daysLate, 2);
});

test("only Kapila and the super admin set the team and tasks; a member changes only their own Done", () => {
  assert.equal(managesFms({ role: "admin", email: "admin@gpp.local", name: "Admin" }, isTestAccount), true);
  assert.equal(managesFms({ role: "user", email: "kapila.barad@gpp.local", name: "Kapila Barad" }, isTestAccount), true);
  assert.equal(managesFms({ role: "user", email: "roshni@example.org", name: "Roshni Senma" }, isTestAccount), false);
  assert.equal(managesFms({ role: "user", email: "kb@example.org", name: "Kapila B Barad" }, isTestAccount), true, "Kapila by her name, whatever her sign-in");
  assert.equal(managesFms({ role: "user", email: "vinay.bhojak@gpp.local", name: "Vinay Bhojak" }, isTestAccount), false, "the other Master Data person does not give FMS tasks");

  const stored: QcFms = {
    members: [
      { id: "roshni@example.org", name: "Roshni Senma" },
      { id: "harsh@example.org", name: "Harsh Parmar" },
    ],
    tasks: [task({ assignees: ["roshni@example.org", "harsh@example.org"] })],
    done: [{ id: "t1|2027-01-04|harsh@example.org", taskId: "t1", date: "2027-01-04", person: "harsh@example.org", at: "2027-01-04T08:00:00.000Z" }],
  };
  const posted = {
    members: [{ id: "roshni@example.org", name: "Roshni Senma" }],
    tasks: [],
    done: [
      { id: "t1|2027-01-04|roshni@example.org", taskId: "t1", date: "2027-01-04", person: "roshni@example.org", at: "2027-01-04T09:00:00.000Z" },
      { id: "t1|2027-01-05|harsh@example.org", taskId: "t1", date: "2027-01-05", person: "harsh@example.org", at: "2027-01-05T09:00:00.000Z" },
    ],
  };
  const out = readFms(JSON.parse(composeFmsWrite(JSON.stringify(stored), posted, { email: "roshni@example.org", name: "Roshni Senma" }, false)));
  assert.equal(out.members.length, 2, "the team stays as stored");
  assert.equal(out.tasks.length, 1, "the tasks stay as stored");
  assert.deepEqual(
    out.done.map((d) => d.id).sort(),
    ["t1|2027-01-04|harsh@example.org", "t1|2027-01-04|roshni@example.org"],
    "her own Done is taken, Harsh's kept, nothing written in his name"
  );
  const kapila = readFms(JSON.parse(composeFmsWrite(JSON.stringify(stored), posted, { email: "kapila.barad@gpp.local" }, true)));
  assert.equal(kapila.members.length, 1, "Kapila's write is taken whole");
});

test("a task not done by its time lowers the person's score, on a QC FMS line of its own", () => {
  const people: Person[] = [
    { id: "u-roshni", name: "Roshni Senma", role: "user", departments: ["QC"], email: "roshni@example.org" },
    { id: "u-harsh", name: "Harsh Parmar", role: "user", departments: ["QC"], email: "harsh@example.org" },
  ];
  const fms: QcFms = {
    members: [
      { id: "roshni@example.org", name: "Roshni Senma" },
      { id: "harsh@example.org", name: "Harsh Parmar" },
    ],
    tasks: [task({ frequency: "daily", startDate: "2027-01-04", assignees: ["roshni@example.org", "harsh@example.org"] })],
    done: ["2027-01-04", "2027-01-05", "2027-01-06"].map((date) => ({ id: `t1|${date}|harsh@example.org`, taskId: "t1", date, person: "harsh@example.org", at: new Date(`${date}T09:00:00`).toISOString() })),
  };
  // 7-Jan 09:00: that day's task is due at 10:00, not yet past.
  const now = new Date("2027-01-07T09:00:00").getTime();
  assert.equal(taskDaysFor(fms, "2027-01-01", "2027-01-07", now).length, 8);
  const cards = scorecards([], [], people, { from: "2027-01-01", to: "2027-01-07" }, "2027-01-07", undefined, null, { fms, now });
  const roshni = cards.byPerson.find((p) => p.person.id === "u-roshni")!;
  const harsh = cards.byPerson.find((p) => p.person.id === "u-harsh")!;
  assert.equal(roshni.overdue, 3, "three days past their time, never done");
  assert.equal(roshni.pending, 1, "today's is not past its time yet");
  assert.equal(harsh.onTime, 3);
  assert.equal(harsh.overdue, 0);
  assert.ok(roshni.minus < harsh.minus, "Roshni's minus score is lower than Harsh's");
  const line = roshni.documents.find((d) => d.doc.id === "qc-fms");
  assert.ok(line, "the QC FMS is on her list of documents");
  assert.deepEqual(line!.missed, ["2027-01-04", "2027-01-05", "2027-01-06"]);
});
