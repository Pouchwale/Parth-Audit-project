// EVERY DOWNLOAD IS THE OWNER'S OWN FILE (REQUIREMENTS §119). The owner, 20-Oct-2026: "when user click on print button or
// download the any particular document then it should download the same document which i have uploaded / Supplied to you
// and this is applicable to all modules."
//
// A document with a template (data/seed/originalFiles.ts) downloads as that file, filled with the record: the template is
// fetched only when someone presses Download (frontend/public/originals, served beside the app), filled by its kind
// (xlsxFill.ts, docxFill.ts), and READ BACK before it is handed over (engine/roundTrip/readFile.ts): a file whose map does
// not give back every value it holds, or that would read a line of the paper's own as a new line, is never downloaded -
// the generic download is made instead (utils/documentExport.ts), which never errors (REQUIREMENTS §81).

import type { ExportBlock } from "../documentExport";
import type { RoundTripEnvelope } from "../../engine/roundTrip/exportMap";
import { readUploadedFile } from "../../engine/roundTrip/readFile";
import { originalFileOf, type OriginalFile } from "../../data/seed/originalFiles";
import { COMPANY } from "../../data/seed/masterData";
import { paperTableFor } from "../../data/seed/qcPaperTables";
import { lineClearanceGeometryFor } from "../../data/seed/qcLineClearanceGeometry";
import { fillXlsx } from "./xlsxFill";
import { getLogSheetLayout } from "../../data/seed/logSheetLayouts";
import { fillDocx } from "./docxFill";
import { hintsOf } from "./hints";
import { paperWordEdits, paperWordsWithoutPlace, withoutColours, withPaperWords } from "./paperWords";
import { hasPageDesign } from "../../../../indexing/pageLayout";
import { fileIsDrawn } from "../../engine/paperReadable";
import { recordRepository } from "../../data/repositories/recordRepository";
import type { FillReport } from "./types";

export type { FillReport } from "./types";
export { originalFileOf } from "../../data/seed/originalFiles";

/**
 * The four documents whose download was drawn by hand on their original's grid before the templates (REQUIREMENTS §118):
 * kept as they are until the template's file is verified at least as good (tests/originals_check).
 */
export const HAND_DRAWN = new Set([
  "service-report-rodent",
  "service-report-general",
  "service-report-fly",
  "hr-daily-cleaning",
  "hr-monthly-cleaning",
  "fly-catcher",
  // F/QC/17, both scales: downloaded as the page draws its paper, Excel or Word (utils/paperTableExport.ts, the owner,
  // 30-10-26: the filled workbook fell back to a grid with no rule, merge or face).
  "qc-ruler-verification",
  "qc-ruler-verification-300",
  // F/QC/11: downloaded as Word as its page is drawn (utils/calibrationWord.ts, the owner, 30-10-26: his filled Word file
  // printed each box's words twice and its PROCEDURE in a frame at the side).
  "qc-gsm-plate-calibration",
  // F/QC/16: its Excel download drawn as its page (utils/paperTableExport.ts PAPER_TABLE_EXCEL, the owner, 31-10-26).
  "qc-obsolete-artwork",
  // F/SYS/13: its Excel drawn as its page, which no longer has his sheet's Site senior management and Contacted by rows and
  // whose boxes start on the frame's line (the owner, 27-Nov-2026, §403); his blank sheet would bring them back.
  "sys-mock-recall",
]);

/**
 * Documents whose own file the filler cannot yet fill as his paper, or whose Word or Excel original is not the document DCRS
 * keeps (REQUIREMENTS §119 round 2 and its QC part of 22-Oct-2026): they keep the generic download. F/SYS/04-A's only Word
 * original is the meeting RECORD (F/SYS/04), not the agenda and notification DCRS keeps (its PDF). The QC ones, after the
 * QC print round 2: F/QC/06 and F/QC/07 - his Word files are reports exported from SAP Business Objects, every word in a
 * positioned frame, no table or line to write in; F/QC-09, F/QC-10, F/QC-38 - the statement's sections are boxes on DCRS's
 * page (heading and lines editable) that his paper prints as its own words; F-QC-14 (both) - his paper names its four
 * inspectors in the column headings (his examples), the record's inspectors are DCRS's; F/QC/21 flexo ink - his Word file
 * draws its table as lines of tabs, no table to write the observations in; F/QC/30 - the key points and the participants
 * are numbered lines under a heading on his paper, a grid and a list on DCRS's page.
 */
export const NOT_YET = new Set([
  "qc-coa-label",
  "qc-coa-sleeve",
  "soc-labels",
  "soc-shrink-sleeves",
  "soc-flexible-packaging",
  "qc-test-reliability-label",
  "qc-test-reliability-sleeve",
  "qc-flexo-ink",
  "qc-minutes-of-meetings",
  "sys-mrm-agenda",
  "sys-mrm-record",
  "sys-audit-nc",
  "sys-nc-car",
  // F/SYS/03: his form of 2026 (REQUIREMENTS §479) has boxes the supplied Word file does not.
  "sys-document-change",
  "pur-supplier-registration",
  // F/PUR/03: the plant's list (REQUIREMENTS §188) has the columns of the owner's LIST OF APPROVED SUPPLIERS.pdf - Vendor
  // Code, the six documents, the re-approval due date, the file number - which the 2021 workbook does not; downloaded as
  // the page draws it.
  "pur-approved-suppliers",
  // The Pest Control Training Record: its page is Gurudev Pest Control's letter (REQUIREMENTS §373), downloaded as the page
  // draws it. His 2025 Word file filled kept his example topics and seven names on a record that has none, read its "Date:"
  // as the header's date cell and blanked it, and renamed the plant he addresses (it was not filled before §373 either).
  "training-record",
]);

