// THE INTERNAL AUDIT CHAIN: F/SYS/05 -> F/SYS/06 -> F/SYS/10 -> F/SYS/03 (REQUIREMENTS §480; the owner, 30-Dec-2026: "SYS 06,
// 03 and 010 is interconnected, and 05 also interconnected with all each other ... SY 06 and SY 010 should fill
// automatically").
//
// 1. F/SYS/05 -> F/SYS/06. Every audit day on the year's schedule (the Actual day of a department's planned month, §469) gets
//    its plan: one F/SYS/06 per audit day, made a week before it (PLAN_DAYS_AHEAD, moved back off a Thursday or a holiday),
//    numbered 01/2027, 02/2027 ... in the year. Each department audited that day is a line: Function, Audit Date, an Audit Time
//    the system picks between 9:00 am and 6:00 pm (the owner's answer, 30-Dec-2026), the auditor (never the department's own
//    auditee) and the auditee; the audit summary line names the department. Team leader: Kapila Barad (PSTL).
// 2. F/SYS/06 -> F/SYS/10. What the auditor writes under No. of Critical / Major / Minor NC makes the reports: a number makes
//    that many, clause numbers ("4.2.1, 4.7.6") one each with its clause; "Nil", "N.A." or 0 none. Each report comes with its
//    Report No. (Apr -27/03), date, auditor, department, NC type and a planned closing date; the finding, root cause and
//    actions stay the auditor's (the hygiene list, §478, writes them in one pick). Once every report of a cell has its CAR
//    Closed, the cell's Status says Closed; a count of Nil or N.A. has N.A. under Status.
// 3. F/SYS/10 -> F/SYS/03. A button on the report makes a Document Change Request from it (requestFromNc), its reason the NC.
//
// What was made is marked on the source (out of sight), so a plan or report a person deletes is never made again. Records
// already verified are not written on. Years before 2027 are left alone (the owner, 1-Jan-2027).

import type { LogSheetData, LogSheetRow, RecordInstance } from "../types";
import { documentRepository } from "../data/repositories/documentRepository";
import { masterRepository } from "../data/repositories/masterRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { getLogSheetLayout } from "../data/seed/logSheetLayouts";
import {
  AUDIT_SCHEDULE_DEPARTMENTS,
  AUDIT_SCHEDULE_MONTH_KEYS,
  AUDITOR_DEPARTMENTS,
  INTERNAL_AUDITORS,
  auditScheduleKey,
} from "../data/seed/sysInternalAuditLayouts";
import { AUDIT_SCHEDULE_ID, auditScheduleDue, isAuditDayOff, type ClosedDay } from "./auditScheduleDates";
import { scheduleYear } from "./auditScheduleFill";
import { mayWriteRecordsOf } from "./departmentScope";
import { isCompanyHoliday } from "./holidays";
import { createRecordForDocument } from "./recordCrud";
import { blankLogRow } from "./recordDefaults";
import { isEditableStatus, saveDraft } from "./recordLifecycle";
import { fieldLabels } from "./recordPatch";
import { timeRangeWords } from "./timeRange";
import { addDays, todayISO } from "../utils/date";

export const AUDIT_PLAN_ID = "sys-audit-plan";
export const AUDIT_NC_ID = "sys-audit-nc";
export const DOCUMENT_CHANGE_ID = "sys-document-change";
/** The four formats whose opening runs the chain. */
export const INTERNAL_AUDIT_CHAIN_DOCS: ReadonlySet<string> = new Set([AUDIT_SCHEDULE_ID, AUDIT_PLAN_ID, AUDIT_NC_ID, DOCUMENT_CHANGE_ID]);

/** The first year the chain makes plans for (the owner, 1-Jan-2027: "from 2027 on"); 2024-2026 are left as they are. */
export const CHAIN_FROM_YEAR = 2027;
/** A plan is made this many days before its audit. */
export const PLAN_DAYS_AHEAD = 7;
/** An NC report's planned closing date: this many days after the report. */
export const CLOSING_DAYS = 15;
export const TEAM_LEADER = "Kapila Barad";
export const CHAIN_NOTE = "Internal audit chain (REQUIREMENTS §480):";

