import type { AuthUser } from "../types/auth";
import type { Escalation } from "../api/client";
import type { DocumentDefinition, MasterData, RecordInstance } from "../types";
import { departmentName, departmentOfDocument } from "../data/seed/departments";
import { isCompanyHoliday } from "./holidays";
import { ALWAYS_OPEN, addDaysISO, attribute, judge as judgeRecord, keptTo, scoreOf, type Judgement, type Outcome, type PlantCalendar } from "./latenessCore";
import { daysInMonth, formatDisplayDate, fromISODate, pad2, toISODate } from "../utils/date";
import { scoreAnswerRule } from "./departmentScope";
import { isMember, taskDaysFor, type QcFms } from "./qcFms";
import { qcFmsRepository } from "../data/repositories/qcFmsRepository";

/** THE QC FMS IN THE SCORE (REQUIREMENTS §496): the tasks Kapila Barad gives, and the moment they are judged at. */
export interface FmsScoreInput {
  fms: QcFms;
  /** Now, in milliseconds: a day's task not Done once its time has passed is never done. */
  now: number;
}

/** The QC FMS as this browser (or the server's engine) holds it; null when no task has been given. */
export function fmsForScores(): FmsScoreInput | null {
  const fms = qcFmsRepository.get();
  return fms.tasks.length > 0 ? { fms, now: Date.now() } : null;
}

/** The QC FMS as one line of the scorecard — a "document" of its own, opened at /qc/fms (engine/documentRoutes.ts). */
export const FMS_DOCUMENT = {
  id: "qc-fms",
  kind: "log-sheet",
  name: "Tasks given by Kapila Barad",
  formatNo: "QC FMS",
  revisionNo: "00",
  revisionDate: null,
  department: "Quality Control",
  module: "Quality Control — Inspection Records",
  frequency: "As assigned",
  status: "Configured",
  description: "The tasks Kapila Barad gives her QC team, each on its date and time (REQUIREMENTS §496).",
  sourceFile: "",
  schedule: { type: "as-required" },
} as unknown as DocumentDefinition;

// THE PERFORMANCE SCORECARD (REQUIREMENTS §64).
//
// "make separate dashboard which give score to Kapila, HR's and module wise who
// is responsible for their document and decision will be taken on basis of what
// assigned task is done on time or not."
//
// One question is asked of every record that fell due in the period — was it
// handed in on time? — and the answers are added up four ways: by person, by
// department, by module and by document. People are going to be judged by the
// figure, so the rule is small enough to say in one line and is said on the
// page itself:
//
//   on time counts 1, late counts ½, never done counts 0
//   score = round(100 × (on time + ½ × late) ÷ (on time + late + never done))
//
// and everything that would make it unfair is left out of it: a day the plant
// was closed, a line the daily register marks H O L I D A Y, a reference
// document that has no records to be late with, a record that is not due yet,
// and the blank shells from before the system went live.
//
// Everything here is pure — the records, the definitions, the accounts and the
// day come in as arguments, nothing is read from storage — so the page works
// the whole scorecard out once per change (pages/PerformancePage.tsx) and a
// year of records is one pass, not one pass per person or per document.
//
// THE RULE ITSELF — what is on time, late or never done, and whom a record
// counts against — lives in engine/latenessCore.ts (REQUIREMENTS §75), a file
// with no imports that the server loads too: the daily escalation to the super
// admin and the weekly digest (backend/escalation.ts) apply the very same rule
// to the records in PostgreSQL, so they can never disagree with this page. What
// stays here is the adding up, the grades and the sentences.

// The rule's own words, from engine/latenessCore.ts — said again here under the
// names every screen already imports.
export { AS_REQUIRED_DAYS, scoreOf, type Judgement, type Outcome, type PlantCalendar } from "./latenessCore";

/** An account as the scorecard needs it — never the email (backend/index.ts, GET /api/users/directory). */
export type Person = Pick<AuthUser, "id" | "name" | "role" | "departments"> & { email?: string };

/** Does this person answer for this document (REQUIREMENTS §96)? engine/departmentScope.ts scoreAnswerRule gives the signed-in browser's. */
export type AnswerRule = (person: Person, doc: DocumentDefinition) => boolean;

