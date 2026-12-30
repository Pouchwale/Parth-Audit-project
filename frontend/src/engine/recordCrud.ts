import type { DocumentDefinition, LogSheetData, RecordInstance } from "../types";
import { recordRepository } from "../data/repositories/recordRepository";
import { documentRepository } from "../data/repositories/documentRepository";
import { masterRepository } from "../data/repositories/masterRepository";
import { blankLogRow, createDefaultData } from "./recordDefaults";
import { carriedFrom, hasWriting, previousWrittenRecord } from "./carryForward";
import { withComputedCells } from "./computedCells";
import { startRegisterFromMaster, supplierLinkFor } from "./purchaseMasterLinks";
import { getLogSheetLayout } from "../data/seed/logSheetLayouts";
import { isRulerVerification } from "../data/seed/qcRulerVerificationLayouts";
import { schedulePeriodOf, type SchedulePeriod } from "./frequencyEngine";
import { nextRulerRecord, rulerRecordShown } from "./rulerSlots";
import { isPscSurvey } from "./pscSurveyRound";
import { workingDueDate } from "./holidays";
import { periodKeyFor } from "./recordGenerator";
import { historyOf, logRecordStarted } from "./recordHistory";
import { readJSON, writeJSON } from "../data/storageAdapter";
import { generateId } from "../utils/id";
import { compareISO, todayISO } from "../utils/date";
import { logActivity } from "../utils/activityLog";
import { recordLabel } from "./recordHistory";
import { HR05_DOC, hr05SpareLinesOff } from "./hr05SpareLines";
import { DOCUMENT_CHANGE_ID, newRequestHeader } from "./documentChange";

// CREATE and DELETE for every document, by hand or by asking the assistant —
// the two ends of the record's life that the app used to leave to the schedule
// (the department's request, 12-Sep-2026: "make all documents this CRUD
// operation ... and whatever user can do manually that can do with ai
// assistant also"). Read and Update already run through the record pages and
// engine/recordPatch.ts.
//
// CREATE: a record for any document, on any date, with the same starting data
// the generator would have given it — so a one-off F/HR/17 for a date the
// schedule never produced reads exactly like a scheduled one. A record already
// covering that period is returned instead of a duplicate: two sheets for one
// day is precisely what a controlled register must not have.
//
// DELETE: a record can now be deleted whatever its status — but a deletion is
// itself recorded. A verified record is part of the audit trail, so removing it
// silently would leave a hole an auditor cannot explain; instead the id, the
// document, the period, the status it was in, who removed it, when, and the
// reason they gave are kept in a deletions log that survives the record
// (Document Library → "Records deleted"). Nothing else about it is kept.

export interface DeletionEntry {
  id: string;
  recordId: string;
  documentId: string;
  documentName: string;
  dueDate: string;
  status: string;
  isDemo: boolean;
  deletedBy: string;
  deletedAt: string;
  reason: string;
  /** How many history entries the record carried when it was removed. */
  historyEntries: number;
  /** The record's period key: F/QC/17's numbered place ("…#07") is never made again once deleted (REQUIREMENTS §245). */
  periodKey?: string;
  /** F/HR/05: whose form it was, so the round for Supervisor and above does not make it again (REQUIREMENTS §303). */
  person?: string;
}

const DELETIONS_KEY = "deletions";
// (2000: the log is also what keeps a deleted period from being made again, §431)
const MAX_DELETIONS_KEPT = 2000;

export function deletionLog(isDemo?: boolean): DeletionEntry[] {
  const all = readJSON<DeletionEntry[]>(DELETIONS_KEY, []);
  return isDemo === undefined ? all : all.filter((d) => d.isDemo === isDemo);
}

// ONE SHEET FOR EACH PERIOD OF THE SCHEDULE (REQUIREMENTS §93; the audit of
// 7-Oct-2026, H-7). A weekly, fortnightly, monthly, quarterly or yearly
// document has one sheet for its week, fortnight, month, quarter or year
// (engine/frequencyEngine.ts schedulePeriodOf). "New record", "Start this
// record", the Library's New, Search's New, Mitra and the phone all start a
// record through createRecordForDocument below, and each opens the sheet of the
// period the day falls in when there is one: never a second sheet for a period
// that already has one, which is what used to happen on every day of the month
// but the sheet's own due date.
//
// THE TRAINING RECORD IS ONE PER TRAINING HELD. It is scheduled yearly (the
// annual programme in December), but its own page starts a record for every
// training and technician certificate (pages/TrainingPage.tsx), so New treats
// it the way that page does: a record for the day asked, as before.
const ONE_PER_OCCURRENCE = new Set(["training-record"]);

