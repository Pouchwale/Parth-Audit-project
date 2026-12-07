import type { LogSheetData, LogSheetRow, RecordInstance } from "../types";
import { GSM_PLATES } from "../data/seed/qcCalibrationLayouts";
import { RULER_300_ID, RULER_600_ID } from "../data/seed/qcRulerVerificationLayouts";
import { NOMINAL_FILL_NOTE, SCALE_DAY_NOTE, SCALE_WEEKS_NOTE } from "./nominalFill";

// THE SIGN BOXES OF F/QC/11, F/QC/12 AND F/QC/17 ARE THE PERSON'S (REQUIREMENTS §288; the owner, 22-Nov-2026: "in qc module make
// sure that always sign part remain empty so user will manually add name specially only for qc-11, 12, 17"; this replaces §278,
// which wrote the submitter's and verifier's names).
//
// F/QC/11's Sign. line, F/QC/12's Tested By and Sign, and F/QC/17's Calibration performed by start empty on every sheet and line.
// DCRS never writes a name there: not on opening, not from the last sheet, not on a confirmed reading, not on Submit or Verify.

const GSM = "qc-gsm-plate-calibration";
const SCALE = "qc-weight-scale-calibration";
const DCRS_WROTE = new Set([NOMINAL_FILL_NOTE, SCALE_DAY_NOTE, SCALE_WEEKS_NOTE]);

const words = (v: unknown): string => String(v ?? "").trim();

/** The name boxes of a line of these three formats; none for any other document. */
export function signKeys(documentId: string | undefined, row: LogSheetRow): string[] {
  if (documentId === GSM) return words(row.parameter) === "Sign." ? GSM_PLATES.map((p) => p.key) : [];
  if (documentId === SCALE) return ["testedBy", "sign"];
  if (documentId === RULER_600_ID || documentId === RULER_300_ID) return ["performedBy"];
  return [];
}

/**
 * THE QC PEOPLE'S NAMES (the owner, 5-Dec-2026, §432; asked): F/QC/11's Sign. line and F/QC/12's Tested By and Sign offer the
 * QC department's names from HR Master Data to pick from - its "Lab" department and every section named for quality, QC or
 * the lab - and any other name can still be typed. The boxes still start empty (§288).
 */
export const QC_PEOPLE_LIST = "qc-people";
const QC_WORDS = /quality|\bqc\b|\blab\b/i;
export function qcPeopleNames(people: readonly { fullName: string; department: string; subDepartment?: string }[]): string[] {
  const names = people.filter((p) => p.fullName.trim() && (QC_WORDS.test(p.department) || QC_WORDS.test(p.subDepartment ?? ""))).map((p) => p.fullName.trim());
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

/**
 * F/QC/12'S TESTED BY OFFERS FIRST NAMES ONLY (the owner, 7-Dec-2026, §433: "in qc12 ... tested by section the dropbox should
 * show only first names for only this format"): the first word of each QC name, each once, in order. Its Sign and F/QC/11's
 * Sign. keep the full names.
 */
export const QC_FIRST_NAMES_LIST = "qc-first-names";
export function qcFirstNames(fullNames: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const n of fullNames) {
    const first = n.trim().split(/\s+/)[0] ?? "";
    if (first && !seen.has(first.toLowerCase())) seen.set(first.toLowerCase(), first);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** The name boxes of this line that offer the QC people's names (§432): by column key, for a cell's list. */
export function qcNameLists(documentId: string | undefined, row: LogSheetRow, lists: Record<string, string> | undefined): Record<string, string> | undefined {
  const keys = signKeys(documentId, row);
  if (keys.length === 0 || documentId === RULER_600_ID || documentId === RULER_300_ID) return lists;
  return { ...lists, ...Object.fromEntries(keys.map((k) => [k, documentId === SCALE && k === "testedBy" ? QC_FIRST_NAMES_LIST : QC_PEOPLE_LIST])) };
}

/** The sheet with nobody's name in its sign boxes: what a new sheet starts from when it is written as the last one was. */
export function withoutSignNames(documentId: string | undefined, data: LogSheetData): LogSheetData {
  let changed = false;
  const rows = data.rows.map((row) => {
    const held = signKeys(documentId, row).filter((k) => words(row[k]) !== "");
    if (held.length === 0) return row;
    changed = true;
    return { ...row, ...Object.fromEntries(held.map((k) => [k, ""])) };
  });
  return changed ? { ...data, rows } : data;
}

/** The names DCRS itself put on this record when it was opened, before §288. */
export function namesDcrsWrote(record: RecordInstance): Set<string> {
  const names = new Set<string>();
  // (the opening note has been worded a little differently over time: its start is the same)
  for (const e of record.history ?? []) if (e.note && (DCRS_WROTE.has(e.note) || e.note.startsWith("Filled as the plant's pages"))) names.add(words(e.by));
  names.delete("");
  return names;
}

/** The mark that a person typed the name in this box, or emptied it; nothing for any other box. */
export function typedNameMark(documentId: string, data: LogSheetData, rowId: string, key: string, value: unknown): Pick<LogSheetData, "typedNames"> | Record<string, never> {
  const row = data.rows.find((r) => r.id === rowId);
  if (!row || !signKeys(documentId, row).includes(key)) return {};
  const place = `${rowId}:${key}`;
  const others = (data.typedNames ?? []).filter((p) => p !== place);
  return { typedNames: words(value) ? [...others, place] : others };
}
