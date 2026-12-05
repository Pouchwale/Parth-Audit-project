import type { DocumentDefinition, RecordInstance } from "../types";
import { documentRepository } from "../data/repositories/documentRepository";
import { masterRepository } from "../data/repositories/masterRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { settingsRepository } from "../data/repositories/settingsRepository";
import { effectiveDueDatesInMonth } from "./holidays";
import { createDefaultData } from "./recordDefaults";
import { generateId } from "../utils/id";
import { compareISO, todayISO } from "../utils/date";
import { mayWriteRecordsOf } from "./departmentScope";
import { schedulePeriodOf } from "./frequencyEngine";
import { isRulerVerification } from "../data/seed/qcRulerVerificationLayouts";
import { rulerSlotsFor } from "./rulerSlots";
import { isPscSurvey, roundFormsFor } from "./pscSurveyRound";
import { hrMasterRepository } from "../data/repositories/hrMasterRepository";
import { readJSON } from "../data/storageAdapter";

/**
 * A SHEET FILLED THROUGH THE YEAR AND DUE AT ITS END (REQUIREMENTS §86, §164): F/HR/16,
 * the monthly cleaning record — twelve months on one page, due on 31 December as a
 * month sheet is due on its last day — and F/HR/09, the training plan calendar, April
 * to March, due on 31 March. Its record is filed from the first day of the twelve
 * months ending on its due date, so the months are written on as they come:
 * generating any month of that year files it (DocumentDefinition.yearLong). A yearly
 * format due on any other day is generated in its own month, as before.
 */
export const fillsThroughYear = (doc: DocumentDefinition): boolean => doc.schedule.type === "yearly" && doc.yearLong === true;

/** The year and month (0-11) a year-long sheet written on in `month` of `year` falls due: the twelve months end on the schedule's month. */
export function filingYear(doc: DocumentDefinition, year: number, month: number): { year: number; month: number } {
  const end = doc.schedule.type === "yearly" ? doc.schedule.month : 11;
  return { year: month <= end ? year : year + 1, month: end };
}

/** The first day of the twelve months a year-long sheet due on `dueDate` covers. */
export function filingStart(dueDate: string): string {
  const y = Number(dueDate.slice(0, 4));
  const m = Number(dueDate.slice(5, 7));
  return `${m === 12 ? y : y - 1}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`;
}