/** The period of the schedule a record is filed under, for the documents that have one. */
function periodFor(doc: DocumentDefinition, dateISO: string): SchedulePeriod | null {
  return ONE_PER_OCCURRENCE.has(doc.kind) ? null : schedulePeriodOf(doc, dateISO);
}

/**
 * The date a record was filed for: the date its period key names — the
 * schedule's own date, kept when a closed day moved the record's due date —
 * else its due date.
 */
function filedFor(record: RecordInstance): string {
  const named = /^(?:[^:]*:)?(\d{4}-\d{2}-\d{2})/.exec(record.periodKey ?? "");
  return named ? named[1] : record.dueDate;
}

/**
 * The record already covering `dateISO` for this document, the one New opens
 * instead of starting another: for a daily document the day's own sheet; for a
 * weekly, fortnightly, monthly, quarterly or yearly one the sheet of the period
 * the day falls in (the schedule's own sheet first, else the one worked on
 * last); for an as-required one none, since those are started as often as
 * things happen.
 */
export function recordCoveringDate(doc: DocumentDefinition, dateISO: string, isDemo: boolean): RecordInstance | undefined {
  // F/HR/20 is one form per employee: its yearly round is made in January, and New starts another form every time it is
  // pressed - a person the round did not take - as an as-required document does (REQUIREMENTS §266).
  if (doc.schedule.type === "as-required" || isPscSurvey(doc.id)) return undefined;
  // F/QC/17: twenty records a year, the first not filled shown (REQUIREMENTS §220, engine/rulerSlots.ts).
  if (isRulerVerification(doc.id)) return rulerRecordShown(doc, dateISO, isDemo);
  const records = recordRepository.query({ documentId: doc.id, isDemo }) as RecordInstance[];
  const period = periodFor(doc, dateISO);
  if (!period) {
    const periodKey = periodKeyFor(doc, dateISO);
    return records.find((r) => r.periodKey === periodKey || r.dueDate === dateISO);
  }
  const ownKey = periodKeyFor(doc, period.scheduled);
  // F/QC/17 became yearly on 30-10-26 (scheduleSince): a sheet started while it was "as required" is no year's sheet, so
  // New record starts the year's own sheet beside it, as the owner found it must (31-Oct-2026: New record opened the
  // verified 17-10-26 sheet, never a new one). Every other document counts every sheet, as before.
  const sinceOnly = isRulerVerification(doc.id) && doc.scheduleSince ? doc.scheduleSince : null;
  const inPeriod = records.filter((r) => {
    if (sinceOnly && compareISO(String(r.createdAt ?? "").slice(0, 10), sinceOnly) < 0) return false;
    // A record started while the document was "as required" (its key "<doc>:<date>:<p…>") is no period's sheet once a
    // frequency is set (REQUIREMENTS §208): New starts the period's own, dated by the frequency, beside it.
    if (/^[^:]*:\d{4}-\d{2}-\d{2}:/.test(r.periodKey ?? "")) return false;
    const filed = filedFor(r);
    return compareISO(filed, period.from) >= 0 && compareISO(filed, period.to) <= 0;
  });
  return inPeriod.find((r) => r.periodKey === ownKey) ?? inPeriod.slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))[0];
}

/**
 * What a record starts with: the blank form (engine/recordDefaults.ts) — or, on a sheet written as the last one
 * was (LogSheetLayout.carryForwardAll, REQUIREMENTS §117: QC's calibration and verification records), the
 * document's previous sheet's entries over it, dated this day, its worked-out cells worked out again.
 */
