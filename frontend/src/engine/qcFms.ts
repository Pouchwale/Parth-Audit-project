// QC FMS — TASKS KAPILA BARAD GIVES HER TEAM (REQUIREMENTS §496, 1-Jan-2027).
//
// "create FMS inside QC module in which Kapila Barad will assign tasks with a
// filter date, time, day, daily, weekly, monthly, 6 monthly, yearly to Roshni
// Senma, Harsh Parmar, Meet Patel and she has also an option to add and remove
// any user there and every name inside it will receive tasks which they have to
// complete on that assign date and time so on that also score will affect"
// (the owner, 1-Jan-2027).
//
// One company item, "qcFms" (synced like the master data, data/serverSync.ts):
//   members — the team, each by sign-in address (id) and name; Kapila adds and removes them;
//   tasks   — what she gives: a title, who does it, how often (once on a date, daily, weekly on a
//             day, monthly, every 6 months, yearly), from which date, and the time it must be done by;
//   done    — each person's "Done" on one day's task, with the moment it was pressed.
// A task given to three people is three people's to do: each presses Done on their own.
//
// THE SCORE (engine/performance.ts): each day a task falls on is one more record due for each person it is given to,
// judged like a record — Done by the date and time is on time, Done after it is late, not Done once the time has
// passed is never done — so it moves the minus score exactly as a missed record does. A day before the task was given
// (its start date or the day it was made, the later) never counts, and a daily task skips the days the plant is closed.
//
// Pure: no reading or writing here (data/repositories/qcFmsRepository.ts keeps the item).
import type { Outcome } from "./latenessCore.js";

export type FmsFrequency = "once" | "daily" | "weekly" | "monthly" | "six-monthly" | "yearly";

export const FMS_FREQUENCIES: { key: FmsFrequency; label: string }[] = [
  { key: "once", label: "Once, on a date" },
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly, on a day" },
  { key: "monthly", label: "Monthly" },
  { key: "six-monthly", label: "Every 6 months" },
  { key: "yearly", label: "Yearly" },
];

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The team as the QA Task List names it (§498, 2-Jan-2027; engine/qcFmsTaskList.ts); Kapila changes it on the page. */
export const FMS_DEFAULT_MEMBER_NAMES = ["Meet Patel", "Arunkumar Shrimali", "Roshni Senma", "Harsh Parmar", "Kapila Barad"];

export interface FmsMember {
  /** The sign-in address, lower case: how a member is known. */
  id: string;
  name: string;
}

export interface FmsTask {
  id: string;
  title: string;
  details?: string;
  /** Members' ids (sign-in addresses). */
  assignees: string[];
  frequency: FmsFrequency;
  /** The date it is for (once), or the first date it falls on. */
  startDate: string;
  /** "HH:MM", the time it must be done by on each day it falls on. */
  time: string;
  /** 0 Sunday … 6 Saturday: the day a weekly task falls on. */
  weekday?: number;
  createdAt: string;
  createdBy: string;
  /** Stopped from this date: no day on or after it falls due. The days before still count. */
  stoppedOn?: string;
}

export interface FmsDone {
  /** `${taskId}|${date}|${person}` */
  id: string;
  taskId: string;
  date: string;
  person: string;
  /** When Done was pressed (ISO). */
  at: string;
  note?: string;
}

export interface QcFms {
  members: FmsMember[];
  tasks: FmsTask[];
  done: FmsDone[];
  /** Whose QA Task List lines are in (§498, engine/qcFmsTaskList.ts): set once each, never again. */
  preset?: { id: string; applied: string[] };
}

export const EMPTY_FMS: QcFms = { members: [], tasks: [], done: [] };

export const doneId = (taskId: string, date: string, person: string) => `${taskId}|${date}|${person}`;

const canon = (s: string) => s.trim().toLowerCase();

/** The item as stored, with anything malformed left out. */
export function readFms(value: unknown): QcFms {
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  if (!obj(value)) return EMPTY_FMS;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const members = (Array.isArray(value.members) ? value.members : []).filter(obj).map((m) => ({ id: canon(str(m.id)), name: str(m.name) })).filter((m) => m.id);
  const tasks = (Array.isArray(value.tasks) ? value.tasks : [])
    .filter(obj)
    .map((t): FmsTask => ({
      id: str(t.id),
      title: str(t.title),
      details: str(t.details) || undefined,
      assignees: (Array.isArray(t.assignees) ? t.assignees : []).map((a) => canon(str(a))).filter(Boolean),
      frequency: (FMS_FREQUENCIES.some((f) => f.key === t.frequency) ? t.frequency : "once") as FmsFrequency,
      startDate: str(t.startDate),
      time: /^\d{2}:\d{2}$/.test(str(t.time)) ? str(t.time) : "18:00",
      weekday: typeof t.weekday === "number" && t.weekday >= 0 && t.weekday <= 6 ? t.weekday : undefined,
      createdAt: str(t.createdAt),
      createdBy: str(t.createdBy),
      stoppedOn: str(t.stoppedOn) || undefined,
    }))
    .filter((t) => t.id && t.title && /^\d{4}-\d{2}-\d{2}$/.test(t.startDate));
  const done = (Array.isArray(value.done) ? value.done : [])
    .filter(obj)
    .map((d) => ({ id: str(d.id), taskId: str(d.taskId), date: str(d.date), person: canon(str(d.person)), at: str(d.at), note: str(d.note) || undefined }))
    .filter((d) => d.taskId && d.date && d.person && d.at);
  const p = value.preset;
  const preset = obj(p) && str(p.id) ? { id: str(p.id), applied: (Array.isArray(p.applied) ? p.applied : []).map(str).filter(Boolean) } : undefined;
  return preset ? { members, tasks, done, preset } : { members, tasks, done };
}