// AUTOMATIC RECORD GENERATION (section 28). Idempotent: safe to call every
// time the Calendar/Day View/Dashboard mounts for a given month — existing
// instances for a (document, date) are never duplicated or overwritten.
export function ensureRecordsGeneratedForMonth(
  year: number,
  month: number,
  opts: { documentIds?: string[]; isDemo?: boolean } = {}
): RecordInstance[] {
  const master = masterRepository.get();
  const docs = documentRepository
    // Unscoped on purpose: the plant's registers must be generated in full
    // whoever is logged in, or a department's records would simply never exist
    // (engine/departmentScope.ts).
    .getRecordableUnscoped()
    // ...but only the documents the signed-in person may fill (REQUIREMENTS §96): the server refuses a new record
    // below Write, and its morning job makes the plant's sheets for every document (engine/departmentScope.ts).
    .filter((d) => (!opts.documentIds || opts.documentIds.includes(d.id)) && (!!opts.isDemo || mayWriteRecordsOf(d.id)));
  const existing = recordRepository.periodKeys(!!opts.isDemo);
  // A RECORD DELETED STAYS DELETED (the owner, 5-Dec-2026, REQUIREMENTS §431: "when i am deleting any of the document from
  // the superadmin, it is not getting deleted"): a period whose record was deleted (Document Library -> Records deleted)
  // is not made again by the schedule. New record still starts it by hand.
  for (const d of readJSON<{ documentId?: string; periodKey?: string; isDemo?: boolean }[]>("deletions", [])) {
    if (d?.documentId && d.periodKey && !!d.isDemo === !!opts.isDemo) existing.add(`${d.documentId}|${d.periodKey}`);
  }
  // Demo data is isolated and explicitly opt-in (Demo Mode), so it has no
  // business having a launch-date floor — only real Live obligations do.
  // ensureLiveStartDate() is idempotent, so this is just a read after the
  // very first call anywhere in the app's lifetime (see data/bootstrap.ts).
  const liveStartDate = opts.isDemo ? null : settingsRepository.ensureLiveStartDate(todayISO());

  const created: RecordInstance[] = [];
  const now = new Date().toISOString();

  for (const doc of docs) {
    // Holiday-aware dates (engine/holidays.ts): the weekly off (Thursday),
    // the leave calendar's festival holidays and its adjustment (working)
    // days. `scheduled` is the date the schedule names and is what the
    // periodKey is built from, so a record is created once whether or not
    // its due date moved; `due` is the day it is actually expected.
    const filing = fillsThroughYear(doc) ? filingYear(doc, year, month) : { year, month };
    const dates = effectiveDueDatesInMonth(doc, filing.year, filing.month, master);
    for (const { scheduled, due, holiday } of dates) {
      // Never manufacture a Live obligation for a date before this system
      // went live on this browser — otherwise simply browsing the Calendar
      // back to, say, last year would silently backfill months of "overdue"
      // records for a period when the digital system didn't exist. Judged on
      // the date the record is actually due: a visit scheduled for the
      // Thursday before go-live but due on go-live Friday IS an obligation.
      if (liveStartDate && compareISO(due, liveStartDate) < 0) continue;
      // Nor for a date before the document's schedule took effect, when it was changed (scheduleSince, the owner,
      // 28-Oct-2026): the old schedule's sheets stand as they were, and the new one starts from that day.
      if (!opts.isDemo && doc.scheduleSince && compareISO(due, doc.scheduleSince) < 0) continue;
      // Daily Monitoring has its own on-paper "holiday" concept (a checkbox,
      // no checkpoints required — see recordDefaults.ts/validation.ts), so it
      // still gets a record shell on a closed day, just pre-flagged. Every
      // other DAILY register (the lamination log sheets) simply has no sheet
      // for a day the company's closed — there's nothing to submit/verify, so
      // nothing should ever show as pending or overdue for that date.
      // (Fortnightly/monthly/… obligations are never dropped — `due` has
      // already been moved to the next working day for them.)
      if (holiday && doc.kind !== "daily-pest-monitoring") continue;
      // F/QC/17: the year's twenty records, 01 to 20, each its ruler's (REQUIREMENTS §220, engine/rulerSlots.ts).
      if (isRulerVerification(doc.id)) {
        const period = schedulePeriodOf(doc, scheduled);
        if (period) created.push(...rulerSlotsFor(doc, period, !!opts.isDemo));
        continue;
      }
      // F/HR/20: the year's survey round, about 200 forms, each its person's from HR Master Data - made once, Live only
      // (REQUIREMENTS §266, engine/pscSurveyRound.ts).
      if (isPscSurvey(doc.id)) {
        const period = opts.isDemo ? null : schedulePeriodOf(doc, scheduled);
        if (period) created.push(...roundFormsFor(doc, period, hrMasterRepository.all()));
        continue;
      }
      if (existing.has(`${doc.id}|${periodKeyFor(doc, scheduled)}`)) continue;
      // A year-long sheet already on file for these twelve months - the 2026-27 training calendar, filed on 1 April
      // before the format fell due at the year's end (§164) - is the year's sheet: never a second one beside it.
      if (fillsThroughYear(doc) && recordRepository.queryUnscoped({ documentId: doc.id, isDemo: !!opts.isDemo }).some((r) => compareISO(r.dueDate, filingStart(scheduled)) >= 0 && compareISO(r.dueDate, due) <= 0)) continue;
      const rec: RecordInstance = {
        id: generateId("rec"),
        documentId: doc.id,
        periodKey: periodKeyFor(doc, scheduled),
        dueDate: due,
        status: "Due",
        isDemo: !!opts.isDemo,
        data: createDefaultData(doc, due, master),
        createdAt: now,
        updatedAt: now,
      };
      created.push(rec);
    }
  }

  if (created.length > 0) recordRepository.upsertMany(created);
  return created;
}

export function periodKeyFor(doc: DocumentDefinition, dueDateISO: string): string {
  return `${doc.id}:${dueDateISO}`;
}