/** isCompanyHoliday, asked once per date however many records share it. */
export function closedDays(master: MasterData): (dateISO: string) => boolean {
  const known = new Map<string, boolean>();
  return (dateISO) => {
    let closed = known.get(dateISO);
    if (closed === undefined) {
      closed = isCompanyHoliday(dateISO, master);
      known.set(dateISO, closed);
    }
    return closed;
  };
}

/** How one record went, with the days late and who handed it in (engine/latenessCore.ts judge). */
export function judge(record: RecordInstance, doc: DocumentDefinition, today: string, calendar: PlantCalendar = ALWAYS_OPEN): Judgement {
  return judgeRecord(record, doc, today, calendar);
}

export function classify(record: RecordInstance, doc: DocumentDefinition, today: string, calendar: PlantCalendar = ALWAYS_OPEN): Outcome {
  return judgeRecord(record, doc, today, calendar).outcome;
}

// ---- The score and its grade ------------------------------------------------

export type GradeKey = "excellent" | "on-track" | "needs-attention" | "falling-behind" | "nothing-due";

export interface Grade {
  key: GradeKey;
  emoji: string;
  label: string;
}

const GRADES: Record<GradeKey, Grade> = {
  excellent: { key: "excellent", emoji: "🌟", label: "Excellent" },
  "on-track": { key: "on-track", emoji: "✅", label: "On track" },
  "needs-attention": { key: "needs-attention", emoji: "⚠️", label: "Needs attention" },
  "falling-behind": { key: "falling-behind", emoji: "🔴", label: "Falling behind" },
  "nothing-due": { key: "nothing-due", emoji: "➖", label: "Nothing was due" },
};

export function grade(score: number | null): Grade {
  if (score === null) return GRADES["nothing-due"];
  if (score >= 90) return GRADES.excellent;
  if (score >= 75) return GRADES["on-track"];
  if (score >= 50) return GRADES["needs-attention"];
  return GRADES["falling-behind"];
}

// ---- The minus score, as FMS counts it (REQUIREMENTS §92) ---------------------
//
// "i need display score in -10 and in subtraction like example whenever any
// user given 10 task and he is completed 8 of them then his score will be -20
// so this will be applicable to all user" (the plant, 7-Oct-2026). Two days on,
// the owner gave the rule itself: "score system like FMS style ... any user has
// assign 10 tasks and he has completed 8 of them so his is 80 percent work is
// done in real but on superadmin and on admin dashboard he will display -20 ...
// this applies to all users of all department" (9-Oct-2026).
//
// So the minus score is the SHARE of the work due that was never done, the way
// an FMS sheet writes it: round(done ÷ due × 100) − 100. 8 of 10 done is −20%,
// and so is 16 of 20. (Until 9-Oct it was 10 off for each record never done,
// which agreed with the example only when exactly 10 were due: 16 of 20 was −40.)
// It is the day card's rule too (engine/motivation.ts dayGapScore), so nobody is
// shown two answers: while anything is missing it stays below 0 (199 of 200 is
// −1), nothing missed is 0, and nothing due is 0. A record handed in late was
// still done; one whose day has not ended costs nothing yet. The records, the
// people, the calendar and the period are the scorecard's own, so it can never
// count a record the score out of 100 does not. A total is scored from its
// counts, never by adding up the lines' percentages.
//
// SINCE 14-OCT-2026 IT IS THE ONLY SCORE ANYBODY SEES. The owner, 13-Oct-2026:
// "i want tat score sould be in always negative number only ... if any user
// assigned any task for example 10 and he has completed 8 then is score is
// actually 80 percent then his score is -20 not 80 percent on his dashboard as
// well as superadmin like wise whatever the user see is always in negative
// only." So every screen, sentence, spoken line and export writes the minus
// score, as "−20" (a minus sign, no percent sign) or "0", and never the figure
// out of 100 — which stays here (`score`) only for the grade's words and the
// decision sentences. The order of every table is by the minus score, worst
// first (worstFirst below), so a rank is a rank by the minus score.

/** The FMS score: round(done ÷ due × 100) − 100, from −100 to 0; below 0 while anything is missing; 0 when nothing is due. */
export function fmsScore(done: number, due: number): number {
  if (!Number.isFinite(due) || due <= 0) return 0;
  const d = Number.isFinite(done) ? Math.min(Math.max(done, 0), due) : 0;
  let score = Math.round((d / due) * 100) - 100;
  if (d < due) score = Math.min(score, -1);
  // Never -0, which Intl writes as "-0".
  return Math.max(-100, Math.min(0, score)) || 0;
}