const cache = new Map<string, ArrayBuffer>();

async function template(file: OriginalFile): Promise<ArrayBuffer> {
  const known = cache.get(file.file);
  if (known) return known.slice(0);
  const base = typeof document !== "undefined" && document.baseURI ? document.baseURI : "/";
  const res = await fetch(new URL(file.file, base).toString(), { cache: "force-cache" });
  if (!res.ok) throw new Error(`template ${file.file}: ${res.status}`);
  const buffer = await res.arrayBuffer();
  cache.set(file.file, buffer);
  return buffer.slice(0);
}

/** The template filled with the blocks (the map in it when an envelope is given). Throws on anything it cannot do. */
export async function fillTemplate(
  file: Pick<OriginalFile, "kind" | "sheet">,
  buffer: ArrayBuffer,
  blocks: ExportBlock[],
  envelope: RoundTripEnvelope | undefined,
  documentId: string
): Promise<{ bytes: Uint8Array<ArrayBuffer>; report: FillReport }> {
  const hints = hintsOf(documentId);
  // The company as the owner's file spells it on a paper drawn with his words, and on the line clearances, which print it so
  // (§370); every other file the owner's one name (2-Oct-2026).
  const company = paperTableFor(documentId)?.ownWords || lineClearanceGeometryFor(documentId) ? "$&" : COMPANY.name;
  const out = file.kind === "xlsx" ? await fillXlsx(buffer, blocks, { envelope, sheet: file.sheet, hints, company, printPages: getLogSheetLayout(documentId)?.printPages }) : await fillDocx(buffer, blocks, { envelope, hints, company, centreValues: !!paperTableFor(documentId)?.ownWords });
  // A value DCRS shows that found no place on the paper: the file would not be the record, so it is not handed over (the
  // generic download is made instead) - unless the paper is known not to print it (hints.ts notOnPaper).
  if (out.report.notPlaced.length) throw new Error(`no place on the paper for: ${out.report.notPlaced.slice(0, 5).join(", ")}`);
  // A grid of the page the paper has no headings for: its lines (bound or not) would be lost, and the paper's own example
  // lines under some other heading might stay - the file is not the record.
  if (out.report.gridsMissed.length) throw new Error(`no grid on the paper for: ${out.report.gridsMissed.slice(0, 3).join(" / ")}`);
  if (envelope) {
    // Read back as an upload would be: every value where the map says, no line of the paper's own taken for a new one.
    const read = await readUploadedFile(out.bytes.slice().buffer, `check.${file.kind}`);
    if (!read.ok) throw new Error(`the filled file does not read back: ${read.reason}`);
    if (read.missing.length) throw new Error(`the filled file lost ${read.missing.length} value(s)`);
    if (read.appended.length) throw new Error(`the filled file reads ${read.appended.length} new line(s) that are the paper's own`);
  }
  return out;
}

/** The document's own file filled with what the page shows, or null where it has no template (or it cannot be filled). */
export async function originalFileBytes(documentId: string, blocks: ExportBlock[], envelope: RoundTripEnvelope | undefined): Promise<{ bytes: Uint8Array<ArrayBuffer>; kind: "xlsx" | "docx"; report: FillReport } | null> {
  const file = originalFileOf(documentId);
  if (!file || HAND_DRAWN.has(documentId) || NOT_YET.has(documentId)) return null;
  // The printed words this record typed over on its HR paper (REQUIREMENTS §275).
  const record = envelope?.recordIds[0] ? recordRepository.getById(envelope.recordIds[0]) : undefined;
  const words = (record?.data as { words?: { headings?: Record<string, string>; paperRows?: { added?: unknown[]; removed?: unknown[] } } } | undefined)?.words;
  const headings = words?.headings;
  // (rows put in or taken off, or words where the file has no place: the file is drawn from the paper itself, §276)
  // (and a paper whose letters had to be fitted to be read, §282: its Word and Excel are that same readable paper)
  // (and a page changed in Indexing, which the old file does not have: §412)
  if (hasPageDesign(documentId) || fileIsDrawn(documentId, paperTableFor(documentId)) || words?.paperRows?.added?.length || words?.paperRows?.removed?.length || paperWordsWithoutPlace(paperTableFor(documentId), headings)) return null;
  const buffer = await template(file);
  const { bytes, report } = await fillTemplate(file, buffer, blocks, envelope, documentId);
  const worded = await withPaperWords(bytes, paperWordEdits(paperTableFor(documentId), headings));
  return { bytes: paperTableFor(documentId)?.ownWords ? await withoutColours(worded) : worded, kind: file.kind, report };
}