// ---- Dates ------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;
const parts = (s: string) => s.split("-").map(Number) as [number, number, number];
const lastDay = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();
function shiftDay(s: string, n: number): string {
  const [y, m, d] = parts(s);
  const t = new Date(y, m - 1, d + n);
  return iso(t.getFullYear(), t.getMonth(), t.getDate());
}
const weekdayOf = (s: string) => {
  const [y, m, d] = parts(s);
  return new Date(y, m - 1, d).getDay();
};

/** The first day a task can fall due: its start date, or the day it was given if that is later. */
export function firstDayOf(task: FmsTask): string {
  const made = task.createdAt.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(made) && made > task.startDate ? made : task.startDate;
}

/**
 * The days a task falls on from `from` to `to` (both included), oldest first. `isClosedDay` is the plant's calendar:
 * a daily task skips a closed day; a task on a chosen date or weekday falls on it regardless.
 */
export function taskDays(task: FmsTask, from: string, to: string, isClosedDay: (d: string) => boolean = () => false): string[] {
  const first = firstDayOf(task);
  const start = from > first ? from : first;
  const end = task.stoppedOn && task.stoppedOn <= to ? shiftDay(task.stoppedOn, -1) : to;
  if (start > end) return [];
  const out: string[] = [];
  const [sy, sm, sd] = parts(task.startDate);
  switch (task.frequency) {
    case "once":
      if (task.startDate >= start && task.startDate <= end) out.push(task.startDate);
      break;
    case "daily":
      for (let d = start; d <= end; d = shiftDay(d, 1)) if (!isClosedDay(d)) out.push(d);
      break;
    case "weekly": {
      const day = task.weekday ?? weekdayOf(task.startDate);
      for (let d = start; d <= end; d = shiftDay(d, 1)) if (weekdayOf(d) === day) out.push(d);
      break;
    }
    case "monthly":
    case "six-monthly":
    case "yearly": {
      const step = task.frequency === "monthly" ? 1 : task.frequency === "six-monthly" ? 6 : 12;
      const [ey, em] = parts(end);
      for (let k = 0; ; k += step) {
        const y = sy + Math.floor((sm - 1 + k) / 12);
        const m0 = (sm - 1 + k) % 12;
        if (y > ey || (y === ey && m0 > em - 1)) break;
        const d = iso(y, m0, Math.min(sd, lastDay(y, m0)));
        if (d >= start && d <= end) out.push(d);
      }
      break;
    }
  }
  // A day whose time had passed before the task was given is not that day's to do (given at 17:43 to be done by
  // 09:00: it starts the next day it falls on).
  const given = Date.parse(task.createdAt);
  return Number.isFinite(given) ? out.filter((d) => deadlineOf(d, task.time) >= given) : out;
}

/** The moment a day's task must be done by, in the plant's time (this computer's): the end of that minute. */
export const deadlineOf = (date: string, time: string): number => {
  const [y, m, d] = parts(date);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, 59, 999).getTime();
};

export interface FmsJudgement {
  outcome: Exclude<Outcome, "notCounted">;
  daysLate: number;
  done?: FmsDone;
}

/** One person's task on one day, as of `now` (ms): on time, late, never done, or not due yet. */
export function judgeTask(task: FmsTask, date: string, done: FmsDone | undefined, now: number): FmsJudgement {
  const deadline = deadlineOf(date, task.time);
  if (done) {
    const at = Date.parse(done.at);
    if (!Number.isFinite(at) || at <= deadline) return { outcome: "onTime", daysLate: 0, done };
    return { outcome: "late", daysLate: Math.max(1, Math.ceil((at - deadline) / 86400000)), done };
  }
  return now > deadline ? { outcome: "overdue", daysLate: 0 } : { outcome: "pending", daysLate: 0 };
}