export function startingData(doc: DocumentDefinition, dueDate: string, isDemo: boolean): unknown {
  const blank = createDefaultData(doc, dueDate, masterRepository.get());
  // F/SYS/03 starts numbered and dated, with who approves (REQUIREMENTS §479).
  if (doc.id === DOCUMENT_CHANGE_ID) return { ...(blank as LogSheetData), header: { ...(blank as LogSheetData).header, ...newRequestHeader(dueDate, isDemo) } };
  const layout = doc.kind === "log-sheet" ? getLogSheetLayout(doc.id) : undefined;
  // The Purchase registers start as Purchase Master Data's list (REQUIREMENTS §190): F/PUR/03 every supplier, F/PUR/05 the
  // material suppliers, F/PUR/06 the service providers - their worked-out cells worked out.
  if (layout && !layout.carryForwardAll) {
    const fromMaster = startRegisterFromMaster(doc.id, blank as LogSheetData, () => blankLogRow(layout));
    return fromMaster === blank ? blank : withComputedCells(doc.id, fromMaster);
  }
  if (!layout?.carryForwardAll) return blank;
  const previous = previousWrittenRecord(doc.id, dueDate, isDemo, layout, blank as LogSheetData);
  if (!previous) return blank;
  return withComputedCells(doc.id, carriedFrom(layout, previous.data, blank as LogSheetData, dueDate));
}

/** Starts a record for this document and date — or returns the one already covering it. */
export function createRecordForDocument(
  doc: DocumentDefinition,
  opts: { dateISO?: string; isDemo?: boolean; ownRecord?: boolean } = {}
): { record: RecordInstance; existed: boolean } {
  const asked = opts.dateISO ?? todayISO();
  const isDemo = !!opts.isDemo;
  // Only a SCHEDULED document has one sheet per period. An as-required one —
  // a complaint, an inspection report, an acknowledgement — can be started as
  // often as things happen, two on one day included; returning the morning's
  // complaint for the afternoon's would file the second under the first.
  // ownRecord: one person's own form of a scheduled format (F/HR/11 for each of a designation, REQUIREMENTS §443) - a record
  // of its own beside the period's sheet, as an as-required one is.
  const asRequired = !!opts.ownRecord || doc.schedule.type === "as-required" || isPscSurvey(doc.id);
  // F/QC/17: the first of the year's twenty not filled, else the next number (REQUIREMENTS §220, engine/rulerSlots.ts).
  const ruler = opts.ownRecord ? null : nextRulerRecord(doc, asked, isDemo);
  if (ruler) {
    if (!ruler.existed) logRecordStarted(ruler.record);
    return ruler;
  }
  const already = opts.ownRecord ? null : recordCoveringDate(doc, asked, isDemo);
  if (already) return { record: startedIfUntouched(doc, already), existed: true };
  // A period with no sheet yet (its date came before the system went live, or
  // its month has not been made yet): the sheet started now is the period's
  // own, under the schedule's key, so the schedule never makes a second one
  // beside it. DATED BY THE FREQUENCY (REQUIREMENTS §208; the owner, 15-Nov-2026, of F/QC/17 set to every 24 September
  // and its sheet listed under 31-10-2026: "once user set frequency it will appear according to that way on the
  // screen"): the period's own day - every Tuesday's sheet on its Tuesday - moved off a closed day as the schedule's
  // sheets are (engine/holidays.ts), not the day New was pressed. A daily or as-required record is the day's own.
  const period = asRequired ? null : periodFor(doc, asked);
  const dueDate = period ? workingDueDate(period.scheduled, masterRepository.get()) : asked;
  const periodKey = periodKeyFor(doc, period ? period.scheduled : dueDate);
  const now = new Date().toISOString();
  const record: RecordInstance = {
    id: generateId("rec"),
    documentId: doc.id,
    // As-required documents can have any number of records, so each gets a
    // period of its own; scheduled ones keep the generator's period key, which
    // is what stops a second sheet for the same day or period.
    periodKey: asRequired ? `${doc.id}:${dueDate}:${generateId("p")}` : periodKey,
    dueDate,
    status: "In Progress",
    isDemo,
    // F/HR/05 starts without the paper's two blank lines under topic 5; + adds a further topic (REQUIREMENTS §449).
    data: doc.id === HR05_DOC ? hr05SpareLinesOff(startingData(doc, dueDate, isDemo) as LogSheetData) : startingData(doc, dueDate, isDemo),
    createdAt: now,
    updatedAt: now,
  };
  logRecordStarted(record);
  return { record: recordRepository.upsert(record), existed: false };
}

