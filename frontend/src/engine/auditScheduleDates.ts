// F/SYS/05's PLAN AND ACTUAL DATES WRITTEN BY THE SYSTEM, TWICE A YEAR (the owner, 30-Dec-2026, REQUIREMENTS §469: "fill
// planned date for every department ... and actual date so it is twice a year ... jan to june and july to december every
// year ... any random date and just make sure it not thursday or national holiday").
//
// Every department on the schedule is audited once in January-June and once in July-December. For each half the system
// picks a month and a day in it, at random but the same every time for the same department, year and half (so opening the
// sheet again writes nothing new). The Plan cell of that month gets an X, as the paper marks a planned month (the owner,
// 30-Dec-2026: "in planned date ... X will come"); the Actual cell of the same month gets the day the audit was done, as
// the paper writes it (dd.mm), once that day has come (§201: nothing is written before its day). The day is never a
// Thursday, never a company holiday (Master Data → Holidays) and never a national holiday (26 January, 15 August,
// 2 October, whatever the year's calendar holds).
//
// The X is put by the system and by people alike: an X a person puts in a month (one in the half) is that half's plan,
// and its Actual date is written in that month. A person's own writing wins: a half with two X's, a date or words under
// Plan, or another date under Actual is left as it is.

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

/** The first year whose departments each get a month of their own in each half (§491); 2024-2026 keep their months. */
export const OWN_MONTH_FROM_YEAR = 2027;

/** A seeded order of a half's months for a year: the months handed out to departments, in turn. */
function shuffledMonths(year: number, half: number): number[] {
  return [...HALVES[half]].sort((a, b) => hashOf(`${year}|H${half}|${a}|order`) - hashOf(`${year}|H${half}|${b}|order`) || a - b);
}

/**
 * EACH DEPARTMENT ITS OWN MONTH (REQUIREMENTS §491; the owner, 1-Jan-2027: "make sure every department has unique date
 * and month"). For one half of a year, the month each row's department is planned in, by row index. Six departments and
 * six months: no two share one, so no two share a date either. A month a person planned (an X with its Actual written, or
 * an X the system would not have put) stays where it is and is nobody else's. An X the system put earlier and whose audit
 * is not done yet (no Actual in the half) keeps its month when no one else holds it, and moves to a free month when two
 * departments share one. A line of a seventh department, when there is one, takes the month the system gives it alone.
 * Rows left out of the map (a person's two X's, or an Actual with no X) are a person's plan and are not written on.
 */
export function halfMonths(rows: readonly Cells[], year: number, half: number): Map<number, { month: number; moveFrom?: number }> {
  const months = HALVES[half];
  const out = new Map<number, { month: number; moveFrom?: number }>();
  const taken = new Set<number>();
  const waiting: { index: number; department: string; current?: number }[] = [];
  rows.forEach((row, index) => {
    const department = str(row.department);
    if (!department) return;
    const planned = months.filter((m) => str(row[auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[m], "Plan")]));
    const done = months.filter((m) => str(row[auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[m], "Actual")]));
    if (planned.length > 1 || (planned.length === 0 && done.length > 0)) return;
    if (planned.length === 0) {
      waiting.push({ index, department });
      return;
    }
    const month = planned[0];
    const mark = str(row[auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[month], "Plan")]);
    const systems = /^x$/i.test(mark) && done.length === 0 && (month === auditMonth(department, year, half) || month === auditMonth(department, year - 1, half));
    if (!systems) {
      out.set(index, { month });
      taken.add(month);
    } else waiting.push({ index, department, current: month });
  });
  // The system's own X's keep their month when it is free, first come first kept.
  const moving: typeof waiting = [];
  for (const w of waiting) {
    if (w.current !== undefined && !taken.has(w.current)) {
      out.set(w.index, { month: w.current });
      taken.add(w.current);
    } else moving.push(w);
  }
  const free = shuffledMonths(year, half).filter((m) => !taken.has(m));
  for (const w of moving) {
    const month = free.shift() ?? auditMonth(w.department, year, half);
    out.set(w.index, w.current !== undefined && w.current !== month ? { month, moveFrom: w.current } : { month });
  }
  return out;
}

/** The mark the paper puts under Plan in the month planned. */
export const PLAN_MARK = "X";

/** The day a department's audit is done in a month (the same every time); null when the month has no audit day at all. */
export function auditDay(department: string, year: number, month: number, isClosedDay: ClosedDay): string | null {
  const days = auditDays(year, month, isClosedDay);
  if (days.length === 0) return null;
  return days[hashOf(`${department.toUpperCase()}|${year}|${month}|day`) % days.length];
}

/**
 * THE DATES DUE ON A SCHEDULE (§469): the rows with the system's Plan and Actual dates written in, or null when nothing
 * changes. `year` is the schedule's year; `today` keeps an Actual date from being written before its day.
 */
export function auditScheduleDue<T extends Cells>(rows: readonly T[], year: number, today: string, isClosedDay: ClosedDay): T[] | null {
  let changed = false;
  const own = year >= OWN_MONTH_FROM_YEAR ? HALVES.map((_, half) => halfMonths(rows, year, half)) : null;
  const next = rows.map((row, rowIndex) => {
    const department = str(row.department);
    if (!department) return row;
    const cells: Cells = { ...row };
    for (let half = 0; half < HALVES.length; half++) {
      const months = HALVES[half];
      if (own) {
        const pick = own[half].get(rowIndex);
        if (!pick) continue;
        const day = auditDay(department, year, pick.month, isClosedDay);
        if (!day) continue;
        const planKey = auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[pick.month], "Plan");
        const actualKey = auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[pick.month], "Actual");
        if (pick.moveFrom !== undefined) {
          cells[auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[pick.moveFrom], "Plan")] = "";
          changed = true;
        }
        const plan = str(cells[planKey]);
        if (plan && !/^x$/i.test(plan)) continue;
        if (str(cells[actualKey])) continue;
        if (!plan) {
          cells[planKey] = PLAN_MARK;
          changed = true;
        }
        if (day <= today) {
          cells[actualKey] = paperDay(day);
          changed = true;
        }
        continue;
      }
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
      const day = auditDay(department, year, month, isClosedDay);
      if (!day) continue;
      const planKey = auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[month], "Plan");
      const actualKey = auditScheduleKey(AUDIT_SCHEDULE_MONTH_KEYS[month], "Actual");
      const plan = str(row[planKey]);
      // A plan cell holding anything but an X (a date, words) is a person's.
      if (plan && !/^x$/i.test(plan)) continue;
      // Anything written under Actual elsewhere in the half, or other words in this month's, is a person's too.
      if (done.some((m) => m !== month)) continue;
      const actual = str(row[actualKey]);
      if (actual) continue; // done and written (by the system or a person)
      if (!plan) {
        cells[planKey] = PLAN_MARK;
        changed = true;
      }
      if (day <= today) {
        cells[actualKey] = paperDay(day);
        changed = true;
      }
    }
    return cells as T;
  });
  return changed ? next : null;
}