/** Whether a member is this account: by sign-in address, or else by name. */
export function isMember(member: Pick<FmsMember, "id" | "name">, account: { email?: string | null; name?: string | null }): boolean {
  const email = canon(String(account.email ?? ""));
  if (email && member.id === email) return true;
  const a = canon(String(account.name ?? "")).replace(/\s+/g, " ");
  return !!a && canon(member.name).replace(/\s+/g, " ") === a;
}

export interface TaskDay {
  task: FmsTask;
  date: string;
  person: FmsMember;
  judgement: FmsJudgement;
  deadline: number;
}

/** Every person's copy of every task day from `from` to `to`, soonest deadline first; `person` keeps one member's. */
export function taskDaysFor(fms: QcFms, from: string, to: string, now: number, isClosedDay?: (d: string) => boolean, person?: string): TaskDay[] {
  const byId = new Map(fms.members.map((m) => [m.id, m] as const));
  const doneBy = new Map(fms.done.map((d) => [doneId(d.taskId, d.date, d.person), d] as const));
  const out: TaskDay[] = [];
  for (const task of fms.tasks) {
    const days = taskDays(task, from, to, isClosedDay);
    if (days.length === 0) continue;
    for (const who of task.assignees) {
      if (person && who !== person) continue;
      const member = byId.get(who) ?? { id: who, name: who };
      for (const date of days) {
        out.push({ task, date, person: member, judgement: judgeTask(task, date, doneBy.get(doneId(task.id, date, who)), now), deadline: deadlineOf(date, task.time) });
      }
    }
  }
  return out.sort((a, b) => a.deadline - b.deadline || a.task.title.localeCompare(b.task.title) || a.person.name.localeCompare(b.person.name));
}

/** What a task's schedule says, in a line: "Weekly on Monday by 10:00, from 04-01-2027". */
export function scheduleText(task: FmsTask, fmt: (iso: string) => string): string {
  const by = `by ${task.time}`;
  const [, , d] = parts(task.startDate);
  switch (task.frequency) {
    case "once":
      return `Once, on ${fmt(task.startDate)} ${by}`;
    case "daily":
      return `Daily ${by}, from ${fmt(task.startDate)}`;
    case "weekly":
      return `Weekly on ${WEEKDAYS[task.weekday ?? weekdayOf(task.startDate)]} ${by}, from ${fmt(task.startDate)}`;
    case "monthly":
      return `Monthly on day ${d} ${by}, from ${fmt(task.startDate)}`;
    case "six-monthly":
      return `Every 6 months on day ${d} ${by}, from ${fmt(task.startDate)}`;
    case "yearly":
      return `Yearly on ${fmt(task.startDate).slice(0, 5)} ${by}, from ${fmt(task.startDate)}`;
  }
}

// ---- Who may change what (backend/storageRoutes.ts) ----------------------------------

/**
 * A write of the "qcFms" item, against what is stored. Kapila Barad and the super admin (`manager`) set the team and the
 * tasks and may take anybody's Done back; anybody else changes only their own Done, on a task given to them — the team,
 * the tasks and everybody else's Done stay as stored.
 */
export function composeFmsWrite(stored: string | null, posted: unknown, who: { email?: string | null; name?: string | null }, manager: boolean): string {
  const mine = readFms(posted);
  if (manager) return JSON.stringify(mine);
  let theirs = EMPTY_FMS;
  try {
    theirs = stored ? readFms(JSON.parse(stored)) : EMPTY_FMS;
  } catch {
    theirs = EMPTY_FMS;
  }
  const me = theirs.members.find((m) => isMember(m, who))?.id ?? canon(String(who.email ?? ""));
  const given = new Set(theirs.tasks.filter((t) => t.assignees.includes(me)).map((t) => t.id));
  const others = theirs.done.filter((d) => d.person !== me);
  const own = mine.done.filter((d) => d.person === me && given.has(d.taskId)).map((d) => ({ ...d, id: doneId(d.taskId, d.date, d.person) }));
  return JSON.stringify({ members: theirs.members, tasks: theirs.tasks, done: [...others, ...own], ...(theirs.preset ? { preset: theirs.preset } : {}) });
}

/** Kapila Barad's account, by its sign-in or by the name it carries ("Kapila Barad", "Kapila B Barad"). */
export function isKapila(account: { email?: string | null; name?: string | null }): boolean {
  if (canon(String(account.email ?? "")) === "kapila.barad@gpp.local") return true;
  const words = String(account.name ?? "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return words.includes("kapila") && words.includes("barad");
}

/**
 * Who sets the team and the tasks: Kapila Barad ("Kapila Barad will assign tasks", the owner, 1-Jan-2027), the super
 * admin, and a test run's accounts (`isTestAccount`, engine/masterDataAccess.ts). Nobody else — not the other Master
 * Data person either.
 */
export function managesFms(account: { role?: string | null; email?: string | null; name?: string | null } | null | undefined, isTestAccount: (email: string | null | undefined) => boolean): boolean {
  return !!account && (account.role === "admin" || isKapila(account) || isTestAccount(account.email));
}
