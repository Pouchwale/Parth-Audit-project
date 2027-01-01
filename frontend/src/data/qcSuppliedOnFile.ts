import type { HistoryEntry, LogSheetData, LogSheetRow, RecordInstance } from "../types";
import { recordRepository } from "./repositories/recordRepository";
import { getLogSheetLayout } from "./seed/logSheetLayouts";
import { QC_PAPERS_ON_FILE, type QcPaperOnFile } from "./seed/qcPapersOnFile";
import { SYS_PAPERS_ON_FILE } from "./seed/sysMonthlyRegisters490";
import { readJSON } from "./storageAdapter";
import { mayWriteRecordsOf } from "../engine/departmentScope";

// QUALITY CONTROL'S FILLED PAPERS ON FILE (REQUIREMENTS §465), as HR's were (§273, data/hrSuppliedOnFile.ts): each a Live
// record of its paper's own date, In Progress for QC to check, sign and submit. Added once, under a fixed id so two devices
// make the same record; one somebody deleted is not put back. All are dated before the plant went live (14-10-2026) and
// marked filed from paper, so none is late and none counts on anyone's score.

const SUPPLIED_AT = "2026-12-29T06:00:00.000Z";

export const qcPaperRecordId = (key: string): string => `qc-paper-file-${key}`;

/** One paper as its record: the same on every device. The lines a format prints are the format's, the paper's writing on them. */
export function qcPaperRecord(p: QcPaperOnFile): RecordInstance<LogSheetData> {
  const mode = getLogSheetLayout(p.documentId)?.rowMode;
  // A printed line the paper did not reach (F-QC-30's later hours) stands with its boxes blank.
  const printed: Record<string, unknown>[] =
    mode?.kind === "fixedRows" ? mode.rows : mode?.kind === "timeSlots" ? mode.slots.map((slot) => ({ [mode.slotKey]: slot })) : p.lines.map(() => ({}));
  const entry: HistoryEntry = {
    id: `hist-qc-paper-${p.key}`,
    at: SUPPLIED_AT,
    by: "System",
    action: "imported",
    note: `Entered from the company's filled paper ${p.file}, for ${p.forWhom ?? "QC"} to check and sign. ${p.note} (REQUIREMENTS ${p.requirement ?? "§465"})`,
  };
  return {
    id: qcPaperRecordId(p.key),
    documentId: p.documentId,
    periodKey: `${p.documentId}:${p.date}:file-${p.key}`,
    dueDate: p.date,
    status: "In Progress",
    isDemo: false,
    filedFromPaper: true,
    data: {
      header: { ...(p.header ?? {}) },
      rows: printed.map((line, i) => ({ id: `qcp-${p.key}-${i + 1}`, ...line, ...(p.lines[i] ?? {}) }) as LogSheetRow),
    },
    createdAt: SUPPLIED_AT,
    updatedAt: SUPPLIED_AT,
    history: [entry],
  };
}

/** The papers not on file yet are added, one deleted stays deleted. Returns those added. */
export function qcPapersOnFile(): RecordInstance[] {
  // (and the PSTL's F/SYS/18 and F/SYS/19, §490)
  const wanted = [...QC_PAPERS_ON_FILE, ...SYS_PAPERS_ON_FILE].filter((p) => mayWriteRecordsOf(p.documentId));
  if (wanted.length === 0) return [];
  const have = new Set(recordRepository.getAll().map((r) => r.id));
  const deleted = new Set(readJSON<{ recordId?: string; id?: string; periodKey?: string }[]>("deletions", []).flatMap((d) => [d.recordId, d.id, d.periodKey]));
  const add = wanted.map(qcPaperRecord).filter((r) => !have.has(r.id) && !deleted.has(r.id) && !deleted.has(r.periodKey));
  if (add.length > 0) recordRepository.upsertMany(add);
  return add;
}
