import type { LogSheetData, RecordInstance } from "../types";
import { documentRepository } from "../data/repositories/documentRepository";
import { masterRepository } from "../data/repositories/masterRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { untouchedByPeople } from "./calendarMigration";
import { mayDo } from "./departmentScope";
import { isCompanyHoliday } from "./holidays";
import { diffRecordData, makeEntry } from "./recordHistory";
import { fieldLabels } from "./recordPatch";
import { AUDIT_SCHEDULE_ID, auditScheduleDue } from "./auditScheduleDates";
import { todayISO } from "../utils/date";

// F/SYS/05's PLAN AND ACTUAL DATES, WRITTEN WHEN THE SCHEDULE IS OPENED (REQUIREMENTS §469; the dates themselves:
// engine/auditScheduleDates.ts). Only an open schedule (Scheduled, Due, In Progress) is written on: a submitted or verified
// one keeps what was signed. Each change is a line in the record's history.

export const AUDIT_DATES_NOTE =
  "Audit dates by the system (REQUIREMENTS §469): each department planned once in January-June and once in July-December (X under Plan), and the day it was done under Actual in that month, never on a Thursday or a holiday, written once its day has come. Move the X or change the date if the audit was planned or done otherwise.";

const OPEN = new Set(["Scheduled", "Due", "In Progress"]);

/** The schedule's year: the one written in its title, else the year it is dated. */
export function scheduleYear(r: RecordInstance): number {
  const written = Number(String((r.data as LogSheetData | undefined)?.header?.year ?? "").trim());
  return Number.isInteger(written) && written >= 2000 && written <= 2100 ? written : Number(r.dueDate.slice(0, 4));
}

export function fillAuditScheduleDue(referenceISO = todayISO(), onlyRecordId?: string): RecordInstance[] {
  const doc = documentRepository.getByIdUnscoped(AUDIT_SCHEDULE_ID);
  if (!doc || !mayDo(AUDIT_SCHEDULE_ID, "fill")) return [];
  const master = masterRepository.get();
  const now = new Date().toISOString();
  const updates: RecordInstance[] = [];
  for (const r of recordRepository.queryUnscoped({ documentId: AUDIT_SCHEDULE_ID, isDemo: false })) {
    if ((onlyRecordId && r.id !== onlyRecordId) || !OPEN.has(r.status) || r.correction) continue;
    const data = r.data as LogSheetData | undefined;
    if (!data?.rows?.length) continue;
    const year = scheduleYear(r);
    // A schedule of a year not yet begun is planned, not done: its X's go in, no Actual (auditScheduleDue).
    const rows = auditScheduleDue(data.rows, year, referenceISO, (d) => isCompanyHoliday(d, master));
    const header = data.header?.year ? data.header : { ...(data.header ?? {}), year: String(year) };
    if (!rows && header === data.header) continue;
    const after: LogSheetData = { ...data, header, rows: rows ?? data.rows };
    const changes = diffRecordData(data, after, fieldLabels(doc.kind, AUDIT_SCHEDULE_ID));
    const prepared = r.prepared && untouchedByPeople(r) ? { ...r.prepared, at: now } : r.prepared;
    updates.push({
      ...r,
      data: after,
      updatedAt: now,
      ...(prepared ? { prepared } : {}),
      history: [...(r.history ?? []), { ...makeEntry("prepared", "Assistant", { note: AUDIT_DATES_NOTE, changes }), at: now }],
    });
  }
  if (updates.length) recordRepository.upsertMany(updates);
  return updates;
}