/** A line's minus score: the share of its `due` records never done, as fmsScore writes it. 2 never done of 10 due is −20. */
export function minusScore(neverDone: number, due: number): number {
  const missed = Number.isFinite(neverDone) && neverDone > 0 ? Math.round(neverDone) : 0;
  return fmsScore(due - missed, due);
}

/**
 * THE SCORE AS SHOWN, SAID AND EXPORTED (the owner, 13-Oct-2026): "0", or "−20"
 * with a true minus sign (U+2212) and no percent sign — never a positive number.
 * Where a plain number is wanted (a CSV cell, a data- attribute) the number
 * itself is written, -20.
 */
export function formatMinus(minus: number): string {
  const n = Math.round(Math.abs(minus));
  return minus < 0 && n > 0 ? `−${n}` : "0";
}

/** The score of a line as shown: its minus score ("−20", "0"), or "—" when it is not scored at all (`null`). */
export function shownScore(line: { score: number | null; minus: number } | null | undefined): string {
  if (!line || line.score === null) return "—";
  return formatMinus(line.minus);
}

// ---- Adding up ----------------------------------------------------------------

/** One record named in a decision: "F/QC/12 of 09-Sep". */
export interface Miss {
  /** The format number, or the document's name while its number is still to be confirmed. */
  what: string;
  dueDate: string;
  days: number;
}

interface Tally {
  onTime: number;
  late: number;
  overdue: number;
  pending: number;
  /** Part of pending: not handed in, and today is the last day it can be (§92). */
  openToday: number;
  /** The never-done record that has waited longest. */
  oldestMissed: Miss | null;
  /** The late record that was latest. */
  worstLate: Miss | null;
}

const emptyTally = (): Tally => ({ onTime: 0, late: 0, overdue: 0, pending: 0, openToday: 0, oldestMissed: null, worstLate: null });

/** `endsToday`: a pending record whose last day is today, so tomorrow it is never done (§92). */
function count(t: Tally, j: Judgement, what: string, dueDate: string, endsToday = false): void {
  if (j.outcome === "onTime") t.onTime += 1;
  else if (j.outcome === "pending") {
    t.pending += 1;
    if (endsToday) t.openToday += 1;
  } else if (j.outcome === "late") {
    t.late += 1;
    if (!t.worstLate || j.daysLate > t.worstLate.days) t.worstLate = { what, dueDate, days: j.daysLate };
  } else if (j.outcome === "overdue") {
    t.overdue += 1;
    if (!t.oldestMissed || dueDate < t.oldestMissed.dueDate) t.oldestMissed = { what, dueDate, days: 0 };
  }
}

function merge(into: Tally, from: Tally): void {
  into.onTime += from.onTime;
  into.late += from.late;
  into.overdue += from.overdue;
  into.pending += from.pending;
  into.openToday += from.openToday;
  if (from.oldestMissed && (!into.oldestMissed || from.oldestMissed.dueDate < into.oldestMissed.dueDate)) into.oldestMissed = from.oldestMissed;
  if (from.worstLate && (!into.worstLate || from.worstLate.days > into.worstLate.days)) into.worstLate = from.worstLate;
}

/**
 * THE DECISION, as a plain sentence built from the numbers. `summary` is the
 * app's own words; `named` is the record it points at — a format number and a
 * date, shown as written (REQUIREMENTS §58) — with the words that lead to it.
 */
export interface Decision {
  summary: string;
  lead?: string;
  named?: string;
}

export const decisionText = (d: Decision): string => (d.named ? `${d.summary}; ${d.lead} ${d.named}.` : `${d.summary}.`);

/**
 * AN ESCALATION IN ONE LINE (REQUIREMENTS §75), as the bell and the Performance
 * page say it — the server's own sentence (backend/escalation.ts
 * escalationSentence), with the date as the scorecard writes one:
 * "3 late and 2 never done in the 30 days to 24-Sep — F/QC/30: 3 late, 2 never done".
 */