/** WHO IS AUDITED for each department of the schedule (the 2025 plan: Kapila Barad for the PSQMS, Mr. Akash for site standards). */
export const AUDITEE_OF: Readonly<Record<string, string>> = {
  "SENIOR MANAGEMENT COMMITMENT": "Shail Patel",
  "HAZARD AND RISK MANAGEMENT": "Kapila Barad",
  "PRODUCT SAFETY & QUALITY MANAGEMENT SYSTEM": "Kapila Barad",
  "SITE STANDARDS": "Akash Patel",
  "PRODUCT & PROCESS CONTROL": "Akash Patel",
  PERSONNEL: "Vinay Bhojak",
};

// Out-of-sight marks: what the chain has made from a cell.
const planMadeKey = (month: string) => `_${month}PlanMade`;
const ncMadeKey = (kind: NcKind) => `_${kind}NcMade`;
/** On an F/SYS/10: the plan, line and cell it came from ("planId|rowId|kind|n"). */
export const FROM_PLAN = "_fromPlan";
/** On an F/SYS/10: the F/SYS/03 made from it. */
export const DOC_CHANGE_MADE = "_docChangeMade";

export type NcKind = "critical" | "major" | "minor";
const NC_KINDS: readonly NcKind[] = ["critical", "major", "minor"];

const str = (v: unknown): string => (v === undefined || v === null ? "" : String(v).trim());
const sameWords = (a: unknown, b: unknown) => str(a).toUpperCase() === str(b).toUpperCase();