/**
 * A SHEET THE SCHEDULE MADE AHEAD OF ITS DAY, OPENED BEFORE ITS MORNING PREPARE (found on Tuesday 27-Oct-2026: New record on
 * F/QC/12 opened Wednesday's sheet, which the schedule had made blank for the month and the prepare fills only on its own
 * morning). On a sheet written as the last one was (LogSheetLayout.carryForwardAll, REQUIREMENTS §117) it is written so
 * now, as a sheet started by hand is: dated its own day, the last sheet's boxes and lines carried. Only a sheet still Due,
 * never prepared and with nothing written on it; anything else is returned as it is.
 * So too a Purchase register (REQUIREMENTS §190; the owner, 6-Nov-2026: "data is not coming in those document which are
 * pur-05 and pur-03" - the yearly schedule had made the period's F/PUR/03 and F/PUR/05 blank ahead of its day, and New
 * opened that sheet): still Due and with nothing on it, it is written from Purchase Master Data as a sheet started by hand is.
 */
function startedIfUntouched(doc: DocumentDefinition, rec: RecordInstance): RecordInstance {
  const layout = doc.kind === "log-sheet" ? getLogSheetLayout(doc.id) : undefined;
  const fromMaster = !!supplierLinkFor(doc.id)?.all;
  if (!layout || !(layout.carryForwardAll || fromMaster) || rec.status !== "Due" || rec.prepared) return rec;
  const blank = createDefaultData(doc, rec.dueDate, masterRepository.get()) as LogSheetData;
  if (hasWriting(layout, rec.data as LogSheetData, blank)) return rec;
  const data = startingData(doc, rec.dueDate, !!rec.isDemo) as LogSheetData;
  if (!hasWriting(layout, data, blank)) return rec;
  return recordRepository.upsert({ ...rec, data, updatedAt: new Date().toISOString() });
}

/** Deletes a record for good, and records that it happened. */
const formPerson = (record: RecordInstance): string => {
  if (record.documentId !== "hr-induction-staff") return "";
  const header = (record.data as { header?: Record<string, unknown> } | undefined)?.header ?? {};
  return String(header.hrMasterGp3 || header.name || "").trim();
};

export function deleteRecordWithTrail(record: RecordInstance, actorName: string, reason: string): DeletionEntry {
  const entry = deletionEntry(record, actorName, reason);
  const log = [entry, ...readJSON<DeletionEntry[]>(DELETIONS_KEY, [])].slice(0, MAX_DELETIONS_KEPT);
  writeJSON(DELETIONS_KEY, log);
  recordRepository.remove(record.id);
  if (!record.isDemo) logActivity("Record deleted", recordLabel(record), `It was ${record.status}. Reason: ${reason.trim() || "none given"}`, record.documentId);
  return entry;
}

/** Many at once, each with its line in the deleted records, written in one go (REQUIREMENTS §458). */
export function deleteRecordsWithTrail(records: readonly RecordInstance[], actorName: string, reason: string): number {
  if (records.length === 0) return 0;
  const entries = records.map((r) => deletionEntry(r, actorName, reason));
  writeJSON(DELETIONS_KEY, [...entries, ...readJSON<DeletionEntry[]>(DELETIONS_KEY, [])].slice(0, MAX_DELETIONS_KEPT));
  return recordRepository.removeIds(records.map((r) => r.id));
}

function deletionEntry(record: RecordInstance, actorName: string, reason: string): DeletionEntry {
  const doc = documentRepository.getById(record.documentId);
  return {
    id: generateId("del"),
    recordId: record.id,
    documentId: record.documentId,
    documentName: doc?.name ?? record.documentId,
    dueDate: record.dueDate,
    status: record.status,
    isDemo: !!record.isDemo,
    deletedBy: actorName,
    deletedAt: new Date().toISOString(),
    reason: reason.trim(),
    historyEntries: historyOf(record).length,
    ...(record.periodKey ? { periodKey: record.periodKey } : {}),
    ...(formPerson(record) ? { person: formPerson(record) } : {}),
  };
}

/**
 * Deleting a signed-off record takes a reason: it has been through
 * verification, so somebody has to say why it is going.
 */
export function deletionNeedsReason(status: string): boolean {
  return ["Submitted", "Pending Verification", "Verified"].includes(status);
}