export function escalationLine(e: Pick<Escalation, "late" | "neverDone" | "evidence">): string {
  const both = (late: number, never: number, join: string) => [late ? `${late} late` : "", never ? `${never} never done` : ""].filter(Boolean).join(join);
  const to = e.evidence.window.to;
  const worst = e.evidence.worst.map((w) => `${w.what}: ${both(w.late, w.neverDone, ", ")}`).join("; ");
  return `${both(e.late, e.neverDone, " and ")} in the ${e.evidence.rule.windowDays} days to ${shortDate(to, to)}${worst ? ` — ${worst}` : ""}`;
}

export interface ScoreLine {
  /** Records that fell due and are counted: on time + late + never done. */
  due: number;
  onTime: number;
  late: number;
  overdue: number;
  /** Not due yet — shown, never counted. */
  pending: number;
  score: number | null;
  grade: Grade;
  decision: Decision;
  /** The minus score (§92), as FMS counts it: the share of `due` never done, round(done ÷ due × 100) − 100; 0 when nothing was missed. */
  minus: number;
  /** Part of `pending`: not handed in, and today is the last day it can be. Each counts as never done tomorrow if it is still not in. */
  openToday: number;
}

/**
 * The date as the app writes one, "09-09-26" — the same as the server's escalation sentence (backend/escalation.ts). It
 * used to be cut to its first six characters within the year ("09-Sep"); with numbers that left "09-09-" (§124).
 */
function shortDate(iso: string, _today: string): string {
  return formatDisplayDate(iso);
}

function decide(t: Tally, g: Grade, today: string): Decision {
  const due = t.onTime + t.late + t.overdue;
  if (due === 0) return { summary: t.pending > 0 ? `Nothing has fallen due yet — ${t.pending} still to come` : "Nothing was due in this period" };
  const parts = [`${t.onTime} of ${due} on time`];
  if (t.late > 0) parts.push(`${t.late} late`);
  if (t.overdue > 0) parts.push(`${t.overdue} never done`);
  const summary = `${parts.join(", ")} — ${g.label.toLowerCase()}`;
  if (t.oldestMissed) {
    const lead = t.overdue === 1 ? "the one never done is" : "the oldest never done is";
    return { summary, lead, named: `${t.oldestMissed.what} of ${shortDate(t.oldestMissed.dueDate, today)}` };
  }
  if (t.worstLate) {
    const days = `${t.worstLate.days} day${t.worstLate.days === 1 ? "" : "s"} late`;
    const lead = t.late === 1 ? `the late one came in ${days}:` : `the latest came in ${days}:`;
    return { summary, lead, named: `${t.worstLate.what} of ${shortDate(t.worstLate.dueDate, today)}` };
  }
  return { summary };
}

function line(t: Tally, today: string): ScoreLine {
  const score = scoreOf(t.onTime, t.late, t.overdue);
  const g = grade(score);
  return {
    due: t.onTime + t.late + t.overdue,
    onTime: t.onTime,
    late: t.late,
    overdue: t.overdue,
    pending: t.pending,
    score,
    grade: g,
    decision: decide(t, g, today),
    minus: minusScore(t.overdue, t.onTime + t.late + t.overdue),
    openToday: t.openToday,
  };
}

/** Worst first: the lowest minus score (the rank, 13-Oct-2026), then the lowest score out of 100, then the most never done, then the most due; nothing due goes last. */
function worstFirst(a: ScoreLine, b: ScoreLine): number {
  if (a.score === null || b.score === null) return a.score === b.score ? 0 : a.score === null ? 1 : -1;
  return a.minus - b.minus || a.score - b.score || b.overdue - a.overdue || b.due - a.due;
}

// ---- The period -----------------------------------------------------------------

export type PeriodKey = "this-month" | "last-month" | "last-3-months" | "this-year";

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "last-3-months", label: "The last 3 months" },
  { key: "this-year", label: "This year" },
];

/**
 * A RANGE OF DUE DATES THE CALLER CHOOSES, instead of one of the four periods
 * the scorecard's own picker offers — the monthly management summary scores
 * the month a report is open on (Reports > Management Summary, REQUIREMENTS
 * §75), which need not be this month or last. Both ends are ISO dates and both
 * are counted; the rule applied to every record is the same one.
 */
export interface PeriodRange {
  from: string;
  to: string;
  /** How the range is named on a page, e.g. "August 2026". */
  label?: string;
}