function hashOf(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// ---------------------------------------------------------------------------------------------------------------------------
// 1. THE AUDIT DAYS ON F/SYS/05

export interface AuditDay {
  date: string;
  department: string;
  rowIndex: number;
  month: string;
}

/** A date as the schedule writes it under Actual ("17.06", "17.06.27", "17/06/2027") in its year; "" when it is not one. */
export function actualDateOf(words: unknown, year: number, monthIndex: number): string {
  const s = str(words);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\s*[./-]\s*(\d{1,2})(?:\s*[./-]\s*(\d{2,4}))?$/.exec(s);
  if (!m) return "";
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month !== monthIndex + 1 || day < 1 || day > 31) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const order = (department: string) => {
  const i = AUDIT_SCHEDULE_DEPARTMENTS.findIndex((d) => sameWords(d, department));
  return i < 0 ? 99 : i;
};

/** The audits a schedule holds up to `upTo` (its written Actual days, and those the system would write by then, §469). */
export function auditDaysOfSchedule(rows: readonly LogSheetRow[], year: number, upTo: string, isClosedDay: ClosedDay): AuditDay[] {
  const cells = auditScheduleDue(rows as LogSheetRow[], year, upTo, isClosedDay) ?? rows;
  const out: AuditDay[] = [];
  cells.forEach((row, rowIndex) => {
    const department = str(row.department);
    if (!department) return;
    AUDIT_SCHEDULE_MONTH_KEYS.forEach((month, m) => {
      const date = actualDateOf(row[auditScheduleKey(month, "Actual")], year, m);
      if (date && date <= upTo) out.push({ date, department, rowIndex, month });
    });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date) || order(a.department) - order(b.department));
}

/** The plan's date: a week before the audit, moved back off a Thursday or a holiday. */
export function planDateFor(auditDate: string, isClosedDay: ClosedDay): string {
  let d = addDays(auditDate, -PLAN_DAYS_AHEAD);
  for (let i = 0; i < 14 && isAuditDayOff(d, isClosedDay); i++) d = addDays(d, -1);
  return d;
}

/** The auditee of a department: the person known for it, else none. */
export const auditeeFor = (department: string): string => AUDITEE_OF[Object.keys(AUDITEE_OF).find((d) => sameWords(d, department)) ?? ""] ?? "";

/** The auditor of a department on a day: one of the four, never the department's own auditee (the same every time). */
export function auditorFor(date: string, department: string): string {
  const auditee = auditeeFor(department);
  const choices = INTERNAL_AUDITORS.filter((n) => n !== auditee);
  return choices[hashOf(`${date}|${department.toUpperCase()}|auditor`) % choices.length];
}

/**
 * THE AUDIT TIMES OF A DAY (the owner, 30-Dec-2026: "random from 9:00 am to 6:00 pm"): each department 2 to 3 hours, the
 * first starting between 9:00 am and 3:00 pm on the half hour, the next after a half-hour break, none ending after 6:00 pm.
 */
export function auditTimesFor(date: string, departments: readonly string[]): string[] {
  const OPEN = 9 * 60;
  const CLOSE = 18 * 60;
  const times: string[] = [];
  let earliest = OPEN;
  departments.forEach((department, k) => {
    const h = hashOf(`${date}|${department.toUpperCase()}|time`);
    const length = [120, 150, 180][h % 3];
    const latestStart = Math.max(earliest, CLOSE - length);
    const span = k === 0 ? Math.floor((15 * 60 - OPEN) / 30) + 1 : 3;
    const begin = Math.min(earliest + 30 * ((h >>> 3) % span), latestStart);
    const end = Math.min(begin + length, CLOSE);
    times.push(timeRangeWords(hhmm(begin), hhmm(end)));
    earliest = end + 30;
  });
  return times;
}

/** The plan of one audit day: the header and the lines, before it is a record. */
export function planFor(date: string, departments: readonly string[], srNo: string, planDate: string): { header: Record<string, string>; lines: Record<string, string>[] } {
  const times = auditTimesFor(date, departments);
  const lines = departments.map((department, k) => ({
    function: department,
    auditDate: date,
    auditTime: times[k],
    auditors: auditorFor(date, department),
    auditee: auditeeFor(department),
    acknowledge: "",
    summaryName: department,
  }));
  const team: string[] = [];
  for (const name of [...lines.map((l) => l.auditors), TEAM_LEADER, "Shashank Sheth"]) if (name && !team.includes(name) && team.length < 2) team.push(name);
  const header: Record<string, string> = { auditSrNo: srNo, date: planDate, auditTeamLeader: TEAM_LEADER };
  team.forEach((name, i) => {
    header[`auditor${i + 1}Name`] = name;
    header[`auditor${i + 1}Department`] = AUDITOR_DEPARTMENTS[name] ?? "";
  });
  return { header, lines };
}

// ---------------------------------------------------------------------------------------------------------------------------
// 2. THE NCs A PLAN'S SUMMARY COUNTS

/** What one No. of NC cell asks for: a report per item, each with its clause where the cell names clauses. */
export function ncItemsOf(words: unknown): { clause: string }[] {
  const s = str(words);
  if (!s || /^(nil|n\.?\s*a\.?|none|no|-+|0+)$/i.test(s)) return [];
  if (/^\d{1,2}$/.test(s)) return Array.from({ length: Math.min(Number(s), 20) }, () => ({ clause: "" }));
  return s
    .split(/\s*(?:,|;|\n|&|\band\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((clause) => ({ clause }));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A report's number as the paper writes it: "Apr -27/03" (the month, the year, the year's serial). */
export function ncReportNo(date: string, serial: number): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} -${date.slice(2, 4)}/${String(serial).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------------------------------------------------------
// THE RECORDS

const live = (docId: string) =>
  (recordRepository.queryUnscoped({ documentId: docId, isDemo: false }) as RecordInstance<LogSheetData>[]).filter((r) => r.status !== "Rejected");

/** Written out of sight (no line in the history: nothing on the sheet changed), on any status. */
function remember(record: RecordInstance<LogSheetData>, data: LogSheetData): RecordInstance<LogSheetData> {
  return recordRepository.upsert({ ...record, data, updatedAt: new Date().toISOString() } as RecordInstance) as RecordInstance<LogSheetData>;
}

function start(docId: string, dateISO: string): RecordInstance<LogSheetData> | null {
  const doc = documentRepository.getByIdUnscoped(docId);
  if (!doc) return null;
  const { record, existed } = createRecordForDocument(doc, { dateISO, isDemo: false });
  return existed ? null : (record as RecordInstance<LogSheetData>);
}

const labels = (docId: string) => {
  const doc = documentRepository.getByIdUnscoped(docId);
  return doc ? fieldLabels(doc.kind, doc.id) : {};
};

function nextSrNo(year: number): string {
  let n = 0;
  for (const r of live(AUDIT_PLAN_ID)) {
    const m = /^(\d{1,3})\s*\/\s*(\d{4})$/.exec(str(r.data?.header?.auditSrNo));
    if (m && Number(m[2]) === year) n = Math.max(n, Number(m[1]));
  }
  return `${String(n + 1).padStart(2, "0")}/${year}`;
}

function nextReportSerial(year: string): number {
  let n = 0;
  for (const r of live(AUDIT_NC_ID)) {
    const h = r.data?.header ?? {};
    if (str(h.reportDate).slice(0, 4) !== year && r.dueDate.slice(0, 4) !== year) continue;
    const m = /\/\s*(\d{1,3})\s*$/.exec(str(h.reportNo));
    n = Math.max(n, m ? Number(m[1]) : 0);
  }
  return n + 1;
}

export interface AuditChainOutcome {
  plans: string[];
  reports: string[];
  updated: string[];
}

/** F/SYS/05 -> F/SYS/06: the plans due by today. */
function plansFromSchedules(today: string, out: AuditChainOutcome): void {
  if (!mayWriteRecordsOf(AUDIT_PLAN_ID)) return;
  const master = masterRepository.get();
  const closed: ClosedDay = (d) => isCompanyHoliday(d, master);
  const layout = getLogSheetLayout(AUDIT_PLAN_ID);
  if (!layout) return;
  for (const schedule of live(AUDIT_SCHEDULE_ID)) {
    const rows = schedule.data?.rows;
    if (!Array.isArray(rows)) continue;
    const year = scheduleYear(schedule);
    if (year < CHAIN_FROM_YEAR) continue;
    // A plan already on file for the department and day counts as made even where the mark on the schedule was lost (a
    // sheet saved from a page opened before the mark was written, §491): one audit day, one plan.
    const planned = new Set(
      live(AUDIT_PLAN_ID).flatMap((p) => (p.data?.rows ?? []).map((r) => `${str(r.auditDate)}|${str(r.function).toUpperCase()}`))
    );
    const days = auditDaysOfSchedule(rows, year, addDays(today, PLAN_DAYS_AHEAD + 14), closed).filter(
      (a) =>
        !str(rows[a.rowIndex]?.[planMadeKey(a.month)]) &&
        !planned.has(`${a.date}|${a.department.toUpperCase()}`) &&
        planDateFor(a.date, closed) <= today
    );
    if (!days.length) continue;
    const marks: Record<number, Record<string, string>> = {};
    const byDate = new Map<string, AuditDay[]>();
    for (const a of days) byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);
    for (const [date, audits] of byDate) {
      const planDate = planDateFor(date, closed);
      const plan = planFor(date, audits.map((a) => a.department), nextSrNo(Number(date.slice(0, 4))), planDate);
      const started = start(AUDIT_PLAN_ID, planDate);
      if (!started) continue;
      const lines = plan.lines.map((l) => ({ ...blankLogRow(layout), ...l }));
      while (lines.length < 2) lines.push(blankLogRow(layout));
      const data: LogSheetData = { ...started.data, header: { ...(started.data?.header ?? {}), ...plan.header }, rows: lines };
      const saved = saveDraft(started, data, "DCRS", {
        action: "edited",
        note: `${CHAIN_NOTE} From F/SYS/05 (${year}): ${audits.map((a) => a.department).join(", ")} audited on ${date}.`,
        labels: labels(AUDIT_PLAN_ID),
      });
      out.plans.push(saved.id);
      for (const a of audits) marks[a.rowIndex] = { ...(marks[a.rowIndex] ?? {}), [planMadeKey(a.month)]: saved.id };
    }
    if (Object.keys(marks).length) {
      const fresh = recordRepository.getById(schedule.id) as RecordInstance<LogSheetData>;
      remember(fresh, { ...fresh.data, rows: fresh.data.rows.map((r, i) => (marks[i] ? { ...r, ...marks[i] } : r)) });
    }
  }
}

const pickMarks = (row: LogSheetRow | undefined): Record<string, string | number | null> =>
  Object.fromEntries(Object.entries(row ?? {}).filter(([k]) => /^_(critical|major|minor)NcMade$/.test(k))) as Record<string, string | number | null>;

/** F/SYS/06 -> F/SYS/10: the reports its summary asks for, and the summary's Status from them. */
function reportsFromPlans(today: string, out: AuditChainOutcome): void {
  const mayReport = mayWriteRecordsOf(AUDIT_NC_ID);
  const reports = live(AUDIT_NC_ID);
  for (const plan of live(AUDIT_PLAN_ID)) {
    const rows = plan.data?.rows;
    if (!Array.isArray(rows)) continue;
    const planDate = str(plan.data?.header?.date) || plan.dueDate;
    // The year that counts is the audit's: the plan of a 6-January audit is dated the week before, in December (§491).
    const auditYear = Math.max(Number(planDate.slice(0, 4)), ...rows.map((r) => Number(str(r.auditDate).slice(0, 4)) || 0));
    if (auditYear < CHAIN_FROM_YEAR) continue;
    let marked = rows;
    let shown = rows;
    rows.forEach((row, ri) => {
      const department = str(row.summaryName) || str(row.function);
      if (!department) return;
      const date = str(row.auditDate) || planDate;
      for (const kind of NC_KINDS) {
        const items = ncItemsOf(row[`${kind}Nc`]);
        const made = Number(str(row[ncMadeKey(kind)])) || 0;
        const ref = `${plan.id}|${row.id}|${kind}|`;
        if (mayReport && items.length > made && date <= today) {
          for (let k = made; k < items.length; k++) {
            const started = start(AUDIT_NC_ID, date);
            if (!started) break;
            const header = {
              ...(started.data?.header ?? {}),
              reportNo: ncReportNo(date, nextReportSerial(date.slice(0, 4))),
              reportDate: date,
              auditorName: str(row.auditors).split(/\s*[/,]\s*/)[0] ?? "",
              deptAreaFunction: department,
              ncType: "Non-Conformance",
              clauseNo: items[k].clause,
              plannedClosingDate: addDays(date, CLOSING_DAYS),
            };
            const drafted = saveDraft(started, { ...started.data, header }, "DCRS", {
              action: "edited",
              note: `${CHAIN_NOTE} From F/SYS/06 ${str(plan.data?.header?.auditSrNo)}: ${kind} NC ${k + 1} of ${items.length}, ${department}.`,
              labels: labels(AUDIT_NC_ID),
            });
            // Where it came from, out of sight (never a line in its history).
            const saved = remember(drafted, { ...drafted.data, header: { ...drafted.data.header, [FROM_PLAN]: `${ref}${k + 1}` } });
            reports.push(saved);
            out.reports.push(saved.id);
            marked = marked.map((r, i) => (i === ri ? { ...r, [ncMadeKey(kind)]: String(k + 1) } : r));
          }
        }
        // The Status beside the count, written only where it is empty.
        const statusKey = `${kind}Status`;
        if (str(row[statusKey])) continue;
        let status = "";
        if (/^(nil|n\.?\s*a\.?|0+)$/i.test(str(row[`${kind}Nc`]))) status = "N.A.";
        else if (items.length) {
          const own = reports.filter((r) => str(r.data?.header?.[FROM_PLAN]).startsWith(ref));
          if (own.length >= items.length && own.every((r) => sameWords(r.data?.header?.carStatus, "Closed"))) status = "Closed";
        }
        if (status) shown = shown.map((r, i) => (i === ri ? { ...r, [statusKey]: status } : r));
      }
    });
    if (marked !== rows) {
      const fresh = recordRepository.getById(plan.id) as RecordInstance<LogSheetData>;
      remember(fresh, { ...fresh.data, rows: fresh.data.rows.map((r, i) => ({ ...r, ...pickMarks(marked[i]) })) });
    }
    if (shown !== rows && isEditableStatus(plan.status) && !plan.filedFromPaper) {
      const fresh = recordRepository.getById(plan.id) as RecordInstance<LogSheetData>;
      const next = fresh.data.rows.map((r, i) => {
        const add: Record<string, string | number | null> = {};
        for (const kind of NC_KINDS) if (!str(r[`${kind}Status`]) && str(shown[i]?.[`${kind}Status`])) add[`${kind}Status`] = shown[i][`${kind}Status`];
        return { ...r, ...add };
      });
      saveDraft(fresh, { ...fresh.data, rows: next }, "DCRS", { action: "edited", note: `${CHAIN_NOTE} Status from the NC reports (F/SYS/10).`, labels: labels(AUDIT_PLAN_ID) });
      out.updated.push(plan.id);
    }
  }
}

/** The chain, run when a person opens one of the four formats or its list (Live records only). */
export function syncInternalAuditChain(today = todayISO()): AuditChainOutcome {
  const out: AuditChainOutcome = { plans: [], reports: [], updated: [] };
  plansFromSchedules(today, out);
  reportsFromPlans(today, out);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------
// 3. F/SYS/10 -> F/SYS/03

/** The Document Change Request an NC report asks for: what the form says, from the report. */
export function changeRequestFromNc(nc: Readonly<Record<string, unknown>>): Record<string, string> {
  const parts = [
    `Internal audit NC ${str(nc.reportNo)}${str(nc.reportDate) ? ` of ${str(nc.reportDate).split("-").reverse().join(".")}` : ""}`,
    str(nc.deptAreaFunction) && `(${str(nc.deptAreaFunction)})`,
    str(nc.clauseNo) && `clause ${str(nc.clauseNo)}`,
  ].filter(Boolean);
  const lines = [`${parts.join(", ")}.`];
  if (str(nc.ncFindingStatement)) lines.push(`NC: ${str(nc.ncFindingStatement)}`);
  if (str(nc.correctiveAction)) lines.push(`Corrective action: ${str(nc.correctiveAction)}`);
  return {
    requestType: "Existing Document Change",
    requestSource: "Audit Observation",
    reasonForChange: lines.join("\n"),
    requestedByName: str(nc.auditorName),
  };
}

/** Makes (or finds) the F/SYS/03 of an NC report; returns its id, or null when it cannot be made. */
export function requestFromNc(ncId: string, today = todayISO()): string | null {
  const nc = recordRepository.getById(ncId) as RecordInstance<LogSheetData> | undefined;
  if (!nc || nc.documentId !== AUDIT_NC_ID || !mayWriteRecordsOf(DOCUMENT_CHANGE_ID)) return null;
  const made = str(nc.data?.header?.[DOC_CHANGE_MADE]);
  if (made && recordRepository.getById(made)) return made;
  const started = start(DOCUMENT_CHANGE_ID, today);
  if (!started) return null;
  const header = { ...(started.data?.header ?? {}), ...changeRequestFromNc(nc.data?.header ?? {}) };
  const saved = saveDraft(started, { ...started.data, header }, "DCRS", {
    action: "edited",
    note: `${CHAIN_NOTE} From F/SYS/10 ${str(nc.data?.header?.reportNo)}.`,
    labels: labels(DOCUMENT_CHANGE_ID),
  });
  remember(nc, { ...nc.data, header: { ...nc.data.header, [DOC_CHANGE_MADE]: saved.id } });
  return saved.id;
}
