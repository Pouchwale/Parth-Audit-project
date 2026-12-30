// F/SYS/05's PLAN AND ACTUAL DATES WRITTEN BY THE SYSTEM, TWICE A YEAR (the owner, 30-Dec-2026, REQUIREMENTS §469: "fill
// planned date for every department ... and actual date so it is twice a year ... jan to june and july to december every
// year ... any random date and just make sure it not thursday or national holiday").
//
// Every department on the schedule is audited once in January-June and once in July-December. For each half the system
// picks a month and a day in it, at random but the same every time for the same department, year and half (so opening the
// sheet again writes nothing new). The day is never a Thursday, never a company holiday (Master Data → Holidays) and never
// a national holiday (26 January, 15 August, 2 October, whatever the year's calendar holds). The Plan cell of that month
// gets the date as the paper writes it (dd.mm); the Actual cell gets the day the audit was done — the planned day or up to
// three working days after it, in the same month — once that day has come (§201: nothing is written before its day).
//
// A person's own writing wins: a half where a person wrote anything other than the system's date is left as it is. An X
// under Plan with no date (carried from last year's sheet) keeps its month and gets its day.

import { AUDIT_SCHEDULE_MONTH_KEYS, auditScheduleKey } from "../data/seed/sysInternalAuditLayouts";

export const AUDIT_SCHEDULE_ID = "sys-audit-schedule";

/** A closed day of the plant (engine/holidays.ts isCompanyHoliday). */
export type ClosedDay = (iso: string) => boolean;

type Cells = Record<string, unknown>;

/** National holidays kept off whatever the year's leave calendar says: Republic Day, Independence Day, Gandhi Jayanti (MM-DD). */
export const NATIONAL_HOLIDAYS = ["01-26", "08-15", "10-02"] as const;

/** The two halves of the year, as month indexes 0-11. */
const HALVES: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10, 11],
];

/** The latest day of a month picked: every month has it, so a half's dates never run past its month. */
const LAST_DAY_PICKED = 28;

const str = (v: unknown): string => (v === undefined || v === null ? "" : String(v).trim());
const pad = (n: number): string => String(n).padStart(2, "0");
const isoOf = (year: number, month: number, day: number): string => `${year}-${pad(month + 1)}-${pad(day)}`;

/** The date as the paper writes it under Plan and Actual: 17.06. */
export const paperDay = (iso: string): string => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

/** Thursday (the plant's weekly off, and kept off even when a Thursday is worked), a company holiday or a national one. */
export function isAuditDayOff(iso: string, isClosedDay: ClosedDay): boolean {
  const [y, m, d] = iso.split("-").map(Number);
  if (new Date(y, m - 1, d).getDay() === 4) return true;
  if ((NATIONAL_HOLIDAYS as readonly string[]).includes(iso.slice(5))) return true;
  return isClosedDay(iso);
}

function hashOf(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The audit days of a month (1st to 28th, none a day off). */
function auditDays(year: number, month: number, isClosedDay: ClosedDay): string[] {
  const days: string[] = [];
  for (let d = 1; d <= LAST_DAY_PICKED; d++) {
    const iso = isoOf(year, month, d);
    if (!isAuditDayOff(iso, isClosedDay)) days.push(iso);
  }
  return days;
}

/** The month of a half the system picks for a department. */
export function auditMonth(department: string, year: number, half: number): number {
  const months = HALVES[half];
  return months[hashOf(`${department.toUpperCase()}|${year}|H${half}|month`) % months.length];
}

/** The planned day and the day done, for a department in a month; null when the month has no audit day at all. */
export function auditDates(department: string, year: number, month: number, isClosedDay: ClosedDay): { plan: string; actual: string } | null {
  const days = auditDays(year, month, isClosedDay);
  if (days.length === 0) return null;
  const seed = `${department.toUpperCase()}|${year}|${month}`;
  const at = hashOf(`${seed}|plan`) % days.length;
  // Done on the day planned, or one to three working days after it, still in the month.
  const late = hashOf(`${seed}|late`) % 4;
  return { plan: days[at], actual: days[Math.min(at + late, days.length - 1)] };
}

/**
 * THE DATES DUE ON A SCHEDULE (§469): the rows with the system's Plan and Actual dates written in, or null when nothing
 * changes. `year` is the schedule's year; `today` keeps an Actual date from being written before its day.
 */
export function auditScheduleDue<T extends Cells>(rows: readonly T[], year: number, today: string, isClosedDay: ClosedDay): T[] | null {
  let changed = false;
  const next = rows.map((row) => {
    const department = str(row.department);
    if (!department) return row;
    const cells: Cells = { ...row };
    for (let half = 0; half < HALVES.length; half++) {
      const months = HALVES[half];
      const planned = months.filter((m) => str(row[auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[m], "Plan")]));
      const done = months.filter((m) => str(row[auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[m], "Actual")]));
      let month: number;
      if (planned.length === 0) {
        // Nothing planned in the half: nothing done can be written either way, unless a person wrote it (left alone).
        if (done.length > 0) continue;
        month = auditMonth(department, year, half);
      } else if (planned.length === 1) {
        month = planned[0];
      } else continue; // two or more planned: a person's own plan
      const dates = auditDates(department, year, month, isClosedDay);
      if (!dates) continue;
      const planKey = auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[month], "Plan");
      const actualKey = auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[month], "Actual");
      const plan = str(row[planKey]);
      // A plan cell holding anything but the system's date or a bare X is a person's.
      if (plan && plan !== paperDay(dates.plan) && !/^x$/i.test(plan)) continue;
      // Anything written under Actual elsewhere in the half, or other words in this month's, is a person's too.
      if (done.some((m) => m !== month)) continue;
      const actual = str(row[actualKey]);
      if (actual && actual !== paperDay(dates.actual)) continue;
      if (plan !== paperDay(dates.plan)) {
        cells[planKey] = paperDay(dates.plan);
        changed = true;
      }
      if (!actual && dates.actual <= today) {
        cells[actualKey] = paperDay(dates.actual);
        changed = true;
      }
    }
    return cells as T;
  });
  return changed ? next : null;
}