export interface Period {
  /** One of the picker's periods, or "custom" for a range the caller gave (PeriodRange). */
  key: PeriodKey | "custom";
  /** First and last due date counted, ISO. */
  from: string;
  to: string;
  /** The range's own name, when the caller gave one. */
  label?: string;
}

const monthStart = (year: number, month0: number): string => toISODate(new Date(year, month0, 1));
function monthEnd(year: number, month0: number): string {
  const first = new Date(year, month0, 1);
  return `${first.getFullYear()}-${pad2(first.getMonth() + 1)}-${pad2(daysInMonth(first.getFullYear(), first.getMonth()))}`;
}

/** One calendar month as a range of due dates — month0 is 0 for January. */
export function monthRange(year: number, month0: number, label?: string): PeriodRange {
  return { from: monthStart(year, month0), to: monthEnd(year, month0), ...(label ? { label } : {}) };
}

/** The due dates a period covers. "The last 3 months" is this month and the two before it; a range is taken as given. */
export function periodFor(key: PeriodKey | PeriodRange, today: string): Period {
  if (typeof key === "object") return { key: "custom", from: key.from, to: key.to, ...(key.label ? { label: key.label } : {}) };
  const now = fromISODate(today);
  const y = now.getFullYear();
  const m = now.getMonth();
  if (key === "last-month") return { key, from: monthStart(y, m - 1), to: monthEnd(y, m - 1) };
  if (key === "last-3-months") return { key, from: monthStart(y, m - 2), to: monthEnd(y, m) };
  if (key === "this-year") return { key, from: `${y}-01-01`, to: `${y}-12-31` };
  return { key: "this-month", from: monthStart(y, m), to: monthEnd(y, m) };
}

// ---- The scorecards -----------------------------------------------------------

export interface DocumentScore extends ScoreLine {
  doc: DocumentDefinition;
  /** The department code that owns it, "" when none is assigned. */
  department: string;
}

export interface DepartmentScore extends ScoreLine {
  code: string;
  name: string;
  documents: number;
  /** The accounts that answer for it, by name. */
  people: string[];
}

export interface ModuleScore extends ScoreLine {
  module: string;
  documents: number;
}

export interface PersonScore extends ScoreLine {
  person: Person;
  /** The departments whose documents this person answers for; none for management and the administrator. */
  departments: string[];
  /** False for an account with no departments: listed, never scored. */
  answers: boolean;
  /** Departments this person shares with another account — where a submitted record counts for whoever submitted it. */
  shared: string[];
  /** Up to three documents with something late or never done, worst first. */
  worst: DocumentScore[];
  /**
   * EVERY DOCUMENT GIVEN TO THEM (REQUIREMENTS §464): each document they answer for, with what they filled and did not
   * fill in the period — the ones with nothing due too — so a click on their score lists it all. Not filled first.
   */
  documents: PersonDocument[];
}

/** One document of a person's (REQUIREMENTS §464): its figures for them, and the due dates of the records never done. */
export interface PersonDocument extends DocumentScore {
  /** The due dates of the records never done, oldest first. */
  missed: string[];
}

/** A person's documents in the three groups the score's pop-up shows (REQUIREMENTS §464). */
export interface DocumentGroups {
  /** Something fell due and was never done. */
  notFilled: PersonDocument[];
  /** Everything that fell due was filled, on time or late. */
  filled: PersonDocument[];
  /** Nothing fell due in the period (none yet, or not due until later). */
  nothingDue: PersonDocument[];
}

export function documentGroups(documents: readonly PersonDocument[]): DocumentGroups {
  const groups: DocumentGroups = { notFilled: [], filled: [], nothingDue: [] };
  for (const d of documents) {
    if (d.overdue > 0) groups.notFilled.push(d);
    else if (d.due > 0) groups.filled.push(d);
    else groups.nothingDue.push(d);
  }
  return groups;
}

export interface Scorecards {
  period: Period;
  byPerson: PersonScore[];
  byDepartment: DepartmentScore[];
  byModule: ModuleScore[];
  byDocument: DocumentScore[];
}

const NO_DEPARTMENT = "";

/** The name a record is called by in a decision. */
const calledBy = (doc: DocumentDefinition): string => (doc.formatNo && !doc.formatNo.toUpperCase().startsWith("TO BE") ? doc.formatNo : doc.name);

/**
 * Every scorecard for one period, in one pass over the records — the pass is
 * engine/latenessCore.ts attribute(), which the server's escalation walks too.
 *
 * WHO ANSWERS FOR A RECORD: the accounts kept to the department that owns its
 * document. Where a department has more than one account (HR has two), a
 * record that was handed in counts for the person who handed it in — matched
 * by name, however it was typed — and a record nobody handed in counts against
 * every account of the department, because it was each one's to do. So does
 * one handed in by somebody who is not one of those accounts (the
 * administrator, an operator): the department's work was done, and neither of
 * them did it more than the other. An account with no departments works across
 * the plant and answers for no document of its own: it is listed without a
 * score.
 *
 * `records` are the side being looked at (Demo or Live) and `docs` the
 * documents the viewer may see; a record of a document not among them is left
 * out, which is what keeps a department's scorecard to its own paperwork.
 *
 * `period` is one of the picker's periods, worked out from `today`, or a range
 * of due dates given outright (PeriodRange) — a report's month. Either way
 * `today` is still the day each record is judged on: a record of an earlier
 * month handed in afterwards is late, and one still not handed in is never done.
 */
export function scorecards(
  records: readonly RecordInstance[],
  docs: readonly DocumentDefinition[],
  people: readonly Person[],
  periodKey: PeriodKey | PeriodRange,
  today: string,
  calendar: PlantCalendar = ALWAYS_OPEN,
  answers: AnswerRule | null = scoreAnswerRule(),
  // §496: the QC FMS tasks, scored like records; left out in Demo Mode (the records given are the demo's).
  fms: FmsScoreInput | null = records.length > 0 && records.every((r) => r.isDemo) ? null : fmsForScores()
): Scorecards {
  const period = periodFor(periodKey, today);
  // WHO ANSWERS FOR A DOCUMENT, BY THE ACCESS RULES (REQUIREMENTS §96): the people it names, once per document; a
  // person's departments are then the ones of what they answer for. Left out (no rule given, nobody signed in): by department.
  const answerersOf = answers ? (d: DocumentDefinition): readonly Person[] => people.filter((p) => answers(p, d)) : undefined;
  const answeredModules = new Map<string, Set<string>>();
  // The modules where a person answers for a document somebody else answers for too: what they share (§96), never
  // every account kept to the same department.
  const sharedModules = new Map<string, Set<string>>();
  const called = new Map<string, string>();

  const perDocument = new Map<string, Tally>();
  const perPerson = new Map<string, Map<string, Tally>>();
  // §464: what each person was given and the dates they missed, for the list behind their score.
  const givenTo = new Map<string, Set<string>>();
  const missedBy = new Map<string, Map<string, string[]>>();
  const tallyIn = (map: Map<string, Tally>, key: string): Tally => {
    let t = map.get(key);
    if (!t) {
      t = emptyTally();
      map.set(key, t);
    }
    return t;
  };
  // STILL OPEN TODAY (§92): a record that is not due yet today but never done
  // tomorrow is one whose last day is today. Asked by the very same rule, judged
  // as of tomorrow, so an as-required record's two days and the days the plant
  // is closed stay latenessCore's own, and nothing here can drift from them.
  const tomorrow = addDaysISO(today, 1);

  const { docsById, departmentOf, accountsOf } = attribute(
    records,
    docs,
    people,
    period,
    today,
    calendar,
    (d) => departmentOfDocument(d.id, d.formatNo),
    ({ record: r, doc, judgement: j, answering }) => {
      let what = called.get(doc.id);
      if (what === undefined) {
        what = calledBy(doc);
        called.set(doc.id, what);
      }
      // Asked again only of a record not due yet whose date is today or before: one due after today can never end
      // today, since its last day is never before its own date (the review of 8-Oct-2026: judging all of them twice
      // cost some 800 judgements at every switch to This year early in October).
      const endsToday = j.outcome === "pending" && r.dueDate <= today && judgeRecord(r, doc, tomorrow, calendar).outcome === "overdue";
      count(tallyIn(perDocument, doc.id), j, what, r.dueDate, endsToday);
      for (const a of answering) {
        let mine = perPerson.get(a.id);
        if (!mine) {
          mine = new Map();
          perPerson.set(a.id, mine);
        }
        count(tallyIn(mine, doc.id), j, what, r.dueDate, endsToday);
        if (j.outcome === "overdue") {
          let theirs = missedBy.get(a.id);
          if (!theirs) missedBy.set(a.id, (theirs = new Map()));
          const dates = theirs.get(doc.id);
          if (dates) dates.push(r.dueDate);
          else theirs.set(doc.id, [r.dueDate]);
        }
      }
    },
    answerersOf
      ? (d) => {
          const list = answerersOf(d);
          const code = departmentOfDocument(d.id, d.formatNo) ?? "";
          for (const p of list) {
            let given = givenTo.get(p.id);
            if (!given) givenTo.set(p.id, (given = new Set()));
            given.add(d.id);
            let set = answeredModules.get(p.id);
            if (!set) answeredModules.set(p.id, (set = new Set()));
            if (code) set.add(code);
            if (code && list.length > 1) {
              let shares = sharedModules.get(p.id);
              if (!shares) sharedModules.set(p.id, (shares = new Set()));
              shares.add(code);
            }
          }
          return list;
        }
      : undefined
  );

  // THE QC FMS (REQUIREMENTS §496): each person's copy of each day a task falls on is one more record due for them,
  // judged on its date and time, on a line of its own ("QC FMS") in Quality Control.
  const fmsPeople = new Set<string>();
  if (fms && fms.fms.tasks.length > 0) {
    const days = taskDaysFor(fms.fms, period.from, period.to, fms.now, calendar.isClosedDay);
    if (days.length > 0 || fms.fms.tasks.some((t) => t.assignees.length > 0)) {
      docsById.set(FMS_DOCUMENT.id, FMS_DOCUMENT);
      departmentOf.set(FMS_DOCUMENT.id, "QC");
    }
    const personOf = new Map<string, Person | undefined>();
    const who = (id: string, name: string): Person | undefined => {
      if (!personOf.has(id)) personOf.set(id, people.find((p) => isMember({ id, name }, p)));
      return personOf.get(id);
    };
    for (const t of fms.fms.tasks) {
      for (const a of t.assignees) {
        const member = fms.fms.members.find((m) => m.id === a);
        const p = who(a, member?.name ?? "");
        if (!p) continue;
        fmsPeople.add(p.id);
        let given = givenTo.get(p.id);
        if (!given) givenTo.set(p.id, (given = new Set()));
        given.add(FMS_DOCUMENT.id);
        let set = answeredModules.get(p.id);
        if (!set) answeredModules.set(p.id, (set = new Set()));
        set.add("QC");
      }
    }
    const tomorrowStart = fromISODate(tomorrow).getTime();
    for (const d of days) {
      const p = who(d.person.id, d.person.name);
      const j = { outcome: d.judgement.outcome, daysLate: d.judgement.daysLate } as Judgement;
      const what = `QC FMS "${d.task.title}"`;
      const endsToday = j.outcome === "pending" && d.date === today && d.deadline < tomorrowStart;
      count(tallyIn(perDocument, FMS_DOCUMENT.id), j, what, d.date, endsToday);
      if (!p) continue;
      let mine = perPerson.get(p.id);
      if (!mine) perPerson.set(p.id, (mine = new Map()));
      count(tallyIn(mine, FMS_DOCUMENT.id), j, what, d.date, endsToday);
      if (j.outcome === "overdue") {
        let theirs = missedBy.get(p.id);
        if (!theirs) missedBy.set(p.id, (theirs = new Map()));
        const dates = theirs.get(FMS_DOCUMENT.id);
        if (dates) dates.push(d.date);
        else theirs.set(FMS_DOCUMENT.id, [d.date]);
      }
    }
  }

  const documentScore = (doc: DocumentDefinition, t: Tally): DocumentScore => ({ ...line(t, today), doc, department: departmentOf.get(doc.id) ?? NO_DEPARTMENT });

  const byDocument: DocumentScore[] = [];
  const departments = new Map<string, { tally: Tally; documents: number }>();
  const modules = new Map<string, { tally: Tally; documents: number }>();
  for (const doc of docsById.values()) {
    const t = perDocument.get(doc.id) ?? emptyTally();
    byDocument.push(documentScore(doc, t));
    for (const [map, key] of [
      [departments, departmentOf.get(doc.id) ?? NO_DEPARTMENT],
      [modules, doc.module],
    ] as const) {
      const group = map.get(key) ?? { tally: emptyTally(), documents: 0 };
      merge(group.tally, t);
      group.documents += 1;
      map.set(key, group);
    }
  }
  byDocument.sort((a, b) => worstFirst(a, b) || a.doc.name.localeCompare(b.doc.name));

  const byDepartment: DepartmentScore[] = Array.from(departments, ([code, g]) => ({
    ...line(g.tally, today),
    code,
    name: code === NO_DEPARTMENT ? "No department assigned" : departmentName(code),
    documents: g.documents,
    people: (accountsOf.get(code) ?? []).map((p) => p.name),
  })).sort((a, b) => worstFirst(a, b) || a.name.localeCompare(b.name));

  const byModule: ModuleScore[] = Array.from(modules, ([module, g]) => ({ ...line(g.tally, today), module, documents: g.documents })).sort(
    (a, b) => worstFirst(a, b) || a.module.localeCompare(b.module)
  );

  const byPerson: PersonScore[] = people
    .map((person): PersonScore => {
      const kept = answers ? Array.from(answeredModules.get(person.id) ?? []).sort() : fmsPeople.has(person.id) ? Array.from(new Set([...keptTo(person), "QC"])).sort() : keptTo(person);
      const total = emptyTally();
      const theirs: DocumentScore[] = [];
      for (const [docId, t] of perPerson.get(person.id) ?? []) {
        merge(total, t);
        const doc = docsById.get(docId);
        if (doc && t.late + t.overdue > 0) theirs.push(documentScore(doc, t));
      }
      const scored = line(total, today);
      // §464: every document given to them — by the access rules, or else their departments' — and any they were counted on.
      const given = new Set<string>(perPerson.get(person.id)?.keys() ?? []);
      if (kept.length > 0) {
        if (answers) for (const id of givenTo.get(person.id) ?? []) given.add(id);
        else for (const [id, code] of departmentOf) if (kept.includes(code) && (id !== FMS_DOCUMENT.id || fmsPeople.has(person.id))) given.add(id);
      }
      const documents: PersonDocument[] = [];
      for (const id of given) {
        const doc = docsById.get(id);
        if (!doc) continue;
        const missed = (missedBy.get(person.id)?.get(id) ?? []).slice().sort();
        documents.push({ ...documentScore(doc, perPerson.get(person.id)?.get(id) ?? emptyTally()), missed });
      }
      documents.sort((a, b) => worstFirst(a, b) || a.doc.formatNo.localeCompare(b.doc.formatNo) || a.doc.name.localeCompare(b.doc.name));
      return {
        ...scored,
        decision:
          kept.length === 0
            ? { summary: answers && person.role !== "admin" ? "Has Edit access on no document in view, so there is no score" : "Works across every department and answers for no document of their own, so there is no score" }
            : scored.decision,
        person,
        departments: kept,
        answers: kept.length > 0,
        shared: answers ? Array.from(sharedModules.get(person.id) ?? []).sort() : kept.filter((code) => (accountsOf.get(code)?.length ?? 0) > 1),
        worst: theirs.sort((a, b) => worstFirst(a, b) || a.doc.name.localeCompare(b.doc.name)).slice(0, 3),
        documents: kept.length > 0 ? documents : [],
      };
    })
    // The people who are scored first, worst first; the ones who are only listed after them.
    .sort((a, b) => Number(b.answers) - Number(a.answers) || worstFirst(a, b) || a.person.name.localeCompare(b.person.name));

  return { period, byPerson, byDepartment, byModule, byDocument };
}

/**
 * A PART OF SOMEBODY'S WORK (REQUIREMENTS §92). An account kept to departments is handed only its own departments'
 * documents and records, so a person it shares one department with — but who answers for another as well — is
 * scored on that screen from part of what they do. The card and the export say so: the figure is what people are
 * judged by, and the whole of it is on the scorecard of somebody who sees every department. The departments
 * outside `scope` (the screen's, engine/departmentScope.ts departmentScope): the ones the person was scored on here
 * and the account's own, since a document of a department outside the screen is never in view to be answered for.
 * Nothing with every department in view (scope null).
 */
export function outsideView(p: PersonScore, scope: readonly string[] | null): string[] {
  if (!scope) return [];
  return Array.from(new Set([...p.departments, ...keptTo(p.person)]))
    .filter((code) => !scope.includes(code))
    .sort();
}
