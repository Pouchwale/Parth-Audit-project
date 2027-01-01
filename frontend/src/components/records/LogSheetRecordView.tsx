import { JOB_ROLES, isDraftJobRole, withJobRole } from "../../engine/jobRoles";
import { isEditableStatus } from "../../engine/recordLifecycle";
import { JOB_ROLES_LIST } from "../../data/seed/hrJobRoles";
import React from "react";
import { styleScope } from "../../engine/formatStyles";
import { FormatStyled, useFormatStyleSheet } from "./useFormatStyleSheet";
import { createPortal } from "react-dom";
import { PLAIN_TWIN_ATTR, registerPaperTwin } from "../../utils/paperTwin";
import { EXTRA_BOX, isExtraBox, listTables, rowWords, shownRows, withRecordBoxRows, withRowAdded, withRowRemoved } from "../../engine/boxRows";
import { setShownPaperTable } from "../../data/seed/qcPaperTables";
import { fhr15PaperFor } from "../../data/seed/hrPapers357";
import { pageDesignFor } from "../../../../indexing/pageLayout";
import { objectivesHalfOf, objectivesPaperFor, SYS_PAPERS_354 } from "../../data/seed/sysPapers354";
import { cleaningDayTicked, daysOfSheet, TICK, tickCell } from "../../engine/cleaningMonth";
import { unitized } from "../../engine/calibration";
import { FiAlertTriangle, FiPlus, FiRotateCcw, FiTrash2, FiUpload } from "react-icons/fi";
import type { DocumentDefinition, LogColumn, LogHeaderField, LogSheetData, LogSheetLayout, LogSheetRow, RecordInstance, ReferenceTable, SheetPhoto } from "../../types";
import { DocumentHeader, dottedDate, HeaderWord } from "../documents/DocumentHeader";
import { pageFrameFor } from "../../data/seed/qcPageFrames";
import { incomingGeometryFor, LOT_COLS, SIGN_COLS, type IncomingGeometry } from "../../data/seed/qcIncomingGeometry";
import { lineClearanceGeometryFor, LINE_CLEARANCE_COMPANY, LINE_CLEARANCE_MACHINE_WIDTH, LINE_CLEARANCE_ROWS } from "../../data/seed/qcLineClearanceGeometry";
import { readablePaper } from "../../engine/paperReadable";
import { listHolds, listToggled } from "../../data/seed/qcPaperTables";
import { registerPaperPager } from "../../utils/paperPages";
import { printedPageBreaks } from "../../utils/print";
import { paperRowAdded, paperRowRemoved, paperRowsBack, paperWithRows } from "../../engine/paperRows";
import { HR05_DOC, hr05SpareLinesOff } from "../../engine/hr05SpareLines";
import { paperFrameStyle, paperTableFits, paperTableFor, paperTablePrint, type PaperCell } from "../../data/seed/qcPaperTables";
import { calibrationGeometryFor } from "../../data/seed/qcCalibrationGeometry";
import { reportGeometryFor } from "../../data/seed/qcReportGeometry";
import { PaperTablePart, withUnderlinedLines, type PaperTableParts } from "./PaperTableSheet";
import { COMPANY } from "../../data/seed/masterData";
import { recordHeaderEditing, useHeaderEditing, type RecordHeaderHost } from "../documents/HeaderEditing";
import { recordHeaderDefaults } from "../../engine/recordLifecycle";
import { getIssuedLogSheetLayout, getLogSheetLayoutForRecord } from "../../data/seed/logSheetLayouts";
import { formatEditFor } from "../../data/formatEdits";
import { departmentOfDocument } from "../../data/seed/departments";
import { masterRepository } from "../../data/repositories/masterRepository";
import { hrMasterRepository } from "../../data/repositories/hrMasterRepository";
import { applyFills, hrMasterLinkFor, personNamed, withPersonNamed } from "../../engine/hrMaster";
import { sexFromName } from "../../engine/sexFromName";
import { printFillOf } from "../../engine/printFill";
import { HrMasterFetch, HrMasterPeopleList } from "./HrMasterFetch";
import { HrMasterChangeAsk, type MasterAsk } from "./HrMasterChangeAsk";
import { askedOfMaster, masterChanges, personOfBox } from "../../engine/hrMasterChange";
import type { HrMasterPerson } from "../../types";
import { IMPARTED_ID, trainingBoxOf, trainingFill, trainingLabel, trainingsFor, TRAININGS_LIST } from "../../engine/trainingLinks";
import { trainerWithPost, withPeopleNeeding } from "../../engine/trainingChain";
import { TRAINING_CALENDAR_ID } from "../../engine/trainingCalendar";
import { equipmentLinkFor, equipmentMasterVisible, machineBlankFills, machineByNumber, machineValue } from "../../engine/equipmentMaster";
import {
  currentPmIndex,
  currentSchedules,
  dayDotMonth,
  dueWords,
  isLinkedLine,
  pmActuals,
  pmDoneTitle,
  pmDue,
  pmSheetMachine,
  PM_MONTH_KEYS,
  PM_RECORD_DOC_ID,
  PM_SCHEDULE_DOC_ID,
  scheduleForYear,
  scheduleYear,
  type PmRowActuals,
} from "../../engine/pmSchedule";
import { EquipmentFetch, EquipmentMachineList } from "./EquipmentFetch";
import { ControlledDocumentsList, DocumentChangeFill } from "./DocumentChangeFill";
import { DOCUMENT_CHANGE_ID, documentChangeFill } from "../../engine/documentChange";
import { CustomerNameList } from "./CustomerNames";
import { customerNameLists } from "../../engine/customerNameDocs";
import { SUPPLIER_NAMES_LIST, SupplierFetch, SupplierNameList } from "./SupplierFetch";
import { SupplierFormImport } from "./SupplierFormImport";
import { SupplierAgreementCard } from "./SupplierAgreementCard";
import { purchaseMasterHeld, purchaseMasterOpenable, startRegisterFromMaster, supplierBlankFills, supplierLinkFor } from "../../engine/purchaseMasterLinks";
import { isOutOfBand, supersededRevisionOf } from "../../engine/validation";
import { boxOutOfBand, judgeFor, outOfBandCount, type CellJudge } from "../../engine/printedBands";
import { withoutLineNumber } from "../../engine/lineNumbers";
import { numbersOwnLines } from "../../engine/formLineNumbers";
import { drawnColumnOf, paperGridWidths } from "../../engine/paperGridWidths";
import { withComputedCells } from "../../engine/computedCells";
import { formulaTimeOf } from "../../../../indexing/formulaRuntime";
import { documentLayoutIn, documentTextIn, keepFormAsIssued, sheetLanguage } from "../../i18n/documentText";
import { imageFileToDataUrl } from "../../utils/image";
import { uploadPhotoLimit } from "../../engine/sheetPhotos";
import { pickedNames, withPickedName } from "../../engine/pickMore";
import { HYGIENE_NCS, hygieneNcFill } from "../../data/seed/sysAuditHygieneNcs";
import { AUDIT_NC_ID, DOCUMENT_CHANGE_ID as CHANGE_REQUEST_ID, requestFromNc } from "../../engine/internalAuditChain";
import { useRouter } from "../../store/router";
import { documentRepository as docRepo } from "../../data/repositories/documentRepository";
import { routeForRecord } from "../../engine/reminders";
import { clockWords, QUARTER_HOURS, timeRangeOf, timeRangeWords } from "../../engine/timeRange";
import {
  AUDIT_DEPARTMENTS_LIST,
  AUDIT_NC_STATES,
  AUDIT_NC_STATES_LIST,
  AUDIT_SCHEDULE_DEPARTMENTS,
  auditorDepartmentFill,
  INTERNAL_AUDITEES,
  INTERNAL_AUDITEES_LIST,
  INTERNAL_AUDITORS,
  INTERNAL_AUDITORS_LIST,
} from "../../data/seed/sysInternalAuditLayouts";
import { useAppStore } from "../../store/AppStore";
import { formatDisplayDate, todayISO } from "../../utils/date";
import { generateId } from "../../utils/id";
import { logRowsRule, missingPrintedLines, newRow, printedLineOf, withPrintedLinesBack } from "../../engine/recordLines";
import { GSM_DOC, gsmLineInserted, gsmLinesInOrder, isGsmTestLine } from "../../engine/gsmLines";
import { followHeader } from "../../engine/headerFollowers";
import { registerFills } from "../../engine/hrMasterRegisters";
import { READINGS_TO_CONFIRM, nominalFillAdded, settleScaleLines } from "../../engine/nominalFill";
import { QC_PEOPLE_LIST, qcNameLists, typedNameMark } from "../../engine/calibrationSigner";
import { QC_SIGN_LINES_ID, qcSignBoxes } from "../../engine/qcSignNames";
import { QcPeopleList, QcSignNamesBar } from "./QcSignNames";
import { useProgressiveCount } from "../../utils/useProgressive";
import { SheetChart } from "../charts/SheetChart";
import { BIND_APPEND_ATTR, BIND_SECOND_LINE_ATTR, BIND_TABLE_ATTR, bindColAttrs } from "../../engine/roundTrip/bindPath";
import { bindProps, effectiveColumn, logCellBind, logColumnBind, logHeaderBind, logRowName } from "../../engine/roundTrip/bindingsFor";
import {
  answerAcrossOf,
  boxGroupsBesideGrid,
  choiceWords,
  columnHeading,
  footerGroupsBesideGrid,
  gridHeadBoxes,
  gridHeadSpans,
  gridLines,
  headingParts,
  inBoxTable,
  continuationsOf,
  isPrintedBox,
  mergedRuns,
  panelsOf,
  letterheadTable,
  paperColumnProps,
  placedTables,
  runStarts,
  srNoText,
  type AnswerAcross,
  type BoxGroup,
  type GridLines,
  type Panels,
} from "../../engine/paperLayout";
import { BoxTable } from "./BoxTable";
import { NotesBelow } from "./NotesBelow";
import { EditableWords } from "./EditableWords";
import { isTyped, typedOver } from "../../engine/typedCells";
import { PrintedTable } from "./PrintedTable";

/** A sheet open for writing with more lines than this draws only those near the screen (REQUIREMENTS §76). */
const DRAW_NEAR_FROM = 60;
/** How far above and below the screen a line is still drawn: some thirty lines, so a line is drawn before it can be seen. */
const DRAW_NEAR_MARGIN = "1500px 0px";

// One renderer for every grid-shaped log sheet. The shape of the form —
// header fields, columns, how rows are created — comes entirely from the
// document's LogSheetLayout, so a new register is configuration, not code.
/** A cell's words that are a date and nothing else: written on one line (REQUIREMENTS §183). */
const CELL_DATE = /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/;

export function LogSheetRecordView({
  doc,
  record,
  editable,
  onChange,
  lists: pageLists,
  header,
  asPlainTwin,
}: {
  doc: DocumentDefinition;
  record: RecordInstance<LogSheetData>;
  editable: boolean;
  onChange: (data: LogSheetData) => void;
  /** The record page's: its header typed over in place (REQUIREMENTS §86). None where the sheet is only shown. */
  header?: RecordHeaderHost;
  /**
   * The suggestion list a box offers, by the box's key — the id of a
   * <datalist> the page draws, e.g. { machineIdNo: "equipment-machines" }
   * (REQUIREMENTS §74). It takes the place of the layout's own `list` and of
   * the employee names a box whose label names a person would otherwise offer.
   */
  lists?: Record<string, string>;
  /** The plain sheet of a record drawn as its paper, off the screen, for the moment of a download (utils/paperTwin.ts). */
  asPlainTwin?: boolean;
}) {
  // The form reads in the language chosen beside Today's Briefing: a form the
  // department issues in Gujarati reads in English while English is chosen
  // (REQUIREMENTS §58, i18n/documentText.ts). The KEYS never change, so what a
  // record holds is untouched either way.
  // A QC paper printed in Gujarati reads as issued in every language (REQUIREMENTS §111): its own words are its Gujarati.
  const { lang: chosenLang, version, currentUser } = useAppStore();
  // The customer boxes offer the GP3 portal's names (engine/customerNameDocs.ts).
  const customerLists = React.useMemo(() => customerNameLists(doc.id), [doc.id]);
  // A QC document's sign and name boxes offer the QC list (§481, engine/qcSignNames.ts).
  const qcBoxes = React.useMemo(() => qcSignBoxes(doc.id, getLogSheetLayoutForRecord(doc.id, record)), [doc.id, record.id, version]);
  const qcSigns = qcBoxes.length > 0 || doc.id === QC_SIGN_LINES_ID || doc.id === "qc-gsm-plate-calibration";
  const lists = React.useMemo(
    () => (customerLists || qcBoxes.length > 0 ? { ...customerLists, ...Object.fromEntries(qcBoxes.map((k) => [k, QC_PEOPLE_LIST])), ...pageLists } : pageLists),
    [customerLists, qcBoxes, pageLists]
  );
  const qcNamesBar = editable && qcSigns && !asPlainTwin ? <QcSignNamesBar /> : null;
  const customerNames = editable && customerLists && !asPlainTwin ? <CustomerNameList /> : null;
  const lang = sheetLanguage(doc.id, chosenLang);
  // The layout THIS RECORD was filled on: the format as it stands, or — for a
  // page kept on a revision the format has since replaced — that revision's
  // own boxes and columns (REQUIREMENTS §74).
  const issued = getLogSheetLayoutForRecord(doc.id, record);
  const layout = documentLayoutIn(issued, lang);
  // The look set in Edit format (REQUIREMENTS §318, engine/formatStyles.ts): its style sheet, while this sheet is drawn.
  const styledAs = styleScope(doc.id, layout);
  useFormatStyleSheet(styledAs, layout?.styles);
  const superseded = supersededRevisionOf(record);
  // A form the department issues in Gujarati already reads in Gujarati, so with
  // ગુજરાતી chosen it is not handed to Google at all — it reads as issued.
  const asIssued = keepFormAsIssued(doc.id, chosenLang);
  // EVERY WORKED-OUT CELL IS WORKED OUT FROM WHAT IS WRITTEN — the purchase
  // registers' weighted ratings (§68), the calibration deviations (§61), the
  // breakdown register's total minutes (§74) — in one pass
  // (engine/computedCells.ts). It is applied on the way in as well as on the
  // way out, so a formula cell is right the moment a figure is entered AND
  // right on a record that was written elsewhere. Worked out once per version
  // of the record rather than on every render, so a long register is not
  // walked again for a render that changed nothing in it.
  // F/HR/05's two blank spare lines are off on every form, however it was made (§449): kept off when it is saved.
  const stored = doc.id === HR05_DOC && record.data ? hr05SpareLinesOff(record.data as LogSheetData) : record.data;
  // INDEXING: a signed record is worked out with the formulas in force when it was submitted (indexing/formulaRuntime.ts).
  const formulaTime = formulaTimeOf(record);
  const data = React.useMemo(() => withComputedCells(doc.id, stored ?? { header: {}, rows: [] }, undefined, formulaTime), [doc.id, stored, formulaTime, version]);
  // Read when the store moves on, not on every render: a keystroke is a render,
  // and typing into F/SYS/01's 173 lines read the master data from storage on
  // every key (REQUIREMENTS §76). The store's version moves with every change
  // made here or pulled from the server, so a name added to Master Data on
  // another computer is offered here too. One array for the whole sheet also
  // lets each line skip a render it does not need.
  const employees = React.useMemo(() => masterRepository.get().employees, [doc.id, version]);
  const employeeNames = React.useMemo(() => employees.map((e) => e.name), [employees]);
  // F/HR/11 and F/HR/12 name a training of the calendar (REQUIREMENTS §165, engine/trainingLinks.ts).
  const trainingBox = trainingBoxOf(doc.id);
  const trainings = React.useMemo(() => (trainingBox ? trainingsFor(doc.id, record.isDemo) : []), [trainingBox, doc.id, record.isDemo, version]);
  // THE SAME HANDLERS ON EVERY RENDER (REQUIREMENTS §76). A line or a box is
  // drawn again only when what it shows changes (SheetRow, SheetBox below): a
  // keystroke in one cell of a 173-line register redraws that line, not 1,557
  // boxes — every one of which the browser then laid out again. These forward to
  // the latest handlers, which are set further down on every render.
  const handlers = React.useRef<{
    setCell: (rowId: string, key: string, value: string | number | null) => void;
    setHeader: (key: string, value: string) => void;
    fillFromName: (rowId: string | null, value: string) => void;
    fillFromMachine: (rowId: string | null, value: string) => void;
    fillFromSupplier: (rowId: string | null, value: string) => void;
    fillFromTraining: (value: string) => void;
    removeRow: (rowId: string) => void;
    insertRow: (afterId: string) => void;
    setHeadingWords: (key: string, words: string) => void;
    checkMaster: () => void;
  } | null>(null);
  const onCell = React.useCallback((rowId: string, key: string, value: string | number | null) => handlers.current?.setCell(rowId, key, value), []);
  // F/HR/09's Source of Training: a person on HR Master Data is written with their post when the words are left,
  // "Ajay Vaghela (Flexo Manager)" (§337).
  const onTrainerLeft = React.useCallback((rowId: string, words: string) => {
    const withPost = trainerWithPost(words);
    if (withPost !== words) handlers.current?.setCell(rowId, "source", withPost);
  }, []);
  const onBox = React.useCallback((key: string, value: string) => handlers.current?.setHeader(key, value), []);
  // A box's label typed over (REQUIREMENTS §189): kept as the record's own words for it.
  const onLabel = React.useCallback((key: string, words: string) => handlers.current?.setHeadingWords(`label:${key}`, words), []);
  const onPersonBlur = React.useCallback((rowId: string | null, value: string) => handlers.current?.fillFromName(rowId, value), []);
  const onMachineBlur = React.useCallback((rowId: string | null, value: string) => handlers.current?.fillFromMachine(rowId, value), []);
  const onSupplierBlur = React.useCallback((rowId: string | null, value: string) => handlers.current?.fillFromSupplier(rowId, value), []);
  const onTrainingBlur = React.useCallback((_rowId: string | null, value: string) => handlers.current?.fillFromTraining(value), []);
  const onRemoveRow = React.useCallback((rowId: string) => handlers.current?.removeRow(rowId), []);
  const onInsertRow = React.useCallback((afterId: string) => handlers.current?.insertRow(afterId), []);
  // A detail fetched from HR Master Data and typed over (REQUIREMENTS §334): the box being typed in, its person as the
  // sheet had them when typing began, and the question asked once the box is left (any box losing the cursor).
  const masterEdit = React.useRef<{ rowId: string | null; key: string; value: string; person: HrMasterPerson } | null>(null);
  const [masterAsk, setMasterAsk] = React.useState<MasterAsk | null>(null);
  React.useEffect(() => {
    const left = () => window.setTimeout(() => handlers.current?.checkMaster(), 0);
    document.addEventListener("focusout", left);
    return () => document.removeEventListener("focusout", left);
  }, []);
  // Before the early return below: a hook called only on some renders breaks
  // React ("rendered fewer hooks than expected") the moment this component is
  // reused for a document without a layout.
  // The reference material the form prints beside the grid, shown or hidden as
  // one: F/PUR/05's four criteria tables are one printed band across the top of
  // the form, so "Show" on any of them shows the criteria (REQUIREMENTS §68).
  const [showReference, setShowReference] = React.useState(false);
  // An HR paper's plain sheet, drawn off the screen while a download reads it (REQUIREMENTS §275).
  const [plainTwin, setPlainTwin] = React.useState(false);
  // (a signed record keeps the page it was signed on, where Indexing has changed it since: §412)
  const signedAt = formulaTimeOf(record);
  const paperId = !asPlainTwin && !superseded && paperTableFor(doc.id, signedAt)?.ownWords ? record.id : null;
  React.useEffect(() => (paperId ? registerPaperTwin(paperId, setPlainTwin) : undefined), [paperId]);
  // The pages of a long register, while it prints (§277).
  const [pageBreaks, setPageBreaks] = React.useState<number[] | null>(null);
  React.useEffect(() => (paperId ? registerPaperPager(paperId, setPageBreaks) : undefined), [paperId]);
  // ...and on the screen, how many pages those breaks will add, so its "Page No.: 1 Of N" says what the print says (§391; F/SYS/04
  // said "Of 8" and printed "Of 9"). Only a paper that draws pages of its own; measured a moment after the record last changed,
  // never while a box of the sheet is being written in (making it ready to print would take the cursor out of it).
  const [printBreaks, setPrintBreaks] = React.useState<number | null>(null);
  const ownPaged = !!paperId && (() => {
    const form = paperTableFor(doc.id, signedAt);
    return !!form?.flows && [...form.head, ...form.body, ...form.foot].some((r) => r.pb);
  })();
  React.useEffect(() => {
    if (!ownPaged || !paperId) return;
    let live = true;
    let timer: number | undefined;
    const sheetOf = () => document.querySelector(`.paper-table-sheet[data-bind-record="${CSS.escape(paperId)}"]`);
    const run = () => {
      const sheet = sheetOf();
      if (!live || !sheet) return;
      if (sheet.contains(document.activeElement)) {
        sheet.addEventListener("focusout", schedule, { once: true });
        return;
      }
      const n = printedPageBreaks(sheet);
      if (n !== null) setPrintBreaks(n);
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 600);
    };
    schedule();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [ownPaged, paperId, stored]);
  // THE HEADER BLOCK, TYPED OVER ON THE RECORD (REQUIREMENTS §86): the format's
  // company, title, number, revision and its date, and this record's own Page No.
  // (no Date cell of the record's own on the header, §117).
  const headerDefaults = recordHeaderDefaults(record);
  const { edit: headerEdit, panel: headerPanel } = useHeaderEditing({
    doc: header ? doc : undefined,
    enabled: header?.enabled && !superseded,
    record: recordHeaderEditing(header, record.headerBlock, headerDefaults),
  });
  // A long sheet shows its first lines at once and the rest a batch at a time (utils/useProgressive.ts).
  const rowsShown = useProgressiveCount(data.rows.length, 25, 40);
  // A LONG REGISTER OPEN FOR WRITING DRAWS ONLY THE LINES NEAR THE SCREEN
  // (REQUIREMENTS §76). Every box the browser draws is work on every keystroke,
  // wherever it is: typing into F/SYS/01's 173 lines of nine boxes cost a slow
  // laptop a fifth of a second a key with all of them drawn. A line more than
  // about thirty lines off the screen is marked is-far and not drawn
  // (styles.css); it keeps its place, its boxes and what they hold, and is
  // drawn again before it scrolls into sight. Printing and the downloads
  // (utils/documentExport.ts) take every line.
  const bodyRef = React.useRef<HTMLTableSectionElement | null>(null);
  const drawNear = editable && rowsShown > DRAW_NEAR_FROM;
  // Which lines there are — a new line, or a sheet whose lines were all
  // replaced, is watched afresh. Not the rows themselves: a keystroke makes
  // new ones.
  const lineIds = React.useMemo(() => data.rows.map((r) => r.id).join("\u0001"), [data.rows]);
  React.useEffect(() => {
    const body = bodyRef.current;
    if (!drawNear || !body || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.target.classList.toggle("is-far", !e.isIntersecting);
      },
      { rootMargin: DRAW_NEAR_MARGIN }
    );
    const lines = Array.from(body.rows);
    for (const tr of lines) io.observe(tr);
    return () => {
      io.disconnect();
      for (const tr of lines) tr.classList.remove("is-far");
    };
  }, [drawNear, rowsShown, lineIds]);

  // F/MNT/03 FOLLOWS F/MNT/02 (REQUIREMENTS §82). A column `linkedFrom` another
  // document is READ from that document's records each time the sheet is drawn
  // and never stored here: F/MNT/03's Actual dates come from the machines'
  // F/MNT/02 sheets (engine/pmSchedule.ts). They are worked out apart from
  // `data` — never through withComputedCells, whose answer is saved, so an
  // out-of-date copy can never be written into the schedule. F/MNT/02 in turn
  // shows the machine's next planned PM from the year's schedule. The PMs are
  // read once per change to the F/MNT/02 records (currentPmIndex), and again
  // when the store moves on (a PM saved on another computer, pulled here).
  const readsPm = doc.id === PM_RECORD_DOC_ID || !!layout?.columns.some((c) => c.linkedFrom === PM_RECORD_DOC_ID);
  const pmIndex = React.useMemo(() => (readsPm ? currentPmIndex(record.isDemo) : null), [readsPm, record.isDemo, version]);
  const pmLines = React.useMemo(
    () => (pmIndex && doc.id === PM_SCHEDULE_DOC_ID && layout?.columns.some((c) => c.linkedFrom === PM_RECORD_DOC_ID) ? pmActuals(data.rows, scheduleYear(record), pmIndex, listedAs) : null),
    [pmIndex, doc.id, layout, data.rows, record.dueDate]
  );
  // One unchanging object per line while what it shows is the same, so a
  // keystroke in a Plan redraws that line and not all forty-two.
  const linkCache = React.useRef(new Map<string, { sig: string; value: RowLinks }>());
  const rowLinks = React.useMemo(() => {
    if (!pmLines || !layout) return null;
    const out = new Map<string, RowLinks>();
    const linkedCols = layout.columns.filter((c) => c.linkedFrom);
    data.rows.forEach((row, i) => {
      const value = rowLinksOf(pmLines[i], linkedCols);
      const sig = JSON.stringify(value);
      const hit = linkCache.current.get(row.id);
      if (hit && hit.sig === sig) out.set(row.id, hit.value);
      else {
        linkCache.current.set(row.id, { sig, value });
        out.set(row.id, value);
      }
    });
    return out;
  }, [pmLines, layout, data.rows]);
  const pmPlanLine = React.useMemo(
    () => (pmIndex && doc.id === PM_RECORD_DOC_ID ? planLineFor(String(data.header?.machineIdNo ?? ""), record.isDemo, pmIndex) : null),
    [pmIndex, doc.id, data.header?.machineIdNo, record.isDemo, version]
  );

  // ONE CELL DOWN A RUN OF LINES, AND A BLANK LINE BETWEEN RUNS (REQUIREMENTS §111, the review of 13-Oct-2026): the
  // Gujarati line clearance's process and its two signatures once per process, F/QC/13's one પાસ?. Worked out once
  // per version of the lines, and only on a sheet that has such a column.
  const merged = React.useMemo(() => (layout ? mergedRuns(layout, data.rows) : new Map<string, number[]>()), [layout, data.rows]);
  const gaps = React.useMemo(() => (layout ? runStarts(layout, data.rows) : new Set<number>()), [layout, data.rows]);

  if (!layout) {
    return <div className="empty-state">No layout is configured for this document (id: {doc.id}).</div>;
  }

  // A column that follows a header box (engine/headerFollowers.ts, REQUIREMENTS §159) is brought in line on every
  // save: a typed box, one fetched from HR Master Data, and a line added later all go through here.
  const save = (next: LogSheetData) => {
    // F/HR/07: the role chosen in Position fills its sheet (engine/jobRoles.ts, §307).
    const roled = doc.id === "hr-job-responsibility" ? withJobRole(data, next) : next;
    onChange(withComputedCells(doc.id, followHeader(layout, data, roled), data));
    // THE REGISTER FEEDS THE SHEET (engine/hrMasterRegisters.ts, REQUIREMENTS §161): a line of F/HR/01 — or the header
    // of F/HR/05 — just written fills the blanks of its person on HR Master Data at once, so every other format
    // fetches the date of joining from then on. The sheet's own words are never changed from here.
    if (link && !record.isDemo) {
      const fills = registerFills(link, next, hrMasterRepository.all());
      if (fills.length > 0) hrMasterRepository.takeFromRegisters({ fills, newcomers: [] }, currentUser || "the record");
    }
  };
  // (editable only: a read-only sheet never changes)
  const hrNameLink = editable ? hrMasterLinkFor(doc.id) : undefined;
  // A box filled from HR Master Data being typed in (REQUIREMENTS §334): noted, with its person as the sheet has them now.
  const noteMasterEdit = (rowId: string | null, key: string, value: unknown, box: Record<string, unknown> | undefined) => {
    if (!hrNameLink || !box || record.isDemo || !askedOfMaster(hrNameLink, key)) return;
    const was = masterEdit.current;
    const person = was && was.rowId === rowId && was.key === key ? was.person : personOfBox(hrNameLink, box, hrMasterRepository.all());
    masterEdit.current = person ? { rowId, key, value: String(value ?? ""), person: { ...person } } : null;
  };
  /** The box left: a blank on the sheet is filled, a different detail is asked (update? are you sure?). */
  const checkMaster = () => {
    const e = masterEdit.current;
    masterEdit.current = null;
    const field = e && hrNameLink ? askedOfMaster(hrNameLink, e.key) : undefined;
    if (!e || !field) return;
    const changes = masterChanges(field, e.value, e.person);
    for (const c of changes.filter((x) => !x.from)) hrMasterRepository.update(e.person.id, c.key, c.to, currentUser || "the record");
    const asks = changes.filter((x) => x.from);
    const box = [...layout.headerFields, ...layout.columns].find((f) => f.key === e.key)?.label ?? e.key;
    if (asks.length > 0) setMasterAsk({ person: e.person, box, changes: asks });
  };
  const masterSure = () => {
    if (masterAsk) for (const c of masterAsk.changes) hrMasterRepository.update(masterAsk.person.id, c.key, c.to, currentUser || "the record");
    setMasterAsk(null);
  };
  const masterDialog = masterAsk && <HrMasterChangeAsk key={`${masterAsk.person.id}-${masterAsk.box}`} ask={masterAsk} onSure={masterSure} onNo={() => setMasterAsk(null)} />;
  const setHeader = (key: string, value: string) => {
    if (hrNameLink?.where === "header") noteMasterEdit(null, key, value, data.header);
    // The person's name taken out of its box: what was fetched for them goes with it at once (REQUIREMENTS §268).
    const cleared = !String(value ?? "").trim() && hrNameLink?.where === "header" && hrNameLink.nameField === key ? withPersonNamed(hrNameLink, data.header, value, hrMasterRepository.all()) : null;
    // An auditor picked on F/SYS/06 brings their department (REQUIREMENTS §473).
    const dept = cleared ? null : auditorDepartmentFill(doc.id, key, value, data.header);
    // The document picked on F/SYS/03 brings its number, revision and words; a name its designation (REQUIREMENTS §479).
    const change = documentChangeFill(doc.id, key, value, (data.header ?? {}) as Record<string, string>);
    save({ ...data, header: (cleared ?? { ...data.header, [key]: value, ...dept, ...change }) as LogSheetData["header"] });
  };
  /** F/QC/12: a date changed settles every week against its date - a week still to come loses its readings, one that has come is filled. */
  const saveDates = (next: LogSheetData) => {
    const dated = withComputedCells(doc.id, next, data);
    const settled = doc.id === "qc-weight-scale-calibration" ? settleScaleLines(dated, todayISO()) : dated;
    onChange(settled === dated ? dated : withComputedCells(doc.id, settled, dated));
  };
  // The worked-out columns a person may type over (REQUIREMENTS §188).
  const typableKeys = new Set(layout.columns.filter((c) => c.computed && c.typable).map((c) => c.key));
  const setCell = (rowId: string, key: string, value: string | number | null) => {
    if (hrNameLink?.where === "rows") noteMasterEdit(rowId, key, value, data.rows.find((r) => r.id === rowId));
    (key === "date" || key === "nextDueDate" ? saveDates : save)({
      ...data,
      // A name typed in a sign box stays as typed through Submit and Verify (F/QC/11, 12, 17, §278).
      ...typedNameMark(doc.id, data, rowId, key, value),
      // (F/HR/15's Canteen ticks the whole day, §484)
      rows: cleaningDayTicked(doc.id, layout.columns.find((c) => c.key === key), data.rows, rowId, value).map((r) => {
        if (r.id !== rowId) return r;
        // The person's name taken out of a line: what was fetched for them goes with it at once (REQUIREMENTS §268).
        const cleared = !String(value ?? "").trim() && hrNameLink?.where === "rows" && hrNameLink.nameField === key ? (withPersonNamed(hrNameLink, r, "", hrMasterRepository.all()) as LogSheetRow | null) : null;
        const next: LogSheetRow = cleared ?? (typableKeys.has(key) ? typedOver(r, key, value) : { ...r, [key]: value });
        // A reading typed over a filled one is the person's own: nothing left to confirm on the line (F/QC/12).
        if (r[READINGS_TO_CONFIRM] && /^testedValue/.test(key)) delete next[READINGS_TO_CONFIRM];
        return next;
      }),
    });
  };
  /** F/QC/12: the person confirms the scale showed the filled readings of a line. */
  const confirmReadings = (rowId: string) =>
    save({
      ...data,
      rows: data.rows.map((r) => {
        if (r.id !== rowId) return r;
        const next: LogSheetRow = { ...r };
        delete next[READINGS_TO_CONFIRM];
        return next;
      }),
    });
  const toConfirm = editable ? data.rows.filter((r) => r[READINGS_TO_CONFIRM]) : [];
  // Add Row starts a line blank in every box (REQUIREMENTS §98): no "ALC DONE: Yes" or "Cleaning: Dry" decided for the
  // person. A paper that numbers its lines in a column of its own (F/QC/16's Sr. No., REQUIREMENTS §111) gets the next number.
  // The line is the one registry's (engine/recordLines.ts, §113): the same line Mitra's "add a row" and its patch build.
  // F/QC/12's line is the exception (§140): filled as the sheet is on opening, in the name of the person who adds it;
  // its date is the line above's Next Due Date (§145, the chain in the computed cells).
  // F/QC/11 (REQUIREMENTS §233): a test line put in where it is asked for - Add Row's under the last test line - the test
  // lines numbered again and Pass/Fail and Sign. at the foot (engine/gsmLines.ts); a line taken off renumbers them too.
  const gsm = doc.id === GSM_DOC;
  const addRow = () =>
    save({ ...data, rows: gsm ? gsmLineInserted(data.rows, newRow(layout, data.rows, generateId("row"))) : [...data.rows, nominalFillAdded(doc.id, data, newRow(layout, data.rows, generateId("row")), currentUser)] });
  const insertRow = (afterId: string) => save({ ...data, rows: gsmLineInserted(data.rows, newRow(layout, data.rows, generateId("row")), afterId) });
  const removeRow = (rowId: string) => {
    const rows = data.rows.filter((r) => r.id !== rowId);
    save({ ...data, rows: gsm ? gsmLinesInOrder(rows) : rows });
  };
  // Printed lines removed by mistake, brought back in their places with what they held (REQUIREMENTS §225).
  const missingLines = editable ? missingPrintedLines(layout, data.rows).length : 0;
  const bringLinesBack = () => {
    const rows = withPrintedLinesBack(layout, data.rows, record.history);
    save({ ...data, rows: gsm ? gsmLinesInOrder(rows) : rows });
  };
  const linesBackButton = missingLines > 0 && (
    <button className="btn btn-secondary btn-sm mt-2 no-print" data-action="restore-lines" onClick={bringLinesBack} style={{ marginLeft: 8 }}>
      <FiRotateCcw size={13} /> Bring back removed lines ({missingLines})
    </button>
  );

  // HR formats that name a person fetch them from HR Master Data (REQUIREMENTS
  // §53): the bar above the form, and a name box left holding a name — or a GP3
  // No. — that is on the sheet has that person's BLANK boxes filled. Nothing
  // already written is changed here.
  const link = hrMasterLinkFor(doc.id);
  const fetching = !!link && editable;
  // A name taken out, or another person named, empties the boxes still holding what was fetched for the one named before
  // (REQUIREMENTS §268, engine/hrMaster.ts withPersonNamed); a box typed by hand is never touched.
  const fillFromName = (rowId: string | null, value: string) => {
    if (!link || !editable) return;
    const people = hrMasterRepository.all();
    if (rowId === null) {
      let header: Record<string, unknown> = withPersonNamed(link, data.header, value, people) ?? data.header;
      let changed = header !== data.header;
      if (String(value ?? "").trim() && !personNamed(value, people)) {
        // A name not on the sheet, on a form with a Sex box (F/HR/04): the name alone says Male or Female when it is
        // sure (engine/sexFromName.ts), and a blank Sex box takes it. Nothing else is known about the person.
        const sexBox = link.fields.some((f) => f.key === "sex" && f.from === "sexFromName");
        const sex = sexBox ? sexFromName(value) : "";
        if (sex && !String(header.sex ?? "").trim()) {
          header = { ...header, [link.nameField]: value, sex };
          changed = true;
        }
      }
      if (changed) save({ ...data, header: header as LogSheetData["header"] });
      return;
    }
    const row = data.rows.find((r) => r.id === rowId);
    if (!row) return;
    const next = withPersonNamed(link, row, value, people);
    if (next) save({ ...data, rows: data.rows.map((r) => (r.id === rowId ? (next as LogSheetRow) : r)) });
  };

  // THE TRAINING NAMED ON F/HR/11 OR F/HR/12 FILLS ITS DATE, TRAINER AND DURATION FROM THE CALENDAR, and F/HR/12 lists
  // the employees evaluated for it (REQUIREMENTS §165, engine/trainingLinks.ts), when the topic box is left.
  const fillFromTraining = (value: string) => {
    if (!trainingBox || !editable) return;
    const fill = trainingFill(doc.id, { ...data, header: { ...data.header, [trainingBox]: value } }, trainings, record.isDemo, todayISO(), () => generateId("row"));
    // F/HR/10 naming nobody yet: everybody F/HR/08 marks for the training, their posts from HR Master Data (§337).
    if (fill) save(doc.id === IMPARTED_ID ? withPeopleNeeding(fill.data, record.isDemo) : fill.data);
  };

  // THE MAINTENANCE FORMATS FETCH A MACHINE FROM THE EQUIPMENT MASTER, F/MNT/01
  // (REQUIREMENTS §74), the same way the HR formats fetch a person: the bar
  // above the form, the list of machine numbers on the Machine No. box, and a
  // number left in that box fills the machine's BLANK boxes. Nothing already
  // written is changed here. Only for an account that may see Maintenance's
  // list, and never on F/MNT/01 itself.
  const eqLink = equipmentLinkFor(doc.id);
  const eqFetching = !!eqLink && editable && equipmentMasterVisible();
  const fillFromMachine = (rowId: string | null, value: string) => {
    if (!eqLink || !eqFetching) return;
    if (rowId === null) {
      const header = { ...data.header, [eqLink.idField]: value };
      const fills = machineBlankFills(eqLink, header, value);
      if (fills.length > 0) save({ ...data, header: applyFills(header, fills) });
      return;
    }
    const row = data.rows.find((r) => r.id === rowId);
    if (!row) return;
    const current = { ...row, [eqLink.idField]: value };
    const fills = machineBlankFills(eqLink, current, value);
    if (fills.length > 0) save({ ...data, rows: data.rows.map((r) => (r.id === rowId ? applyFills(current, fills) : r)) });
  };
  // A machine box offers the machine numbers; the machine's OTHER boxes offer
  // nothing — without the "" a "Machine Name:" box would offer employees.
  const machineHeaderList = (key: string): string | undefined => {
    if (!eqLink || eqLink.where !== "header" || !eqLink.fields.some((x) => x.key === key)) return undefined;
    return eqFetching && eqLink.idField === key ? "equipment-machines" : "";
  };
  // THE FORMATS THAT NAME A SUPPLIER FETCH IT FROM PURCHASE MASTER DATA (REQUIREMENTS §186), the same way: the bar above
  // the form, the list's names on the supplier's box, and a name left in that box fills the supplier's BLANK boxes.
  // Only for an account that holds the list (it sees Purchase, or a format that fetches from it).
  const supLink = supplierLinkFor(doc.id);
  const supFetching = !!supLink && editable && purchaseMasterHeld();
  // AN EMPTY PURCHASE REGISTER IS WRITTEN FROM THE LIST AS IT OPENS (REQUIREMENTS §190; the owner, 6-Nov-2026: "data is not
  // coming in those document which are pur-05 and pur-03"). The yearly schedule makes the period's F/PUR/03, F/PUR/05 and
  // F/PUR/06 blank ahead of its day, and New - or the dashboard - opens that sheet, not a sheet started by hand: so a
  // register open for writing with no supplier on any line yet takes the list's lines as it opens (once per record), as a
  // sheet started by hand does (engine/recordCrud.ts startingData). A register with a line written is left as it is.
  const fromMasterOnce = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!supFetching || !supLink?.all || !layout || fromMasterOnce.current === record.id) return;
    if (data.rows.some((r) => String(r[supLink.idField] ?? "").trim())) return;
    const filled = startRegisterFromMaster(doc.id, data, () => newRow(layout, data.rows, generateId("row")));
    // (the list may not have reached this browser yet - it is pulled from the server after signing in: tried again when the store moves on)
    if (filled === data) return;
    fromMasterOnce.current = record.id;
    save(filled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record.id, supFetching, version]);
  const fillFromSupplier = (rowId: string | null, value: string) => {
    if (!supLink || !supFetching) return;
    if (rowId === null) {
      const header = { ...data.header, [supLink.idField]: value };
      const fills = supplierBlankFills(supLink, header, value);
      if (fills.length > 0) save({ ...data, header: applyFills(header, fills) });
      return;
    }
    const row = data.rows.find((r) => r.id === rowId);
    if (!row) return;
    const current = { ...row, [supLink.idField]: value };
    const fills = supplierBlankFills(supLink, current, value);
    if (fills.length > 0) save({ ...data, rows: data.rows.map((r) => (r.id === rowId ? applyFills(current, fills) : r)) });
  };
  // What the stable handlers above forward to: this render's, which hold this render's data.
  // A HEADING OR A BOX'S LABEL AS THIS RECORD WORDS IT (REQUIREMENTS §189; the owner, 6-Nov-2026: "each and everything in
  // all purchase document editable"): a column's heading, the Sr. No. heading, the heading over a run of columns and every
  // box's label above or below the grid are typed over where they stand (EditableWords, asked first), the format's until then.
  const headingWords = (key: string, own: string): string => data.words?.headings?.[key] ?? own;
  const setHeadingWords = (key: string, words: string) => save({ ...data, words: { ...data.words, headings: { ...data.words?.headings, [key]: words } } });
  handlers.current = { setCell, setHeader, fillFromName, fillFromMachine, fillFromSupplier, fillFromTraining, removeRow, insertRow, setHeadingWords, checkMaster };

  // One box above the grid: a person's or a machine's box offers the people or the machines it can be filled from.
  // `inTable`: a cell of the paper's table of boxes (boxTable, REQUIREMENTS §111), headed by the table's words.
  const headerBox = (f: LogHeaderField, fi: number, inTable = false) => {
    const personBox = fetching && link?.where === "header" && link.nameField === f.key;
    const machineList = machineHeaderList(f.key);
    const machineIdBox = eqFetching && eqLink?.where === "header" && eqLink.idField === f.key;
    const supplierIdBox = supFetching && supLink?.where === "header" && supLink.idField === f.key;
    return (
      <SheetBox
        key={f.key}
        field={f}
        issuedLabel={issued?.headerFields[fi]?.label ?? f.label}
        value={data.header?.[f.key] ?? ""}
        editable={editable}
        onBox={onBox}
        employees={employeeNames}
        list={personBox ? "hr-master-people" : machineList !== undefined ? machineList : supplierIdBox ? SUPPLIER_NAMES_LIST : (lists?.[f.key] ?? f.list)}
        onBoxBlur={personBox ? onPersonBlur : machineIdBox ? onMachineBlur : supplierIdBox ? onSupplierBlur : trainingBox === f.key ? onTrainingBlur : undefined}
        inTable={inTable}
        outOfBand={boxOutOfBand(f, data.header)}
        ordinals={!!pf}
        labelShown={headingWords(`label:${f.key}`, f.printedLabel ?? f.label)}
        onLabel={onLabel}
      />
    );
  };
  // One box below the grid.
  const footerBox = (f: LogHeaderField, fi: number, inTable = false) => (
    <SheetBox
      key={f.key}
      field={f}
      issuedLabel={issued?.footerFields?.[fi]?.label ?? f.label}
      value={data.header?.[f.key] ?? ""}
      editable={editable}
      onBox={onBox}
      employees={employeeNames}
      list={lists?.[f.key] ?? f.list}
      inTable={inTable}
      outOfBand={boxOutOfBand(f, data.header)}
      labelShown={headingWords(`label:${f.key}`, f.printedLabel ?? f.label)}
      onLabel={onLabel}
    />
  );
  // The printed tables offered behind "Show" above the sheet: all but those the paper prints in a place of their
  // own among the boxes (tableAbove — the certificates' TOLERANCE, REQUIREMENTS §111), which are drawn there, open.
  const placed = placedTables(layout);
  const letterhead = letterheadTable(layout);
  // The framed page the paper is drawn on (data/seed/qcPageFrames.ts, §117): its logo and title head, its foot at the page's bottom.
  const frame = pageFrameFor(layout.documentId);
  // THE PAPER'S OWN TABLES (data/seed/qcIncomingGeometry.ts, §117): an incoming-material record is drawn on the Word tables of its paper.
  const pf = frame ? incomingGeometryFor(layout.documentId) : undefined;
  // The area line clearance reports (F/QC/15-A to G) are drawn on their paper's own frame, note box and ten lines.
  const lc = !frame ? lineClearanceGeometryFor(layout.documentId) : undefined;
  // A paper that is one Word table from its letterhead to its foot (the certificates of analysis, data/seed/qcPaperTables.ts,
  // §117 round 2) is drawn as that table, row by row, in the paper's millimetres (components/records/PaperTableSheet.tsx).
  // (only while the paper still fits the format: one the plant has edited since is drawn as every grid is)
  // (a record written on a revision since replaced keeps its own page, never the format's paper: F/MNT/11's 2024 and 2025 rounds, §316)
  // (F/HR/15 drawn with its month's days, 28 to 31: its Month & Year, else its own month, §378)
  // (F/SYS/16 drawn as his January-June sheet, or as his July-December one for a sheet dated July to December, §397)
  const ptOwn = !frame && !lc && !asPlainTwin && !superseded ? paperTableFor(layout.documentId, signedAt) : undefined;
  const ptForm =
    !frame && !lc && !asPlainTwin && !superseded
      ? layout.documentId === "hr-daily-cleaning"
        ? (pageDesignFor(`hr-daily-cleaning#${daysOfSheet(data.header?.monthYear, record.dueDate)}`, signedAt)?.paper ?? fhr15PaperFor(daysOfSheet(data.header?.monthYear, record.dueDate)))
        : layout.documentId === "sys-objectives" && ptOwn === SYS_PAPERS_354["sys-objectives"]
          ? (pageDesignFor(`sys-objectives#${objectivesHalfOf(record.dueDate)}`, signedAt)?.paper ?? objectivesPaperFor(record.dueDate))
          : ptOwn
      : undefined;
  // ...its tables of boxes with the record's own rows (§246, engine/boxRows.ts).
  const ptFormed = ptForm && paperTableFits(ptForm, layout) ? withRecordBoxRows(ptForm, layout, data) : undefined;
  // The rows this record put in or took off (§276).
  const pt = ptFormed ? readablePaper(paperWithRows(ptFormed, data.words?.paperRows), data, `${doc.id}|${record.id}|${data.rows.length}|${JSON.stringify(data.words?.paperRows ?? null)}|${ptFormed.designed ?? ""}`) : undefined;
  if (pt) setShownPaperTable(layout.documentId, pt);
  // THE TWO INTERNAL CALIBRATION RECORDS ON THEIR PAPERS' MEASURES (F/QC/11, F/QC/12; data/seed/qcCalibrationGeometry.ts,
  // §117 round 2): the sheet as it is drawn (its boxes, its grid, its PROCEDURE), in the paper's millimetres; the number
  // printed alone at the foot of the page.
  const cal = !frame && !lc && !pt ? calibrationGeometryFor(layout.documentId) : undefined;
  // THE REPORTS ON THE FRAMED PAGE (F/QC/20, F/QC/29's two; data/seed/qcReportGeometry.ts, §117 round 2): their grids at the papers' columns and heights.
  const rep = frame && !pf ? reportGeometryFor(layout.documentId) : undefined;
  // A line of the calibration grid: F/QC/12's entries take two lines each (the first, then its Deviation % line).
  // A line beyond the paper's measured ones (F/QC/12's fifth entry, added on the screen) is as tall as the paper's last
  // (the owner, 28-Oct-2026: an added line drawn with no height at all).
  // F/QC/11 with lines put in (REQUIREMENTS §233), F/QC/12 with a fifth week (§235): the grid as tall as the paper's lines,
  // shared among all of them, so the page stays one A4 page.
  const calLine = (i: number, second = false): number | undefined => {
    if (!cal) return undefined;
    // F/QC/12's five weeks (§235) the same: as tall as the paper's four entries of two lines.
    const onPaper = lines.second ? cal.grid.lines.length / 2 : cal.grid.lines.length;
    const squeeze = data.rows.length > onPaper ? onPaper / data.rows.length : 1;
    const n = cal.grid.lines.length;
    const at = lines.second ? 2 * i + (second ? 1 : 0) : i;
    const mm = cal.grid.lines[at < n ? at : Math.max(0, lines.second ? n - 2 + (second ? 1 : 0) : n - 1)];
    return squeeze < 1 ? Math.round(mm * squeeze * 100) / 100 : mm;
  };
  const lcWidth = lc ? lc.cols.reduce((a, b) => a + b, 0) : 0;
  // The grid's columns and rows in the paper's millimetres, on either paper form: the columns as the paper measures them
  // (laid out again by key, below, once the plant has changed them: gridCols).
  const paperCols = pf?.grid.cols ?? lc?.cols ?? cal?.grid.cols ?? rep?.grid.cols;
  const repLine = (i: number): number | undefined => (rep ? rep.grid.lines[Math.min(i, rep.grid.lines.length - 1)] : undefined);
  const gridRowHeight = (i: number): number | undefined =>
    pf
      ? pf.grid.rows[i]
      : lc
        ? i === 0
          ? LINE_CLEARANCE_ROWS.heading
          : LINE_CLEARANCE_ROWS.line
        : cal
          ? i === 0
            ? cal.grid.head[0]
            : calLine(i - 1)
          : rep
            ? i === 0
              ? rep.grid.head[0]
              : repLine(i - 1)
            : undefined;
  const topTables = (layout.referenceTables ?? []).filter((t) => !placed.has(t.title));

  const mode = layout.rowMode;
  const qcForm = departmentOfDocument(doc.id, doc.formatNo) === "QC";
  // Whether lines may be added or removed is the registry's rule (engine/recordLines.ts, REQUIREMENTS §113): a sheet
  // with printed lines shows no Add Row and no bin; a free sheet keeps the lines the form prints.
  const linesRule = logRowsRule(layout);
  const canAddRows = editable && linesRule.canAdd;
  const canRemoveRows = editable && linesRule.canRemove && data.rows.length > linesRule.minLines;
  // A line put in between the others, by the "+" beside each (F/QC/11, REQUIREMENTS §233).
  const canInsertRows = canAddRows && doc.id === GSM_DOC;
  const rowTools = canRemoveRows || canInsertRows;
  // Every reading outside the band its paper prints: a column's, a tolerance box's, a line's specification, a box
  // against its tolerance (engine/printedBands.ts, REQUIREMENTS §111 rule 2). The judge is made again only when a
  // tolerance box changes, so a keystroke elsewhere redraws no line of the grid.
  const judge = judgeFor(layout, data.header);
  const outOfBand = outOfBandCount(layout, data);
  // F/QC/11's Pass/Fail and Sign. lines: one cell a plate (groupCellLines) - the printed lines they are, wherever lines
  // put in or taken off have moved them (REQUIREMENTS §233).
  const groupCells = layout.groupCellLines;
  const printedAt = (row: LogSheetRow, i: number): number => {
    const mode = layout.rowMode;
    if (mode.kind !== "fixedRows") return i;
    const printed = printedLineOf(layout, row, i);
    return printed ? mode.rows.indexOf(printed) : -1;
  };
  // An F/QC/11 test line put in (5, 6 …) shows its Index as the printed ones do: DCRS numbers it, nobody types it (§233).
  const printedRow = (row: LogSheetRow, i: number): Record<string, string | number | null> | undefined => {
    const printed = printedLineOf(layout, row, i);
    return doc.id === GSM_DOC && printed && Object.keys(printed).length === 0 && isGsmTestLine(row.parameter) ? { parameter: String(row.parameter) } : printed;
  };
  // F/QC/18's "On Glass surface" line under DRYING TEST: its Sr. No. and parameter merged with the line above (part 6).
  const joined = continuationsOf(layout, data.rows);
  const joinedLines = new Set(joined.keys());
  // A FORM THE PAPER PRINTS AS BOXES ALONE has no grid to draw — the Supplier
  // Registration Form is labelled lines and prose blocks from the top of page 1
  // to the bottom of page 3 (REQUIREMENTS §68). Drawing the empty table would
  // put a Sr. No. column on a form that has none.
  const hasGrid = layout.columns.length > 0;
  // ONE NUMBER PER LINE (REQUIREMENTS §102): a form that numbers its own lines (a "#" or "Sr.No."
  // column, F/HR/04's 01 to 10) gets no Sr. No. column of the sheet's, and on every other form a
  // printed line's words never repeat the Sr. No. beside them.
  const numbered = !numbersOwnLines(layout);
  // AN ENTRY OF TWO LINES (REQUIREMENTS §111): where the paper gives each entry a second line
  // (F/QC/12's "Deviation %"), the columns drawn on it are left out of the heading and drawn on
  // that line, under the column each names (engine/paperLayout.ts). Every other sheet: one line.
  const lines = gridLines(layout);
  const issuedFirst = issued ? gridLines(issued).first : undefined;
  // A COLUMN THE PLANT ADDS HAS A WIDTH ON THE PAPER TOO (engine/paperGridWidths.ts, 25-Oct-2026). The paper measures the
  // columns of its issued layout; once Edit format has changed the grid's columns they are laid out again to the paper's
  // width, each by its key, so an added column takes a share where the paper's fixed table drew it 0 mm wide.
  const paperLayout = paperCols ? getIssuedLogSheetLayout(layout.documentId) : undefined;
  const paperFirst = paperLayout ? gridLines(paperLayout).first : undefined;
  const gridCols =
    paperCols && paperLayout && paperFirst ? paperGridWidths(paperCols, paperFirst, lines.first, { paper: !numbersOwnLines(paperLayout), drawn: numbered }) : paperCols;
  // THE GRID'S PRINTED WIDTH WHERE ITS COLUMNS' ARE FIXED (LogColumn.printWidth, §309: F/PUR/03); 0 on every other sheet. A
  // column added by Edit format names none and takes its screen width.
  const printWidth = layout.columns.some((c) => c.printWidth) ? layout.columns.reduce((sum, c) => sum + (c.printWidth ?? c.width ?? 100), 0) : 0;
  // One answer across the paper's columns, their headings on a printed line (F/QC/25, §111 part 4); null on every other sheet.
  const answerAcross = answerAcrossOf(layout);
  // The paper's small tables, F-QC-14's checks two to a row (REQUIREMENTS §111, the review of 13-Oct-2026); null elsewhere.
  const panels = panelsOf(layout);
  // A photograph the paper prints under its table (F/QC/29's analysis report): added, kept and printed there.
  const setPhotos = (photos: SheetPhoto[]) => save({ ...data, photos });
  // Images uploaded to the record (§468): how many this format's records hold, 0 for a format without the button.
  const photoMax = uploadPhotoLimit(doc.id);
  // The boxes below the grid the sheet draws in its footer card: those the paper prints inside its small tables are drawn there.
  const footerGroups = footerGroupsBesideGrid(layout);
  // "Approved by (QA Manager) is the Verify step" is said only under a paper that prints such an approval and has no box for it (REQUIREMENTS §74, §111).
  const sayVerifyIsApproval = qcForm && !!layout.approvedOnVerify && !paperHasItsOwnApproval(layout);
  // The heading rows: the columns grouped into the runs the paper draws under
  // one spanning heading, and two rows instead of one where there is such a run.
  const headRuns = headingRuns(lines.first);
  // A group whose columns print no heading of their own is ONE heading over them (REQUIREMENTS §111, part 8):
  // F-QC-40.A prints "08:30 HRS" over the one cell its temperature and its humidity are written in. A sheet of free
  // lines keeps the columns' own headings, which name the box of a line a downloaded file holds (§81).
  const headless = (run: { group?: string; columns: LogColumn[] }) =>
    mode.kind !== "free" && run.group !== undefined && run.columns.every((c) => columnHeading(c) === "");
  const headRows = headRuns.some((r) => r.group !== undefined && !headless(r)) ? 2 : 1;
  // THE DAY IN THE SR. NO. COLUMN (REQUIREMENTS §111): F-QC-30 writes the record's date there on the
  // first line and nothing on the others; every other sheet numbers its lines.
  const recordDate = formatDisplayDate(record.headerBlock?.date ?? headerDefaults.date);
  // A SHEET OF FREE LINES says so on its grid (REQUIREMENTS §81): the list the
  // lines are, and — wherever a line can be added, now or once a signed-off
  // sheet is reopened for correction — that lines added to the downloaded
  // file become new lines here. Each heading names the box of a line it holds.
  const freeRows = mode.kind === "free";
  // PRINTED, ONLY THE LINES WRITTEN (the owner, 25-Oct-2026: "the user filled row are only should show and not whole
  // default format"): while a line of the register is written, a line nobody wrote stays on the screen, ready, and
  // leaves the printout (styles.css tr[data-empty-line]). A line written only in a fixed or worked-out column is unwritten.
  const writtenIn = (r: LogSheetRow): boolean =>
    layout.columns.some((c) => !c.fixed && !c.computed && r[c.key] !== null && r[c.key] !== undefined && String(r[c.key]).trim() !== "");
  const someWritten = freeRows && data.rows.some(writtenIn);
  // Entries of two lines say what the second is headed, so a downloaded file's "Deviation %" line is never read as a new entry (§111).
  const gridBind = freeRows
    ? { [BIND_TABLE_ATTR]: "rows", ...(superseded ? {} : { [BIND_APPEND_ATTR]: "1" }), ...(lines.second ? { [BIND_SECOND_LINE_ATTR]: lines.second.label } : {}) }
    : undefined;

  // THE BOXES ABOVE THE GRID. As many boxes to a line as the paper draws, where it says (F/QC/12's three rows of three,
  // REQUIREMENTS §111); otherwise as many as the screen holds. A phone takes them one under another (styles.css). A
  // group the paper heads (F/QC/06's LABEL STOCK) is drawn under its heading, and one the paper prints as a table (its
  // LABEL STOCK, Material × Face Material ...) as that table. A box the paper prints on the grid's top line (F/QC/25's
  // OID :- and Job Code:, §111 part 4) or inside its small tables (F-QC-14's inspectors) is drawn there, not here. Where
  // the paper prints its boxes above its paragraph (F/QC/15-A to G's machine box, the review of 13-Oct-2026) they come first.
  const boxesFirst = !!layout.boxesAboveInstructions;
  const wordsAbove = (layout.instructions?.length ?? 0) > 0 || topTables.length > 0;
  const headerBoxes = (lc ? [] : boxGroupsBesideGrid(layout)).map((group, gi) =>
    group.lead ? (
      <BoxLine key={gi} group={group} minWidth={200} section="sheet-boxes" className={!boxesFirst && wordsAbove ? "mt-3" : ""} paper={pf ? paperGridOf(pf, "head") : cal ? { kind: "calib", cols: cal.boxes.cols, rows: cal.boxes.rows, gap: 0 } : undefined}>
        {group.boxes.map(({ field, index }) => (
          <React.Fragment key={field.key}>
            {pf && field.paperColumn && field.paperColumn > 1 && Array.from({ length: (field.paperColumn - 1) * 2 }, (_, k) => <span key={k} className="pf-blank" aria-hidden="true" />)}
            {headerBox(field, index)}
          </React.Fragment>
        ))}
      </BoxLine>
    ) : (
      <PrintedGroup key={gi} area="header" group={group} className={gi > 0 || (!boxesFirst && wordsAbove) ? "mt-3" : ""} paper={pf?.headMore ? paperGridOf(pf, "head-more") : undefined}>
        {group.boxes.map(({ field, index }, bi) => headerBox(field, index, inBoxTable(group, bi)))}
      </PrintedGroup>
    )
  );

  // A sheet whose paper writes its headings in its own letters prints them so (REQUIREMENTS §111, part 4): a
  // certificate's "Length(mm)", which the sheet's capitals made "LENGTH(MM)".
  const rootClass = ["paper-sheet", asIssued ? "notranslate" : "", layout.headingsAsPrinted ? "headings-as-printed" : ""].filter(Boolean).join(" ");
  // THE SHEET AS A PRINTED PAGE (REQUIREMENTS §117, the owner, 16-Oct-2026): three parts — the header block, the body,
  // and the paper's foot lines (its text below the grid, its boxes below the grid, its text at the foot). Printed, the
  // parts are a table's header, body and footer groups (styles.css, "Print"), so the header block and the foot stand
  // on every page a long sheet runs to; on screen they are plain blocks. The paper's text below the grid is a foot
  // line unless the paper prints a photograph or a chart under it (F/QC/29), which keep their place in the body.
  // THE PAPER'S PARAGRAPHS AS THIS RECORD WORDS THEM (REQUIREMENTS §135): each line the format's until it is typed over here.
  const recordWords = (part: "instructions" | "notesBelow" | "notesAtFoot", lines: readonly string[]): string[] => lines.map((line, i) => data.words?.[part]?.[i] ?? line);
  // A REFERENCE TABLE'S WORDS AS THIS RECORD WORDS THEM (REQUIREMENTS §188): each heading and cell the format's until it is
  // typed over here — F/PUR/05's criteria tables among them.
  const tableWords = (t: ReferenceTable): { columns: string[]; rows: string[][] } => {
    const own = data.words?.tables?.[t.title];
    return {
      columns: t.columns.map((c, i) => own?.columns?.[i] ?? c),
      rows: t.rows.map((r, ri) => r.map((cell, ci) => own?.rows?.[ri]?.[ci] ?? cell)),
    };
  };
  const setTableWord = (t: ReferenceTable, ri: number | "head", ci: number, words: string) => {
    const now = tableWords(t);
    const next =
      ri === "head"
        ? { columns: now.columns.map((c, i) => (i === ci ? words : c)), rows: now.rows }
        : { columns: now.columns, rows: now.rows.map((r, i) => (i === ri ? r.map((cell, j) => (j === ci ? words : cell)) : r)) };
    save({ ...data, words: { ...data.words, tables: { ...data.words?.tables, [t.title]: next } } });
  };
  const setWords = (part: "instructions" | "notesBelow" | "notesAtFoot", lines: readonly string[], index: number, words: string) =>
    save({ ...data, words: { ...data.words, [part]: recordWords(part, lines).map((line, i) => (i === index ? words : line)) } });
  const notesBelow =
    layout.notesBelow && layout.notesBelow.length > 0 ? (
      <NotesBelow lines={recordWords("notesBelow", layout.notesBelow)} editable={editable} onLine={(i, w) => setWords("notesBelow", layout.notesBelow!, i, w)} />
    ) : null;
  const footHoldsNotes = !layout.photoBelowGrid && !(layout.charts?.length ?? 0);
  const headerProps = {
    doc: doc,
    // The title as the paper prints it, unless the plant has renamed the format since (REQUIREMENTS §111).
    title: layout.paperTitle && !formatEditFor(doc.id)?.name ? layout.paperTitle : undefined,
    // The paper's letters, its lines under the company's name and its own letterhead in place of the company's
    // line (F/QC/25), before the title, as the paper prints them (REQUIREMENTS §111 part 6).
    titleAsPrinted: layout.titleAsPrinted,
    underCompany: layout.underCompany,
    letterhead: letterhead ? <div className="doc-letterhead"><PrintedTable table={letterhead} /></div> : undefined,
    pageLabel: record.headerBlock?.page ?? headerDefaults.page,
    revision: superseded ? { no: superseded.revisionNo, date: superseded.revisionDate } : undefined,
    edit: headerEdit,
    language: lang,
    numberNotPrinted: !!layout.numberNotPrinted,
    printedWithNumber: layout.printedWithNumber,
    // The line clearances print the company as their paper spells it (§370); every other sheet, the owner's one name (§87).
    companyName: lc ? LINE_CLEARANCE_COMPANY : undefined,
    lineClearance: lc
      ? {
          machine: (() => {
            const at = layout.headerFields.findIndex((f) => f.key === "machineName");
            return at >= 0 ? headerBox(layout.headerFields[at], at) : null;
          })(),
          cols: [lc.cols.slice(0, 4), lc.cols.slice(4, 9), lc.cols.slice(9)].map((g) => g.reduce((a, b) => a + b, 0)),
          machineWidth: LINE_CLEARANCE_MACHINE_WIDTH,
        }
      : undefined,
  };
  // The paper's boxes below its grid (lot status, the signatures): the page's foot on a screen form, the body's last block on a framed page.
  const footerCard = (footerGroups.length > 0 || sayVerifyIsApproval) && (
        <div className="card mt-4">
          <div className="card-pad">
            {/* Lines (or a table) the paper prints across the sheet above a box start a group of their
                own, drawn under them: F/MNT/08's hand-over in the paper's two columns (REQUIREMENTS §93), a
                certificate's COATING, FINISHING and TOLERANCE (§111); every other form's boxes are as they were. */}
            {footerGroups.map((group, gi) =>
              group.lead ? (
                <BoxLine key={gi} group={group} minWidth={220} paper={pf ? paperGridOf(pf, group.boxes[0]?.field.key === "lotStatus" ? "lot" : "sign") : undefined}>
                  {group.boxes.map(({ field, index }) => footerBox(field, index))}
                </BoxLine>
              ) : (
                <PrintedGroup key={gi} area="footer" group={group} className={gi > 0 ? "mt-3" : ""} paper={pf ? paperGridOf(pf, group.boxes[0]?.field.key === "lotStatus" ? "lot" : "sign") : undefined}>
                  {group.boxes.map(({ field, index }, bi) => footerBox(field, index, inBoxTable(group, bi)))}
                </PrintedGroup>
              )
            )}
            {/* The QA Manager's approval is a QC form's own box, so the line
                about it belongs under QC forms only: under a Maintenance or a
                Purchase footer it named a signature those forms do not have
                (REQUIREMENTS §74). */}
            {/* ...and only where the form has no APPROVED BY box of its own to write it in (§111), no box of the QA
                Manager's own (F/QC/25's "Sign By (QA Manager)") and does not print that it needs no signature (the
                certificates of analysis' "IT DOES NOT REQUIRE A SIGNATURE."): there the line named an approval the
                paper does not have. */}
            {/* ...and, since the review of 13-Oct-2026, only under a paper that prints an approval DCRS stamps on Verify
                (approvedOnVerify: F/QC/34, /35, /37): F-QC-14 and F/QC/13 print none, and the line named one. */}
            {sayVerifyIsApproval && (
              <div className={`text-xs text-muted no-print${footerGroups.length > 0 ? " mt-3" : ""}`}>
                "Approved by (QA Manager)" on the paper form is the <strong>Verify</strong> step here — the verifier's name and time are stamped automatically.
              </div>
            )}
          </div>
        </div>
      );
  // THE PAPER AS ITS OWN WORD TABLE (§117 round 2): the certificates of analysis, row by row, on one portrait page. The
  // record's boxes are the cells' boxes (the same SheetBox, bound as everywhere: the downloads read them so), its colour
  // lines the PRINTING cells; the header's company and title are typed over in the letterhead; the format's number,
  // which this paper does not print, is shown on the screen only, to be typed over there (REQUIREMENTS §86).
  if (pt) {
    const fieldAt = (key: string): { field: LogHeaderField; index: number; footer: boolean } | null => {
      const hi = layout.headerFields.findIndex((f) => f.key === key);
      if (hi >= 0) return { field: layout.headerFields[hi], index: hi, footer: false };
      const fi = (layout.footerFields ?? []).findIndex((f) => f.key === key);
      return fi >= 0 ? { field: layout.footerFields![fi], index: fi, footer: true } : null;
    };
    const paperBox = (key: string, cell: PaperCell): React.ReactNode => {
      // A row the person put in a table of boxes (§246): a box of their own, its words the row's.
      if (isExtraBox(key)) {
        const t = listTables(layout).find((x) => shownRows(data, x).includes(key));
        return headerBox({ key, label: t ? rowWords(data, t, key) || "Added row" : "Added row", type: "text" }, -1, true);
      }
      const at = fieldAt(key);
      if (!at) return null;
      // A box written inside the paper's sentence (the retest date) is drawn by the sentence; its words are the cell's.
      const field = at.field.inSentence ? { ...at.field, inSentence: undefined } : at.field;
      if (cell.lines && field.type === "text") {
        return (
          <div className={`field field-in-table pt-lines${boxOutOfBand(at.field, data.header) ? " field-out-of-band" : ""}`} data-box={field.key}>
            <textarea
              className="input input-sm"
              {...bindProps(logHeaderBind(field))}
              aria-label={field.label}
              rows={2}
              disabled={!editable}
              value={data.header?.[field.key] ?? ""}
              onChange={(e) => onBox(field.key, e.target.value)}
            />
          </div>
        );
      }
      // F/SYS/10's NC Finding: a common hygiene NC picked writes it and brings its clause, root cause and actions; a box
      // the auditor typed stays (REQUIREMENTS §478). The picker never prints.
      if (doc.id === "sys-audit-nc" && key === "ncFindingStatement") {
        return (
          <div className="hygiene-nc">
            {at.footer ? footerBox(field, at.index, true) : headerBox(field, at.index, true)}
            {editable && (
              <select
                className="input input-sm hygiene-nc-pick no-print"
                data-action="hygiene-nc"
                aria-label="Pick a common hygiene NC"
                value=""
                onChange={(e) => {
                  const fill = hygieneNcFill(data.header ?? {}, e.target.value);
                  if (fill) save({ ...data, header: { ...data.header, ...fill } as LogSheetData["header"] });
                }}
              >
                <option value="">+ Pick a hygiene NC (fills root cause and actions)</option>
                {HYGIENE_NCS.map((n) => (
                  <option key={n.label} value={n.label}>
                    {n.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      }
      return at.footer ? footerBox(field, at.index, true) : headerBox(field, at.index, true);
    };
    const paperGridCell = (line: number, key: string, cell?: PaperCell): React.ReactNode => {
      const row = data.rows[line];
      // A name, machine or supplier typed on the paper fetches the rest of its line when the box is left, as on every grid
      // (F/HR/10, REQUIREMENTS §331).
      const personCol = fetching && link?.where === "rows" && link.nameField === key;
      const machineCol = eqFetching && eqLink?.where === "rows" && eqLink.idField === key;
      const supplierCol = supFetching && supLink?.where === "rows" && supLink.idField === key;
      const trainerCol = doc.id === TRAINING_CALENDAR_ID && key === "source" && editable;
      const ci = layout.columns.findIndex((c) => c.key === key);
      if (!row || ci < 0) return null;
      const c = layout.columns[ci];
      const fixedRow = printedLineOf(layout, row, line);
      const col = effectiveColumn(c, fixedRow);
      // A cell read from another document is a link to the record it was read from, as on the grid (F/MNT/03's Actuals
      // read from F/MNT/02, drawn as the owner's paper since §351): words, never a box.
      if (c.linkedFrom) {
        return (
          <div className="pt-box">
            <LinkedCell colKey={key} from={c.linkedFrom} cell={rowLinks?.get(row.id)?.[key]} />
          </div>
        );
      }
      // (a printed cell's lines the paper underlines, F-QC-14's specification under each check's name)
      // ...typed over on the record while it can be written on (REQUIREMENTS §135), drawn as the paper draws them.
      if (col.fixed) {
        const words = documentTextIn(printedCell(row, key, fixedRow), lang);
        if (trainerCol) {
          return (
            <EditableWords className="pt-words" shown={String(words ?? "")} editable={editable} onChange={(w) => onCell(row.id, key, trainerWithPost(w))} label={c.label}>
              {withUnderlinedLines(words, cell?.ul)}
            </EditableWords>
          );
        }
        return (
          <EditableWords className="pt-words" shown={String(words ?? "")} editable={editable} onChange={(w) => onCell(row.id, key, w)} label={c.label}>
            {withUnderlinedLines(words, cell?.ul)}
          </EditableWords>
        );
      }
      // A worked-out cell (F/QC/17's Difference) reads as words, never a box, and says it is worked out (not bound) —
      // unless its format lets it be typed over (REQUIREMENTS §188).
      if (col.computed && !col.typable) {
        const v = row[key];
        return (
          <div className={`pt-box${judge(row, c, fixedRow) ? " cell-out-of-band" : ""}`}>
            <span className="cell-text notranslate" translate="no" data-computed={key}>
              {v === null || v === undefined ? "" : String(v)}
            </span>
          </div>
        );
      }
      if (cell?.lines && pt.ownWords && col.type === "text") {
        return (
          <div className={`field field-in-table pt-lines${judge(row, c, fixedRow) ? " cell-out-of-band" : ""}`}>
            <textarea
              className="input input-sm"
              {...bindProps(logCellBind(row, line, col, logRowName(row, layout.columns)))}
              aria-label={c.label}
              rows={2}
              disabled={!(editable && writable(col))}
              value={String(row[key] ?? "")}
              onChange={(e) => onCell(row.id, key, e.target.value)}
              onBlur={personCol ? (e) => onPersonBlur(row.id, e.target.value) : machineCol ? (e) => onMachineBlur(row.id, e.target.value) : supplierCol ? (e) => onSupplierBlur(row.id, e.target.value) : trainerCol ? (e) => onTrainerLeft(row.id, e.target.value) : undefined}
            />
          </div>
        );
      }
      return (
        <div className={`pt-box${judge(row, c, fixedRow) ? " cell-out-of-band" : ""}`}>
          <CellInput
            col={col}
            tick={tickCell(col, row)}
            bind={bindProps(logCellBind(row, line, col, logRowName(row, layout.columns)))}
            issuedLabel={issued?.columns[ci]?.label ?? c.label}
            value={row[key]}
            editable={editable && writable(col)}
            onChange={(v) => onCell(row.id, key, v)}
            employees={employeeNames}
            list={personCol ? "hr-master-people" : machineCol ? "equipment-machines" : supplierCol ? SUPPLIER_NAMES_LIST : (qcNameLists(doc.id, row, lists)?.[key] ?? c.list)}
            onBlur={personCol ? (v) => onPersonBlur(row.id, v) : machineCol ? (v) => onMachineBlur(row.id, v) : supplierCol ? (v) => onSupplierBlur(row.id, v) : trainerCol ? (v) => onTrainerLeft(row.id, v) : undefined}
          />
        </div>
      );
    };
    // The header's words as this paper prints them: the company in the paper's own letters (the owner's name for it,
    // "Gujarat Print Pack Publications Pvt Ltd", unless the plant has renamed it), the title as the paper sets it.
    const companyWords = headerEdit?.values.companyName ?? doc.companyName ?? COMPANY.shortName;
    const titleWords = documentTextIn(headerProps.title ?? doc.name, lang);
    const revisionNo = superseded ? superseded.revisionNo : (headerEdit?.values.revisionNo ?? doc.revisionNo);
    const revisionDate = superseded ? superseded.revisionDate : (headerEdit?.values.revisionDate ?? doc.revisionDate);
    // A register drawn as its paper (PaperTable.lines): the record's lines are its boxes, Add Row and a line's bin on the
    // screen as on every free sheet (engine/recordLines.ts says whether lines may be added or removed).
    const ptLinesRule = logRowsRule(layout);
    const ptCanAdd = !!pt.lines && editable && ptLinesRule.canAdd;
    const ptCanRemove = !!pt.lines && editable && ptLinesRule.canRemove && data.rows.length > ptLinesRule.minLines;
    const ptParts: PaperTableParts = {
      form: pt,
      layout,
      rowCount: data.rows.length,
      pageBreaks,
      // (a month printed on two pages, its 16th starting the second: F/PRD/11, §417)
      pageStarts: layout.printPages
        ? data.rows.flatMap((r, i) => (i > 0 && String(r.date ?? "").slice(8, 10) === "16" && String(data.rows[i - 1]?.date ?? "").slice(8, 10) !== "16" ? [i] : []))
        : undefined,
      printBreaks,
      styled: !!styledAs,
      removeLine: ptCanRemove ? (line: number) => { const r = data.rows[line]; if (r) removeRow(r.id); } : undefined,
      insertLine:
        ptCanAdd && pt.ownWords
          ? (line: number) => {
              const rows = [...data.rows];
              rows.splice(line + 1, 0, newRow(layout, data.rows, generateId("row")));
              save({ ...data, rows });
            }
          : undefined,
      words: { companyName: companyWords, title: titleWords, formatNo: headerEdit?.values.formatNo ?? doc.formatNo, revisionNo, revisionDate: dottedDate(revisionDate), page: headerProps.pageLabel },
      edit: headerEdit,
      box: paperBox,
      gridCell: paperGridCell,
      value: (key: string) => String(data.header?.[key] ?? ""),
      // A table of boxes' rows the record's own (§246): its words typed over, a row put in or taken off.
      rowWords: (table: string, key: string, words: string) => (
        <EditableWords shown={words} editable={editable} onChange={(w) => setHeadingWords(`label:${key}`, w)} label={`The words of the row ${words || "(new)"}`}>
          {words}
        </EditableWords>
      ),
      // The HR papers: every printed word typed over where it stands, kept on this record by its place (REQUIREMENTS §275).
      printed: pt.ownWords
        ? (place: string, own: string, drawn: React.ReactNode) => {
            const key = `paper:${place}`;
            const words = headingWords(key, own);
            return (
              <EditableWords className="pt-words" shown={words} editable={editable} onChange={(w) => setHeadingWords(key, w)} label={own}>
                {words === own ? drawn : words}
              </EditableWords>
            );
          }
        : undefined,
      // A chart the paper draws in its own place, from this record's figures (PaperCell.chart, F/MKT/04, §372).
      chart: (n: number, titled: boolean) => (layout.charts?.[n] ? <SheetChart chart={layout.charts[n]} data={data} onPaper title={titled} /> : null),
      holds: (line: number, col: string) => String(data.rows[line]?.[col] ?? "").trim() !== "",
      cellText: (line: number, col: string) => String(data.rows[line]?.[col] ?? ""),
      calc: (line: number, of: string, times: number) => {
        const v = data.rows[line]?.[of];
        return v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? "" : String(Number(v) * times);
      },
      fyMonth: (month: number) => {
        // The sheet's own twelve months, from the period it says ("01.04.2026 ~ 31.03.2027"), else from its date.
        const named = /(\d{4})/.exec(String(data.header?.period ?? ""))?.[1];
        const due = record.dueDate;
        const fromDate = Number(due.slice(5, 7)) >= 4 ? Number(due.slice(0, 4)) : Number(due.slice(0, 4)) - 1;
        const start = named ? Number(named) : fromDate;
        const names = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
        return `${names[month]}-${String((month > 8 ? start + 1 : start) % 100).padStart(2, "0")}`;
      },
      pick: (p, line) => {
        const row = p.col && line !== undefined ? data.rows[line] : undefined;
        const held = p.box ? data.header?.[p.box] : row?.[p.col!];
        const on = p.many ? listHolds(held, p.value) : String(held ?? "") === p.value;
        const can = editable && (!!p.box || !!row);
        const set = () => {
          const next = p.many ? listToggled(held, p.value) : on ? (p.off ?? "") : p.value;
          if (p.box) onBox(p.box, next);
          else if (row) onCell(row.id, p.col!, next);
        };
        return (
          <span
            className={`pt-pick pt-pick-${p.mark}${p.after ? " pt-pick-after" : ""}${on ? " is-on" : ""}`}
            role={can ? "button" : undefined}
            tabIndex={can ? 0 : undefined}
            aria-pressed={can ? on : undefined}
            aria-label={p.word || p.value}
            data-pick={p.value}
            onClick={can ? set : undefined}
            onKeyDown={
              can
                ? (e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      set();
                    }
                  }
                : undefined
            }
          >
            {p.word}
          </span>
        );
      },
      addRow: editable
        ? (table: string, after: string) => {
            const t = listTables(layout).find((x) => x.first === table);
            if (t) save(withRowAdded(data, t, after, `${EXTRA_BOX}${generateId("box")}`));
          }
        : undefined,
      removeRow: editable
        ? (table: string, key: string) => {
            const t = listTables(layout).find((x) => x.first === table);
            if (t && shownRows(data, t).length > 1) save(withRowRemoved(data, t, key));
          }
        : undefined,
      paperRow:
        editable && pt.ownWords && ptFormed
          ? {
              add: (key: string) => save(paperRowAdded(ptFormed, data, key, generateId("row"), ptLinesRule.canAdd ? () => newRow(layout, data.rows, generateId("row")) : undefined)),
              remove: (key: string) => save(paperRowRemoved(ptFormed, data, key)),
            }
          : undefined,
    };
    // Where the paper stands on its printed page, and how much bigger it is drawn there (PaperTable.fillA4: F/QC/17; and
    // every paper of a document that fills its page, REQUIREMENTS §194 - the QC papers).
    const ptFill = !!pt.fillA4 || printFillOf(doc) === "page";
    const ptPrint = paperTablePrint(pt, ptFill, (key) => String(data.header?.[key] ?? ""));
    return (
      <div
        className={`${rootClass} paper-table-sheet`}
        translate={asIssued ? "no" : undefined}
        data-bind-record={record.id}
        data-format-styles={styledAs}
        data-paper={pt.page}
        data-paper-left={ptPrint.left}
        data-sheet={doc.id}
        data-paper-form="table"
        data-paper-own={pt.ownWords ? "" : undefined}
        data-fill-a4={ptFill ? "" : undefined}
        data-paper-paged={pt.ownWords && (pageBreaks?.length || [...pt.head, ...pt.body].some((r) => r.pb)) ? "" : undefined}
        data-paper-pages={pageBreaks?.length ? pageBreaks.length + 1 : undefined}
        data-paper-flows={pt.flows || pt.lines ? "" : undefined}
        data-paper-read={pt.readFit ? "" : undefined}
        style={{ "--pt-left": String(ptPrint.left), "--pt-top": String(ptPrint.top), ...(ptFill ? { "--pt-print-scale": String(ptPrint.scale) } : {}) } as React.CSSProperties}
      >
        {/* The working tool that fetches a person: on the screen, above the paper, never part of it (REQUIREMENTS §275). */}
        {doc.id === "hr-job-responsibility" && isDraftJobRole(data.header?.position) && isEditableStatus(record.status) && (
          <div className="card mt-4 no-print" data-section="job-role-draft" style={{ borderStyle: "dashed" }}>
            <div className="card-pad text-sm">
              <strong>Draft for HR to check.</strong> The company's F/HR/07 files do not describe this role, so these responsibilities were written by DCRS. Check and change them before this sheet is submitted and signed.
            </div>
          </div>
        )}
        {qcNamesBar}
        {doc.id === DOCUMENT_CHANGE_ID && editable && <DocumentChangeFill key={`change-${record.id}`} layout={layout} data={data} onChange={save} />}
        {doc.id === AUDIT_NC_ID && !record.isDemo && <NcDocumentChangeButton recordId={record.id} />}
        {doc.id === DOCUMENT_CHANGE_ID && editable && <ControlledDocumentsList />}
        {pt.ownWords && fetching && link && <HrMasterFetch key={record.id} link={link} layout={layout} data={data} onChange={save} newRowId={() => generateId("row")} record={record} />}
        {masterDialog}
        {/* A Purchase paper fetches its supplier from Purchase Master Data as the sheet did (§187, §191, §192; drawn as the paper, §353):
            the working tools above the paper, never part of it (data-no-mark: no box of the record's). */}
        {supLink && (
          <div className="no-print" data-no-mark="">
            {supFetching && (
              <SupplierFetch key={`sup-${record.id}`} link={supLink} layout={layout} data={data} onChange={save} newRowId={() => generateId("row")} canOpenList={purchaseMasterOpenable()} />
            )}
            {supFetching && doc.id === "pur-supplier-registration" && <SupplierFormImport key={`form-${record.id}`} layout={layout} data={data} onChange={save} />}
            {doc.id === "pur-supplier-registration" && purchaseMasterHeld() && <SupplierAgreementCard key={`agreement-${record.id}`} recordId={record.id} data={data} editable={editable} />}
            {/* ...and its valid-upto date (§192), which F/PUR/01's paper has no place for: written here, under the card, never printed. */}
            {pt.offPaper?.includes("agreementValidUpto") &&
              (() => {
                const at = fieldAt("agreementValidUpto");
                return at ? (
                  <div className="card mb-4" data-section="paper-off-boxes">
                    <div className="card-pad">{at.footer ? footerBox(at.field, at.index) : headerBox(at.field, at.index)}</div>
                  </div>
                ) : null;
              })()}
            {supFetching && <SupplierNameList />}
          </div>
        )}
        {plainTwin &&
          createPortal(
            <div className="paper-plain-twin" {...{ [PLAIN_TWIN_ATTR]: record.id }}>
              <LogSheetRecordView doc={doc} record={record} editable={editable} onChange={onChange} lists={lists} header={header} asPlainTwin />
            </div>,
            document.body
          )}
        {/* The top margin of every printed page, where the paper draws each page's head itself (REQUIREMENTS §277). */}
        {pt.ownWords && (!!pageBreaks?.length || [...pt.head, ...pt.body].some((r) => r.pb)) && <div className="pt-page-top" aria-hidden="true" />}
        <div className="paper-head">
          {pt.pageFrame && <div className={`pt-page-frame${pt.pageFrame.double ? " pt-page-frame-double" : ""}`} aria-hidden="true" style={paperFrameStyle(pt, ptPrint)} />}
          <div className="doc-header doc-header-paper">
            <div className="doc-letterhead">
              <PaperTablePart part="head" parts={ptParts} />
            </div>
            {/* The format's own number, revision and page: not on this paper, so never printed; typed over here (§86). */}
            {pt.numberOffPaper && (
              <div className="meta-row pt-number-strip no-print" data-section="number-off-paper">
                <div className="meta-cell">
                  <span className="k">Format No.</span>
                  <span className="v notranslate" translate="no">
                    <HeaderWord field="formatNo" edit={headerEdit}>
                      {ptParts.words.formatNo}
                    </HeaderWord>
                  </span>
                </div>
                <div className="meta-cell">
                  <span className="k">Rev No.</span>
                  <span className="v notranslate" translate="no" data-revision={superseded ? superseded.revisionNo : undefined}>
                    <HeaderWord field="revisionNo" edit={headerEdit}>
                      {revisionNo}
                    </HeaderWord>
                  </span>
                </div>
                {revisionDate && (
                  <div className="meta-cell" data-meta="revision-date">
                    <span className="k">Rev Date</span>
                    <span className="v notranslate" translate="no">
                      <HeaderWord field="revisionDate" edit={headerEdit}>
                        {formatDisplayDate(revisionDate)}
                      </HeaderWord>
                    </span>
                  </div>
                )}
                {headerProps.pageLabel && (
                  <div className="meta-cell">
                    <span className="k">Page No.</span>
                    <span className="v notranslate" translate="no">
                      <HeaderWord field="page" edit={headerEdit}>
                        {headerProps.pageLabel}
                      </HeaderWord>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="paper-body">
          {headerPanel}
          {/* F/MNT/02's next planned PM and F/MNT/03's notice of where its Actuals come from (§351: on the screen, as above the grid). */}
          {pmPlanLine && <PmPlanLine line={pmPlanLine} />}
          {pmLines && <PmLinkNotice lines={pmLines} />}
          {superseded && (
            <div className="card mt-4 no-print" data-superseded-revision={superseded.revisionNo}>
              <div className="card-pad text-sm">
                Filled on Rev {superseded.revisionNo} of this format ({formatDisplayDate(superseded.revisionDate)}), which Rev {doc.revisionNo} has since replaced. It is shown as it was
                written, on the revision it was written on, and is kept as it is.
                {superseded.note ? ` ${superseded.note}` : ""}
              </div>
            </div>
          )}
          {outOfBand > 0 && (
            <div className="card mt-4 no-print" style={{ borderColor: "var(--color-warning)", background: "var(--color-warning-bg)" }}>
              <div className="card-pad text-sm">
                <FiAlertTriangle size={13} style={{ verticalAlign: -2 }} /> {outOfBand} reading{outOfBand === 1 ? " is" : "s are"} outside the printed acceptance band (highlighted).{" "}
                {layout.columns.some((c) => c.toleranceFrom)
                  ? "The line Fails: report it to the QA manager, as the calibration procedure says, and keep the device out of use until it is put right."
                  : "Add a remark explaining the deviation and inform the shift in-charge."}
              </div>
            </div>
          )}
          <PaperTablePart part="body" parts={ptParts} />
          {/* (the note is not on the owner's paper: on the screen only, §351) */}
          {pmLines && (
            <div className="text-xs text-muted mt-2 no-print" data-section="pm-actuals-note">
              Actual dates read from F/MNT/02 on {formatDisplayDate(todayISO())}; * marks a PM whose F/MNT/02 is not yet Verified.
            </div>
          )}
          {ptCanAdd && (
            <button className="btn btn-secondary btn-sm mt-2 no-print" onClick={addRow}>
              <FiPlus size={13} /> Add Row
            </button>
          )}
          {linesBackButton}
          {editable && !!data.words?.paperRows?.removed?.length && (
            <button className="btn btn-secondary btn-sm mt-2 no-print" data-action="restore-paper-rows" onClick={() => save(paperRowsBack(data))} style={{ marginLeft: 8 }}>
              <FiRotateCcw size={13} /> Bring back deleted rows ({data.words.paperRows.removed.length})
            </button>
          )}
        </div>
        <div className="paper-foot">
          <PaperTablePart part="foot" parts={ptParts} />
        </div>
        {pt.ownWords && <div className="paper-page-foot" aria-hidden="true" />}
        {/* Images a person uploads to the record (§468, F/QC/13): under the paper on the screen, never printed on it. */}
        {photoMax > 0 && <SheetPhotos photos={data.photos ?? []} editable={editable} onChange={setPhotos} max={photoMax} upload />}
        {doc.id === "hr-job-responsibility" && (
          <datalist id={JOB_ROLES_LIST}>
            {JOB_ROLES.map((r) => (
              <option key={r.key} value={r.title} />
            ))}
          </datalist>
        )}
        {customerNames}
        <datalist id="log-sheet-employees">
          {employees.map((e) => (
            <option key={e.id} value={e.name} />
          ))}
        </datalist>
        <QcPeopleList />
        {/* F/SYS/06's auditors to pick from (§470). */}
        {[...layout.headerFields, ...(layout.footerFields ?? []), ...layout.columns].some((f) => f.list === INTERNAL_AUDITORS_LIST) && (
          <datalist id={INTERNAL_AUDITORS_LIST}>
            {INTERNAL_AUDITORS.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}
        {/* ...and its auditees (§472, the Auditor's Name boxes too, §473). */}
        {[...layout.headerFields, ...layout.columns].some((c) => c.list === INTERNAL_AUDITEES_LIST) && (
          <datalist id={INTERNAL_AUDITEES_LIST}>
            {INTERNAL_AUDITEES.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}
        {/* F/SYS/05's six departments, on F/SYS/06's Function and F/SYS/10's Dept. / Area / Function (§473). */}
        {[...layout.headerFields, ...layout.columns].some((c) => c.list === AUDIT_DEPARTMENTS_LIST) && (
          <datalist id={AUDIT_DEPARTMENTS_LIST}>
            {AUDIT_SCHEDULE_DEPARTMENTS.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}
        {/* ...and N.A. / Nil / Closed on its audit summary's counts and Status (§477). */}
        {layout.columns.some((c) => c.list === AUDIT_NC_STATES_LIST) && (
          <datalist id={AUDIT_NC_STATES_LIST}>
            {AUDIT_NC_STATES.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}
        {trainingBox && (
          <datalist id={TRAININGS_LIST}>
            {trainings.map((t) => (
              <option key={`${t.topic}|${t.date}`} value={trainingLabel(t)} />
            ))}
          </datalist>
        )}
        {!pt.ownWords && <div className="text-xs text-faint mt-3 no-print">Specimen source: {layout.specimenSource}</div>}
      </div>
    );
  }
  return (
    <FormatStyled.Provider value={!!styledAs}>
    <div
      className={rootClass}
      translate={asIssued ? "no" : undefined}
      data-format-styles={styledAs}
      data-bind-record={record.id}
      data-paper={layout.paper ?? (frame ? "portrait" : lc ? "landscape" : undefined)}
      data-print-words={layout.printWordsAll ? "all" : undefined}
      data-one-page={layout.onePage ? "" : undefined}
      data-print-pages={layout.printPages ? String(layout.printPages) : undefined}
      data-paper-left={cal ? cal.left : undefined}
      data-frame={frame ? "" : undefined}
      data-sheet={doc.id}
      data-foot={layout.footOnce ? "once" : undefined}
      data-paper-form={pf ? "incoming" : lc ? "lineclear" : cal ? "calib" : rep ? "report" : undefined}
      style={
        lc
          ? ({ "--lc-w": `calc(${lcWidth} * var(--u))` } as React.CSSProperties)
          : pf
            ? ({ "--pf-lh": `calc(${pf.lh} * var(--u))`, "--pf-par": `calc(${pf.par} * var(--u))`, "--pf-sr": `calc(${pf.sr} * var(--u))` } as React.CSSProperties)
            : cal
              ? (calibrationStyle(cal) as React.CSSProperties)
              : undefined
      }
    >
      {qcNamesBar}
      {/* DCRS's own word on keeping the sheet (REQUIREMENTS §183): on the screen only, never on the paper or in a download. */}
      {(layout.screenNotes?.length ?? 0) > 0 && (
        <div className="no-print text-xs text-muted mb-2" data-section="screen-notes">
          {layout.screenNotes!.map((line, i) => (
            <p key={i} className="mb-1">
              {line}
            </p>
          ))}
        </div>
      )}
      <div className="paper-head">
      {/* The calibration papers print no number row at their head: their number stands at the foot (the owner, 30-Oct-2026). */}
      <DocumentHeader {...headerProps} frame={frame} numberRow={!cal} />
      </div>
      <div className="paper-body">
      {headerPanel}
      {/* F/QC/12: the week's readings filled with the standard weights, each line to be confirmed by the person who saw the
          scale show them — or the reading it did show typed over (engine/nominalFill.ts READINGS_TO_CONFIRM). Not printed. */}
      {toConfirm.length > 0 && (
        <div className="card mt-4 no-print" data-section="readings-to-confirm" style={{ borderColor: "var(--color-info)", background: "var(--color-info-bg)" }}>
          <div className="card-pad text-sm">
            <div className="mb-2">
              <strong>Readings filled automatically on the week's date</strong> (within the Acceptable Tolerance, Pass). Place each weight on the scale:
              if it shows the same, press <em>Confirm</em>; if it shows something else, type that figure in the Tested Value box. The
              sheet can be submitted once every line is confirmed.
            </div>
            {toConfirm.map((r) => (
              <div key={r.id} className="flex items-center gap-2 wrap mb-1">
                <span>
                  Line {r.date ? formatDisplayDate(String(r.date)) : data.rows.indexOf(r) + 1}: {String(r.testedValue3 ?? "")}, {String(r.testedValue4 ?? "")}, {String(r.testedValue5 ?? "")}
                </span>
                <button type="button" className="btn btn-primary btn-sm" data-action="confirm-readings" onClick={() => confirmReadings(r.id)}>
                  The scale showed these values — confirm
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* A page kept on the revision it was written on says so (REQUIREMENTS §74). */}
      {superseded && (
        <div className="card mt-4 no-print" data-superseded-revision={superseded.revisionNo}>
          <div className="card-pad text-sm">
            Filled on Rev {superseded.revisionNo} of this format ({formatDisplayDate(superseded.revisionDate)}), which Rev {doc.revisionNo} has since replaced. It is
            shown as it was written, on the revision it was written on, and is kept as it is.
            {superseded.note ? ` ${superseded.note}` : ""}
          </div>
        </div>
      )}

      {((layout.instructions?.length ?? 0) > 0 || layout.headerFields.length > 0 || topTables.length > 0) && (
        <div className="card mt-4">
          <div className={`card-pad${boxesFirst ? " boxes-above-instructions" : ""}`}>
            {boxesFirst && headerBoxes}
            {recordWords("instructions", layout.instructions ?? []).map((line, i) => (
              <p
                key={i}
                data-style-line={styledAs ? i : undefined}
                className={`text-sm ${i === 0 ? "font-semibold" : "text-muted"} ${i < (layout.instructions?.length ?? 0) - 1 ? "mb-1" : ""}${boxesFirst && i === 0 ? " mt-3" : ""}`}
              >
                <EditableWords shown={line} editable={editable} onChange={(w) => setWords("instructions", layout.instructions ?? [], i, w)} label="A line of the paper's instructions">
                  {lc && i === 0 ? underlinedLead(line) : line}
                </EditableWords>
              </p>
            ))}
            {topTables.map((t) => (
              <div key={t.title} className="mt-2" data-reference-table={t.printed ? "printed" : "on-request"}>
                {/* A table the paper prints in full (F/QC/13's grade criteria, REQUIREMENTS §111) is drawn open,
                    on screen and in print, with no "Show" of DCRS's above it. */}
                {!t.printed && (
                  <button className="btn btn-ghost btn-sm no-print" style={{ padding: "2px 6px" }} onClick={() => setShowReference((s) => !s)}>
                    {showReference ? "Hide" : "Show"} {t.title}
                  </button>
                )}
                {(showReference || t.printed) && (
                  <div className={`doc-table${t.printed ? "" : " mt-2"}`} style={{ overflowX: "auto" }}>
                    <table className="compact">
                      <thead>
                        <tr>
                          {tableWords(t).columns.map((c, ci) => (
                            <th key={ci}>
                              <EditableWords shown={c} editable={editable} onChange={(w) => setTableWord(t, "head", ci, w)} label={`A heading of ${t.title}`}>
                                {c}
                              </EditableWords>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tableWords(t).rows.map((r, ri) => (
                          <tr key={ri}>
                            {r.map((cell, ci) => (
                              <td key={ci} className={`text-xs ${ci === 0 ? "font-semibold" : ""}`} style={{ verticalAlign: "top", whiteSpace: t.printed ? "pre-line" : "normal" }}>
                                <EditableWords shown={cell} editable={editable} onChange={(w) => setTableWord(t, ri, ci, w)} label={`A cell of ${t.title}`}>
                                  {cell}
                                </EditableWords>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
            {!boxesFirst && headerBoxes}
          </div>
        </div>
      )}

      {fetching && link && <HrMasterFetch key={record.id} link={link} layout={layout} data={data} onChange={save} newRowId={() => generateId("row")} record={record} />}
      {masterDialog}
      {eqFetching && eqLink && <EquipmentFetch key={`eq-${record.id}`} link={eqLink} layout={layout} data={data} onChange={save} newRowId={() => generateId("row")} />}
      {supFetching && supLink && (
        <SupplierFetch
          key={`sup-${record.id}`}
          link={supLink}
          layout={layout}
          data={data}
          onChange={save}
          newRowId={() => generateId("row")}
          canOpenList={purchaseMasterOpenable()}
        />
      )}
      {/* F/PUR/01 filled from the supplier's own copy of the form (REQUIREMENTS §191). */}
      {supFetching && doc.id === "pur-supplier-registration" && <SupplierFormImport key={`form-${record.id}`} layout={layout} data={data} onChange={save} />}
      {/* The service agreement / certificate kept on an F/PUR/01 record, and when it runs out (REQUIREMENTS §192): for everyone who holds the list. */}
      {supLink && doc.id === "pur-supplier-registration" && purchaseMasterHeld() && <SupplierAgreementCard key={`agreement-${record.id}`} recordId={record.id} data={data} editable={editable} />}

      {pmPlanLine && <PmPlanLine line={pmPlanLine} />}
      {pmLines && <PmLinkNotice lines={pmLines} />}

      {outOfBand > 0 && (
        <div className="card mt-4 no-print" style={{ borderColor: "var(--color-warning)", background: "var(--color-warning-bg)" }}>
          <div className="card-pad text-sm">
            <FiAlertTriangle size={13} style={{ verticalAlign: -2 }} /> {outOfBand} reading{outOfBand === 1 ? " is" : "s are"} outside the printed acceptance band (highlighted).{" "}
            {layout.columns.some((c) => c.toleranceFrom)
              ? // A calibration outside its Acceptable Tolerance: the paper's PROCEDURE says it is reported to the QA manager.
                "The line Fails: report it to the QA manager, as the calibration procedure says, and keep the device out of use until it is put right."
              : "Add a remark explaining the deviation and inform the shift in-charge."}
          </div>
        </div>
      )}

      {/* THE GRID PRINTED ACROSS (REQUIREMENTS §111): a certificate's PRINTING numbers its colours 1 to 10
          across the page, with Given By Client and Color Shade Verified on the lines under them. */}
      {hasGrid && layout.gridAcross && (
        <AcrossGrid
          columns={lines.first}
          issuedColumns={issuedFirst}
          rows={data.rows}
          fixedRows={mode.kind === "fixedRows" ? mode.rows : undefined}
          editable={editable}
          lang={lang}
          employees={employeeNames}
          lists={lists}
          onCell={onCell}
        />
      )}

      {/* ONE ANSWER ACROSS THE PAPER'S COLUMNS (REQUIREMENTS §111, part 4): F/QC/25's one box a line, but for the
          lines written in its four paper columns, headed on its line 7; its OID :- and Job Code: on the top line. */}
      {hasGrid && answerAcross && (
        <AnswerAcrossGrid
          spec={answerAcross}
          headBoxes={gridHeadBoxes(layout).map(({ field, index }) => headerBox(field, index))}
          rows={data.rows}
          fixedRows={mode.kind === "fixedRows" ? mode.rows : undefined}
          issuedColumns={issued?.columns}
          columns={layout.columns}
          editable={editable}
          lang={lang}
          employees={employeeNames}
          lists={lists}
          onCell={onCell}
        />
      )}

      {/* THE PAPER'S SMALL TABLES (REQUIREMENTS §111, the review of 13-Oct-2026): F-QC-14's checks, two to a row, each
          headed with its check over the inspectors and their names, its Conclusion under its three lines. */}
      {hasGrid && panels && (
        <PanelGrid
          panels={panels}
          layout={layout}
          rows={data.rows}
          header={data.header ?? {}}
          issuedColumns={issued?.columns}
          editable={editable}
          lang={lang}
          employees={employeeNames}
          lists={lists}
          onCell={onCell}
          onBox={onBox}
        />
      )}

      {hasGrid && !layout.gridAcross && !answerAcross && !panels && (
      <div className="doc-table mt-4">
        <table
          className={editable ? "compact log-sheet is-editing" : "compact log-sheet"}
          // A register's grid: its lines are added as the work is done (rowMode "free", and the registry allows it), so on
          // paper a QC, HR or Purchase document's is ruled with blank lines to the page's foot (utils/print.ts ruleToFoot,
          // REQUIREMENTS §194). A form whose printed lines are open (F/HR/15's areas, §158) is a form: spread, not ruled.
          data-lines={mode.kind === "free" && linesRule.canAdd ? "free" : undefined}
          style={
            gridCols
              ? ({ "--pf-w": `calc(${gridCols.reduce((a, b) => a + b, 0)} * var(--u))` } as React.CSSProperties)
              : printWidth
                ? ({ "--print-w": `${printWidth + (numbered ? (layout.srNoShowsDate ? 96 : 44) : 0)}px` } as React.CSSProperties)
                : undefined
          }
          // Its columns' printed widths are fixed (LogColumn.printWidth, §309: F/PUR/03), whatever is written in them.
          data-print-cols={!gridCols && printWidth ? "" : undefined}
          {...gridBind}
        >
          {gridCols && (
            <colgroup>
              {gridCols.map((c, ci) => (
                <col key={ci} style={{ "--pf-col": `calc(${c} * var(--u))` } as React.CSSProperties} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr style={paperRowStyle(gridRowHeight(0))}>
              {numbered && (
                <th style={gridCols ? undefined : { width: layout.srNoShowsDate ? 96 : 44 }} rowSpan={headRows}>
                  {/* "SR NO" on F-QC-40.C, nothing over F/QC/30's numbered points (REQUIREMENTS §111); typed over on the record (§189). */}
                  <EditableWords shown={headingWords("srNo", layout.srNoLabel ?? "Sr. No.")} editable={editable} onChange={(w) => setHeadingWords("srNo", w)} label="The Sr. No. heading">
                    {headingWords("srNo", layout.srNoLabel ?? "Sr. No.")}
                  </EditableWords>
                </th>
              )}
              {/* A run of columns the paper draws under ONE spanning heading gets
                  that heading here and its own headings on the row below; every
                  other column spans both rows, as it does on the paper. */}
              {headRuns.map((run, ri) => (
                <React.Fragment key={`${run.group ?? "column"}-${ri}`}>
                  {run.group === undefined ? (
                    run.columns.map((c) => (
                      <ColumnHead key={c.key} col={c} rowSpan={headRows} bound={freeRows} paper={!!gridCols} shown={headingWords(c.key, columnHeading(c))} editable={editable} onWords={(w) => setHeadingWords(c.key, w)} />
                    ))
                  ) : (
                    <th className="col-group" colSpan={run.columns.length} rowSpan={headless(run) ? headRows : undefined} data-group-alone={headless(run) ? "" : undefined} data-style-group={styledAs ? run.group : undefined}>
                      <EditableWords shown={headingWords(`group:${run.group}`, run.group)} editable={editable} onChange={(w) => setHeadingWords(`group:${run.group}`, w)} label={`The heading ${run.group}`}>
                        {headingWords(`group:${run.group}`, run.group)}
                      </EditableWords>
                    </th>
                  )}
                </React.Fragment>
              ))}
              {rowTools && <th className="pf-remove" style={{ width: canInsertRows ? 64 : 36 }} rowSpan={headRows}></th>}
            </tr>
            {headRows === 2 && (
              <tr style={paperRowStyle(cal?.grid.head[1] ?? rep?.grid.head[1])}>
                {headRuns
                  .filter((run) => run.group !== undefined && !headless(run))
                  .flatMap((run) => run.columns)
                  .map((c) => (
                    <ColumnHead key={c.key} col={c} bound={freeRows} shown={headingWords(c.key, columnHeading(c))} editable={editable} onWords={(w) => setHeadingWords(c.key, w)} />
                  ))}
              </tr>
            )}
          </thead>
          <tbody ref={bodyRef}>
            {data.rows.length === 0 && (
              <tr>
                <td colSpan={lines.first.length + (numbered ? 2 : 1)} className="text-muted text-center" style={{ padding: 16 }}>
                  No rows yet.
                </td>
              </tr>
            )}
            {data.rows.slice(0, rowsShown).map((row, i) => (
              <React.Fragment key={row.id}>
              {/* A blank line where the paper leaves one between its processes (gapBetweenRuns, REQUIREMENTS §111). */}
              {gaps.has(i) && (
                <tr className="log-gap-line" aria-hidden="true" data-gap-line="">
                  <td colSpan={lines.first.length + (numbered ? 1 : 0) + (rowTools ? 1 : 0)} />
                </tr>
              )}
              <SheetRow
                row={row}
                index={i}
                pageStart={!!layout.printPages && i > 0 && String(row.date ?? "").slice(8, 10) === "16" && String(data.rows[i - 1]?.date ?? "").slice(8, 10) !== "16"}
                spans={merged.size > 0 ? spansAt(merged, i) : undefined}
                columns={lines.first}
                issuedColumns={issuedFirst}
                second={lines.second}
                fixedRow={printedRow(row, i)}
                judge={judge}
                groupCells={groupCells?.includes(printedAt(row, i))}
                numbered={numbered}
                srNo={numbered ? srNoText(layout, i, recordDate, joinedLines) : undefined}
                spanDown={pf ? undefined : joined.get(i + 1)}
                joinsAbove={pf ? undefined : joined.get(i)}
                editable={editable}
                lang={lang}
                employees={employeeNames}
                lists={qcNameLists(doc.id, row, lists)}
                personKey={fetching && link?.where === "rows" ? link.nameField : undefined}
                machineKey={eqFetching && eqLink?.where === "rows" ? eqLink.idField : undefined}
                supplierKey={supFetching && supLink?.where === "rows" ? supLink.idField : undefined}
                lineMerges={layout.lineMerges}
                linked={rowLinks?.get(row.id)}
                canRemove={canRemoveRows}
                tools={rowTools}
                height={gridRowHeight(i + 1)}
                height2={calLine(i, true)}
                unwritten={someWritten && !writtenIn(row)}
                paper={!!pf}
                arial={pf?.arial?.filter(([line]) => line === i).map(([, c]) => (paperFirst ? drawnColumnOf(c - 1, paperFirst, lines.first) : c - 1)).filter((ci) => ci >= 0)}
                onCell={onCell}
                onPersonBlur={onPersonBlur}
                onMachineBlur={onMachineBlur}
                onSupplierBlur={onSupplierBlur}
                onRemove={onRemoveRow}
                onInsert={canInsertRows ? onInsertRow : undefined}
              />
              </React.Fragment>
            ))}
            {/* F/QC/12's paper prints four entries of two lines; a week's record is one (§117): the others print as the paper's blank
                ruled lines, its "Deviation %" on each second line - on the page, never in the record. */}
            {cal?.entries &&
              lines.second &&
              Array.from({ length: Math.max(0, cal.entries - data.rows.length) }, (_, k) => {
                const at = data.rows.length + k;
                return (
                  <React.Fragment key={`cal-pad-${k}`}>
                    <tr className="pf-pad" aria-hidden="true" data-line="first" style={paperRowStyle(calLine(at))}>
                      {lines.first.map((c) => (
                        <td key={c.key} />
                      ))}
                    </tr>
                    <tr className="pf-pad log-second-line" aria-hidden="true" data-line="second" style={paperRowStyle(calLine(at, true))}>
                      {lines.first.map((c, ci) => (ci === 0 ? <td key={c.key} className="second-line-label">{lines.second?.label}</td> : <td key={c.key} />))}
                    </tr>
                  </React.Fragment>
                );
              })}
            {/* The utility test's paper rules nine lines (qcReportGeometry.ts pad): the ones not written print blank, never stored. */}
            {rep?.pad &&
              Array.from({ length: Math.max(0, rep.pad - data.rows.length) }, (_, k) => (
                <tr key={`rep-pad-${k}`} className="pf-pad" aria-hidden="true" style={paperRowStyle(repLine(data.rows.length + k))}>
                  {numbered && <td data-sr-no="" />}
                  {lines.first.map((c) => (
                    <td key={c.key} />
                  ))}
                </tr>
              ))}
            {/* The ten ruled lines the paper prints to write in (F/QC/15-A to G): the blank ones are on the page, not in the record. */}
            {lc &&
              Array.from({ length: Math.max(0, LINE_CLEARANCE_ROWS.lines - data.rows.length) }, (_, k) => (
                <tr key={`pad-${k}`} className="pf-pad" aria-hidden="true" style={paperRowStyle(LINE_CLEARANCE_ROWS.line)}>
                  {lines.first.map((c) => (
                    <td key={c.key} />
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      )}
      {pmLines && (
        <div className="text-xs text-muted mt-2" data-section="pm-actuals-note">
          Actual dates read from F/MNT/02 on {formatDisplayDate(todayISO())}; * marks a PM whose F/MNT/02 is not yet Verified.
        </div>
      )}
      {hasGrid && canAddRows && (
        <button className="btn btn-secondary btn-sm mt-2" onClick={addRow}>
          <FiPlus size={13} /> Add Row
        </button>
      )}
      {hasGrid && linesBackButton}
      {/* The paper's own text below the grid, word for word (REQUIREMENTS §111): F/QC/11's and F/QC/12's PROCEDURE —
          a foot line (below), unless a photograph or a chart follows it. */}
      {!footHoldsNotes && notesBelow}

      {/* The photograph the paper prints under its table (F/QC/29's analysis report, REQUIREMENTS §111). */}
      {layout.photoBelowGrid && <SheetPhotos photos={data.photos ?? []} editable={editable} onChange={setPhotos} />}

      {/* The charts the form prints from its own figures (REQUIREMENTS §77). */}
      {layout.charts?.map((chart, i) => (
        <SheetChart key={i} chart={chart} data={data} />
      ))}
      {frame && footerCard}
      </div>
      <div className="paper-foot">
      {footHoldsNotes && notesBelow}

      {!frame && footerCard}
      {/* A framed page's own foot (qcPageFrames.ts): the Format number and the Page number in a bordered line, the address under it. */}
      {frame && <DocumentHeader {...headerProps} frame={frame} part="foot" />}
      {/* The calibration papers print their number alone, centred at the foot of the page: F/QC/11 (01/01.01.2022). */}
      {cal && <DocumentHeader {...headerProps} numberFoot part="foot" />}
      {/* The paper's own text at the foot of the sheet, after every box (REQUIREMENTS §111): the certificates' "THIS IS A SYSTEM GENERATED DOCUMENT." */}
      {layout.notesAtFoot && layout.notesAtFoot.length > 0 ? (
        <NotesBelow
          lines={recordWords("notesAtFoot", layout.notesAtFoot)}
          section="notes-at-foot"
          editable={editable}
          onLine={(i, w) => setWords("notesAtFoot", layout.notesAtFoot!, i, w)}
        />
      ) : (
        frame?.address && <NotesBelow lines={[frame.address]} section="notes-at-foot" />
      )}
      </div>
      {/* The foot of every printed page when the paper's own foot stands once at the end: its 12 mm (REQUIREMENTS §183). */}
      <div className="paper-page-foot" aria-hidden="true" />
      {fetching && <HrMasterPeopleList />}
      {eqFetching && <EquipmentMachineList />}
      {supFetching && <SupplierNameList />}
      {customerNames}
      <datalist id="log-sheet-employees">
        {employees.map((e) => (
          <option key={e.id} value={e.name} />
        ))}
      </datalist>
      <QcPeopleList />
      {trainingBox && (
        <datalist id={TRAININGS_LIST}>
          {trainings.map((t) => (
            <option key={`${t.topic}|${t.date}`} value={trainingLabel(t)} />
          ))}
        </datalist>
      )}
      <div className="text-xs text-faint mt-3 no-print">Specimen source: {layout.specimenSource}</div>
    </div>
    </FormatStyled.Provider>
  );
}

// ---------------------------------------------------------------------------
// F/MNT/03's Actuals read from F/MNT/02, and F/MNT/02's line from F/MNT/03 (REQUIREMENTS §82)

/** One cell read from another document: each PM as a link to the F/MNT/02 it is written on, or why the line is not linked. */
interface LinkedCellView {
  links: { recordId: string; text: string; title: string }[];
  unlinked?: string;
}
type RowLinks = Record<string, LinkedCellView>;

/** What F/MNT/01 says a machine is, for the reason a duplicated number is not linked: "the DK-450 Label Slitting Machine". */
function listedAs(machine: string): string | null {
  if (!equipmentMasterVisible()) return null;
  const m = machineByNumber(machine);
  if (!m) return null;
  const words = [machineValue(m, "model"), machineValue(m, "description")].filter(Boolean).join(" ");
  return words ? `the ${words}` : null;
}

function rowLinksOf(line: PmRowActuals | undefined, columns: LogColumn[]): RowLinks {
  const out: RowLinks = {};
  for (const c of columns) {
    if (!line) out[c.key] = { links: [] };
    else if (!isLinkedLine(line)) out[c.key] = { links: [], unlinked: line.unlinked };
    else {
      const month = PM_MONTH_KEYS.indexOf(c.key.replace(/Actual$/, "") as (typeof PM_MONTH_KEYS)[number]);
      const cell = month >= 0 ? line.months[month] : [];
      out[c.key] = { links: cell.map((d) => ({ recordId: d.recordId, text: `${dayDotMonth(d.dateISO)}${d.status === "Verified" ? "" : "*"}`, title: pmDoneTitle(d) })) };
    }
  }
  return out;
}

/** A cell read from another document: text, never a box — each value a link to the record it was read from. */
function LinkedCell({ colKey, from, cell }: { colKey: string; from: string; cell: LinkedCellView | undefined }) {
  if (!cell || cell.links.length === 0) {
    return (
      <span className="cell-text notranslate text-faint" translate="no" data-computed={colKey} data-linked-from={from} data-unlinked={cell?.unlinked ? "1" : undefined} title={cell?.unlinked}>
        {""}
      </span>
    );
  }
  return (
    <span className="cell-text notranslate" translate="no" data-computed={colKey} data-linked-from={from}>
      {cell.links.map((l, i) => (
        <React.Fragment key={`${l.recordId}-${l.text}-${i}`}>
          {i > 0 ? " · " : ""}
          <a href={`#/record/${l.recordId}`} data-linked-record={l.recordId} title={l.title}>
            {l.text}
          </a>
        </React.Fragment>
      ))}
    </span>
  );
}

/** Above F/MNT/03's grid: where its Actuals come from, and each line that cannot be linked, with why. */
function PmLinkNotice({ lines }: { lines: PmRowActuals[] }) {
  const reasons: { machine: string; reason: string; rows: number[] }[] = [];
  lines.forEach((l, i) => {
    if (isLinkedLine(l)) return;
    const had = reasons.find((r) => r.reason === l.unlinked);
    if (had) had.rows.push(i + 1);
    else reasons.push({ machine: l.machine, reason: l.unlinked, rows: [i + 1] });
  });
  return (
    <div className="card mt-4 no-print" data-section="pm-link-notice">
      <div className="card-pad text-sm">
        <div>
          Each <strong>Actual</strong> date is read from the machine&apos;s F/MNT/02 (Preventive Maintenance Schedule &amp; Record) whenever this sheet is shown, and is
          never written here: record a PM on that sheet and it appears under its plan. Click a date to open the F/MNT/02 it is written on.
        </div>
        {reasons.map((r) => (
          <div key={r.reason} className="mt-2" data-state="pm-unlinked" data-machine={r.machine} style={{ color: "var(--color-warning)" }}>
            <FiAlertTriangle size={13} style={{ verticalAlign: -2 }} /> Line{r.rows.length === 1 ? "" : "s"} {r.rows.join(", ")}: {r.reason}
          </div>
        ))}
      </div>
    </div>
  );
}

interface PmPlanLineView {
  machine: string;
  scheduleId: string | null;
  year: number;
  /** "Monthly planned 10.10 — due in 11 days", one per frequency; or one sentence saying why there is none. */
  parts: string[];
  note?: string;
}

/** F/MNT/02's line: the machine's next planned PM on the current year's F/MNT/03 — or why there is none. */
function planLineFor(machineIdNo: string, isDemo: boolean, index: ReturnType<typeof currentPmIndex>): PmPlanLineView | null {
  const machine = pmSheetMachine(machineIdNo);
  if (!machine) return null;
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const schedule = scheduleForYear(currentSchedules(isDemo), year);
  if (!schedule) return { machine, scheduleId: null, year, parts: [], note: `No ${year} schedule (F/MNT/03) on Rev 01 is written yet, so there is no plan for ${machine} to show.` };
  const rows = schedule.data?.rows ?? [];
  const lines = pmActuals(rows, year, index, listedAs);
  const mine = lines.map((l, i) => ({ l, i })).filter(({ i }) => pmSheetMachine(rows[i]?.machineNo) === machine);
  if (mine.length === 0) return { machine, scheduleId: schedule.id, year, parts: [], note: `${machine} is not on the ${year} schedule (F/MNT/03).` };
  const unlinked = mine.find(({ l }) => !isLinkedLine(l));
  if (unlinked && !isLinkedLine(unlinked.l)) return { machine, scheduleId: schedule.id, year, parts: [], note: unlinked.l.unlinked };
  const due = pmDue(rows, year, index, today, lines);
  const parts: string[] = [];
  for (const { i } of mine) {
    const label = String(rows[i]?.frequency ?? "").trim();
    const open = due.filter((d) => d.rowIndex === i);
    const overdue = open.filter((d) => d.daysPast > 0);
    const next = open.find((d) => d.daysPast <= 0);
    // The next plan still to come; failing that, the latest one passed. Plans
    // passed with no PM recorded against them are named after it, so a missed
    // PM is not hidden behind the next one.
    const shown = next ?? overdue[overdue.length - 1];
    if (!shown) continue;
    const earlier = overdue.filter((d) => d !== shown);
    parts.push(
      `${label} planned ${dayDotMonth(shown.plan)} — ${dueWords(shown.daysPast)}` +
        (earlier.length ? ` (not recorded yet: ${earlier.slice(-3).map((d) => dayDotMonth(d.plan)).join(", ")}${earlier.length > 3 ? ` and ${earlier.length - 3} more` : ""})` : "")
    );
  }
  return { machine, scheduleId: schedule.id, year, parts, ...(parts.length === 0 ? { note: `Every PM planned for ${machine} on the ${year} schedule is recorded.` } : {}) };
}

function PmPlanLine({ line }: { line: PmPlanLineView }) {
  const schedule = line.scheduleId ? (
    <a href={`#/record/${line.scheduleId}`} data-action="open-pm-schedule">
      the {line.year} schedule (F/MNT/03)
    </a>
  ) : (
    <>the {line.year} schedule (F/MNT/03)</>
  );
  return (
    <div className="card mt-4 no-print" data-section="pm-plan-line" data-machine={line.machine}>
      <div className="card-pad text-sm">
        {line.parts.length > 0 ? (
          <>
            On {schedule}: {line.parts.join(" · ")}
          </>
        ) : (
          <>
            {line.note} {line.scheduleId ? <>See {schedule}.</> : null}
          </>
        )}
      </div>
    </div>
  );
}

// The columns as the grid heads them: consecutive columns carrying the same
// `group` become one run, and every other column is a run of its own.
/**
 * A printed cell as the record holds it, or — where the record was written before the format printed that
 * column (F/QC/13's own સ.નં, REQUIREMENTS §111) — as the format prints it on that line.
 */
function printedCell(row: LogSheetRow, key: string, fixedRow: Record<string, string | number | null> | undefined): string | number | null | undefined {
  const held = row[key];
  return held === undefined && fixedRow ? fixedRow[key] : held;
}

function headingRuns(columns: LogColumn[]): { group?: string; columns: LogColumn[] }[] {
  const runs: { group?: string; columns: LogColumn[] }[] = [];
  for (const col of columns) {
    const last = runs[runs.length - 1];
    // "Observation (24Hrs.)" over Freeze, again over Desiccator: the paper's own cell over each (groupApart, §111).
    if (last && last.group !== undefined && last.group === col.group && !col.groupApart) last.columns.push(col);
    else runs.push({ group: col.group, columns: [col] });
  }
  return runs;
}

/** One line's spans of the merged columns: on a run's first line how many lines the cell runs down, 0 on the lines it covers. */
function spansAt(merged: Map<string, number[]>, index: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, spans] of merged) out[key] = spans[index] ?? 1;
  return out;
}

function ColumnHead({
  col,
  rowSpan,
  colSpan,
  bound,
  paper,
  shown,
  editable = false,
  onWords,
}: {
  col: LogColumn;
  rowSpan?: number;
  /** A paper form's columns are the paper's own widths (qcIncomingGeometry.ts): no minimum of the sheet's. */
  paper?: boolean;
  /** A heading over the columns one answer stands across (answerAcross, REQUIREMENTS §111 part 4). */
  colSpan?: number;
  /** A free-row sheet's heading names the box of a line it holds (REQUIREMENTS §81). */
  bound?: boolean;
  /** The heading as the record words it (REQUIREMENTS §189), typed over where it stands when `onWords` is given. */
  shown?: string;
  editable?: boolean;
  onWords?: (words: string) => void;
}) {
  // (the markers a style is laid over by, on a styled format only: every other sheet's markup is as before, §318)
  const styled = React.useContext(FormatStyled);
  const b = bound ? logColumnBind(col) : null;
  const own = columnHeading(col);
  // The paper's own heading, "" where it prints none (F/QC/25's descriptions, REQUIREMENTS §111); the record's own words once typed over.
  const heading = paper && /^Line Clearance\*/.test(own) ? underlinedLead(own, /^Line Clearance\*/) : (shown ?? own);
  return (
    <th
      {...(b ? bindColAttrs(b.key, b.type, b.options) : undefined)}
      // The column's width for typing in, on the screen only (styles.css --col-min): printed, it takes what its words need...
      style={
        col.width && !paper
          ? ({ "--col-min": `${col.width}px`, ...(col.printWidth ? { "--col-print": `${col.printWidth}px` } : {}) } as React.CSSProperties)
          : col.printWidth
            ? ({ "--col-print": `${col.printWidth}px` } as React.CSSProperties)
            : undefined
      }
      // ...except a column of the sheet's own pre-printed words (a question, an attribute), which keeps its width in print.
      data-col-fixed={col.fixed && col.width && !paper ? "" : undefined}
      data-style-col={styled ? col.key : undefined}
      rowSpan={rowSpan}
      colSpan={colSpan}
      title={col.nominal !== undefined ? `Nominal ${col.nominal}${col.unit ? " " + col.unit : ""}; band ${col.min}–${col.max}` : undefined}
    >
      {onWords ? (
        <EditableWords shown={shown ?? own} editable={editable} onChange={onWords} label={`The heading ${own}`}>
          {heading}
        </EditableWords>
      ) : (
        heading
      )}
    </th>
  );
}

/**
 * WHETHER THE PAPER SAYS WHO APPROVES IT, so the screen's line that "Approved by (QA Manager)" on the paper is
 * the Verify step here would be wrong (REQUIREMENTS §74, §111): an APPROVED BY box of its own (the incoming
 * records), a box of the QA Manager's (F/QC/25's Sign By), or the words that it needs no signature at all
 * (the certificates of analysis).
 */
/** The run of a line's cells drawn as one (LogSheetLayout.lineMerges, REQUIREMENTS §188): its first column and how many. */
function lineMergeFor(merges: LogSheetLayout["lineMerges"], row: LogSheetRow, columns: LogColumn[]): { start: number; count: number } | null {
  for (const m of merges ?? []) {
    if (String(row[m.whenKey] ?? "").trim().toUpperCase() !== m.whenValue.trim().toUpperCase()) continue;
    const start = columns.findIndex((c) => c.key === m.from);
    const end = columns.findIndex((c) => c.key === m.to);
    if (start >= 0 && end > start) return { start, count: end - start + 1 };
  }
  return null;
}

/** A cell takes a box unless it is worked out — and a worked-out one does when its format lets it be typed over (REQUIREMENTS §188). */
const writable = (c: { computed?: boolean; typable?: boolean }): boolean => !c.computed || !!c.typable;

export function paperHasItsOwnApproval(layout: { footerFields?: { label: string }[]; notesAtFoot?: string[] }): boolean {
  return (
    (layout.footerFields ?? []).some((f) => /approved by|qa manager/i.test(f.label)) ||
    (layout.notesAtFoot ?? []).some((line) => /does not require a signature/i.test(line))
  );
}

/**
 * ONE RUN OF BOXES, as many to a line as the paper puts there (REQUIREMENTS §111) or, where it does not
 * say, as many as the screen holds. A phone takes them one under another (styles.css .sheet-boxes-paper).
 */
/** A table of the paper's own (qcIncomingGeometry.ts): the boxes are its cells, in columns and rows of the paper's millimetres. */
interface PaperGrid {
  kind: "head" | "head more" | "lot" | "sign" | "calib";
  cols: number[];
  rows: number[];
  /** The blank space above the table, in millimetres. */
  gap: number;
}

/** The head of the paper's tables: the header boxes' table, the LOT STATUS table, the signature table. */
const PAPER_GAP_ABOVE_HEAD = 3.84;
function paperGridOf(pf: IncomingGeometry, kind: "head" | "head-more" | "lot" | "sign"): PaperGrid {
  if (kind === "head") return { kind: "head", cols: pf.head.cols, rows: pf.headMore ? pf.head.rows.slice(0, -1) : pf.head.rows, gap: pf.headGap ?? PAPER_GAP_ABOVE_HEAD };
  // The header's last line, a box of its own the width of the table (F/QC/36's 1st Pass / 2nd Pass / 3rd Pass), under the others with no space between.
  if (kind === "head-more") return { kind: "head more", cols: pf.head.cols, rows: pf.head.rows.slice(-1), gap: 0 };
  if (kind === "lot") return { kind: "lot", cols: pf.lotCols ?? LOT_COLS, rows: pf.lotRows, gap: pf.lotGap };
  return { kind: "sign", cols: pf.signCols ?? SIGN_COLS, rows: pf.signRows, gap: pf.signGap };
}

/** The calibration paper's measures as the sheet's own CSS variables (styles.css, the calibration paper form). */
function calibrationStyle(cal: NonNullable<ReturnType<typeof calibrationGeometryFor>>): Record<string, string> {
  const mm = (v: number) => `calc(${v} * var(--u))`;
  return {
    "--cal-left": mm(cal.left),
    "--cal-top": mm(cal.top),
    "--cal-w": mm(cal.width),
    "--cal-head-co": mm(cal.head.company),
    "--cal-head-co-y": mm(cal.head.companyY),
    "--cal-head-gap": mm(cal.head.linesGap),
    "--cal-head-title": mm(cal.head.title),
    "--cal-head-title-y": mm(cal.head.titleY),
    "--cal-box-cols": cal.boxes.cols.map(mm).join(" "),
    "--cal-box-rows": cal.boxes.rows.map(mm).join(" "),
    "--cal-box-x": mm(cal.boxes.x[0]),
    "--cal-box-label-y": mm(cal.boxes.labelY[0]),
    "--cal-box-value-y": mm(cal.boxes.valueY[0]),
    "--cal-grid-gap": mm(cal.grid.gapAbove),
    "--cal-notes-gap": mm(cal.notes.gapAbove),
    "--cal-notes-pitch": mm(cal.notes.pitch),
    "--cal-notes-x": mm(cal.notes.x),
    "--cal-foot-y": mm(cal.foot.y - 0.2),
  };
}

const paperRowStyle = (height: number | undefined): React.CSSProperties | undefined =>
  height === undefined ? undefined : ({ "--pf-h": `calc(${height} * var(--u))` } as React.CSSProperties);

function BoxLine({ group, minWidth, section, className, paper, children }: { group: BoxGroup; minWidth: number; section?: string; className?: string; paper?: PaperGrid; children: React.ReactNode }) {
  const paperVars = paper
    ? ({
        "--pf-cols": paper.cols.map((c) => `calc(${c} * var(--u))`).join(" "),
        // Each row the paper's height, taller only where its words need more room (never hidden under the next row).
        "--pf-rows": paper.rows.map((r) => `minmax(calc(${r} * var(--u)), auto)`).join(" "),
        "--pf-gap": `calc(${paper.gap} * var(--u))`,
      } as React.CSSProperties)
    : undefined;
  // (--box-gap: 0 when a DCRS-style sheet prints its boxes as ruled cells, styles.css REQUIREMENTS §328)
  return (
    <div
      className={`grid${className ? ` ${className}` : ""}${group.perLine ? " sheet-boxes-paper" : ""}`}
      data-section={section}
      data-pf={paper?.kind}
      style={
        group.perLine
          ? ({ "--paper-box-columns": group.perLine, gap: paper ? "var(--pf-gap-rc, var(--box-gap, 10px 16px))" : "var(--box-gap, 10px 16px)", ...paperVars } as React.CSSProperties)
          : { gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}px, 1fr))`, gap: paper ? "var(--pf-gap-rc, var(--box-gap, 10px 16px))" : "var(--box-gap, 10px 16px)", ...paperVars }
      }
    >
      {children}
    </div>
  );
}

/**
 * A GROUP OF BOXES UNDER WHAT THE PAPER PRINTS ABOVE IT (REQUIREMENTS §93, §111): its printed table, open
 * (the certificates' TOLERANCE), the lines printed across the sheet (F/MNT/08's declaration, a certificate's
 * LABEL STOCK, COATING, FINISHING, its notes), then its boxes — as the paper's table where it prints them as
 * one (boxTable: a certificate's Specified Size, LABEL STOCK, SLEEVE FILM and Minimum Gloss line).
 */
function PrintedGroup({ area, group, className, paper, children }: { area: "header" | "footer"; group: BoxGroup; className?: string; paper?: PaperGrid; children: React.ReactNode }) {
  return (
    <div className={className || undefined} data-section="printed-group" data-area={area}>
      {group.table && <PrintedTable table={group.table} />}
      {group.lines.map((line, i) => (
        <p key={i} className="text-sm font-semibold mb-2" style={{ whiteSpace: "pre-wrap" }}>
          {line}
        </p>
      ))}
      {group.boxTable ? (
        <BoxTable table={group.boxTable} cells={React.Children.toArray(children)} />
      ) : (
        <BoxLine group={group} minWidth={area === "header" ? 200 : 220} paper={paper}>
          {children}
        </BoxLine>
      )}
    </div>
  );
}

/**
 * THE PAPER'S SMALL TABLES (REQUIREMENTS §111, the review of 13-Oct-2026), as F-QC-14 prints its checks: two to a row,
 * each headed with its check and specification over the inspectors, each inspector's name under his heading in
 * brackets, its first column headed with what was sampled ("Paper Reel SAP batch no.", "Roll no.", "FGLA 11430
 * sample no."), its three lines, and "Conclusion" with the check's own conclusion under them. The cells are the
 * record's own (the same bindings, the same words for a printed cell); the boxes written in the headings are the
 * record's boxes above the grid — typed in the first table that names each, shown as written in the others — and
 * each Conclusion is its box below the grid. A phone takes the tables one under another (styles.css).
 */
function PanelGrid({
  panels,
  layout,
  rows,
  header,
  issuedColumns,
  editable,
  lang,
  employees,
  lists,
  onCell,
  onBox,
}: {
  panels: Panels;
  layout: { columns: LogColumn[]; headerFields: LogHeaderField[] };
  rows: LogSheetRow[];
  header: Record<string, string>;
  issuedColumns: LogColumn[] | undefined;
  editable: boolean;
  lang: Parameters<typeof documentTextIn>[1];
  employees: string[];
  lists?: Record<string, string>;
  onCell: (rowId: string, key: string, value: string | number | null) => void;
  onBox: (key: string, value: string) => void;
}) {
  const boxes = new Map(layout.headerFields.map((f) => [f.key, f]));
  // Each box written in a heading is typed (and bound, for a downloaded file) in the first table that names it.
  const host = new Map<string, number>();
  for (const t of panels.tables) {
    for (const p of headingParts(t.firstHeading)) if ("box" in p && !host.has(p.box)) host.set(p.box, t.index);
  }
  for (const key of Object.values(panels.namesUnder)) if (!host.has(key)) host.set(key, 0);
  const headingBox = (key: string, table: number) => {
    const field = boxes.get(key);
    if (!field) return null;
    return <HeadingBox field={field} value={header[key] ?? ""} editable={editable} bound={host.get(key) === table} onBox={onBox} list={lists?.[key] ?? field.list} />;
  };
  const [first, ...readings] = panels.columns;
  return (
    <div className="paper-panels mt-4" data-section="paper-panels" style={{ "--paper-panels": panels.perRow } as React.CSSProperties}>
      {panels.tables.map((t) => (
        <div key={t.index} className="doc-table" data-panel={t.index}>
          <table className={editable ? "compact log-sheet paper-panel is-editing" : "compact log-sheet paper-panel"}>
            <thead>
              <tr>
                <th rowSpan={2} className="paper-panel-first">
                  {headingParts(t.firstHeading).map((p, pi) => ("box" in p ? <React.Fragment key={pi}>{headingBox(p.box, t.index)}</React.Fragment> : <React.Fragment key={pi}>{p.text}</React.Fragment>))}
                </th>
                <th className="col-group paper-panel-heading" colSpan={Math.max(1, readings.length)}>
                  {documentTextIn(t.heading, lang)}
                </th>
              </tr>
              <tr>
                {readings.map((c) => {
                  const nameKey = panels.namesUnder[c.key];
                  const name = nameKey ? (header[nameKey] ?? "") : "";
                  return (
                    <th key={c.key}>
                      {columnHeading(c)}
                      {nameKey && (editable || name) ? (
                        <>
                          {"\n("}
                          {headingBox(nameKey, t.index)}
                          {")"}
                        </>
                      ) : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.slice(t.first, t.first + t.length).map((row, j) => {
                const i = t.first + j;
                const rowName = logRowName(row, layout.columns);
                return (
                  <tr key={row.id}>
                    {[first, ...readings].map((c) => {
                      const at = layout.columns.indexOf(c);
                      return (
                        <td key={c.key} className={isOutOfBand(c, row[c.key]) ? "cell-out-of-band" : ""}>
                          <CellInput
                            col={c}
                            tick={tickCell(c, row)}
                            bind={bindProps(logCellBind(row, i, c, rowName))}
                            issuedLabel={issuedColumns?.[at]?.label ?? c.label}
                            value={c.fixed ? documentTextIn(row[c.key], lang) : row[c.key]}
                            editable={editable && writable(c)}
                            onChange={(v) => onCell(row.id, c.key, v)}
                            employees={employees}
                            list={lists?.[c.key] ?? c.list}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            {t.footer && (
              <tfoot>
                <tr data-panel-footer={t.footer.key}>
                  <th scope="row" className="paper-panel-footer-label">
                    {panels.footerLabel}
                  </th>
                  <td colSpan={Math.max(1, readings.length)}>
                    <HeaderFieldInput field={t.footer} issuedLabel={t.footer.label} value={header[t.footer.key] ?? ""} editable={editable} onChange={(v) => onBox(t.footer!.key, v)} employees={employees} inTable />
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      ))}
    </div>
  );
}

/**
 * A box above the grid written inside a heading of the paper's small tables (F-QC-14's inspectors' names, its FG code):
 * typed where it is bound, shown as written everywhere else. Its name is what a screen reader says.
 */
function HeadingBox({
  field,
  value,
  editable,
  bound,
  onBox,
  list,
}: {
  field: LogHeaderField;
  value: string;
  editable: boolean;
  bound: boolean;
  onBox: (key: string, value: string) => void;
  list?: string;
}) {
  const bind = bound ? bindProps(logHeaderBind(field)) : undefined;
  if (!editable || !bound) {
    return (
      // A copy written again where the paper writes it again says so: its value is bound where it is typed.
      <span className="cell-text notranslate" translate="no" data-heading-box={field.key} data-repeats={bound ? undefined : field.key} {...bind}>
        {value}
      </span>
    );
  }
  return <input className="input input-sm paper-panel-box" {...bind} aria-label={field.label} data-heading-box={field.key} value={value} list={list} onChange={(e) => onBox(field.key, e.target.value)} />;
}

/** A sheet holds one photograph where its paper prints one (F/QC/29's analysis report). */
const SHEET_PHOTOS_MAX = 1;

/**
 * THE PHOTOGRAPH A PAPER PRINTS UNDER ITS TABLE (REQUIREMENTS §111, the review of 13-Oct-2026): F/QC/29's analysis
 * report prints the label roll it analysed. Added from a picture while the record is open for writing — scaled down to
 * a JPEG as the complaint report's photographs are (utils/image.ts) — kept in the record and printed in its place.
 */
function SheetPhotos({
  photos,
  editable,
  onChange,
  max = SHEET_PHOTOS_MAX,
  upload = false,
}: {
  photos: SheetPhoto[];
  editable: boolean;
  onChange: (photos: SheetPhoto[]) => void;
  /** How many the record holds (F/QC/29: one; F/QC/13's uploaded images, §468: engine/sheetPhotos.ts). */
  max?: number;
  /** The Upload image button of §468: several pictures picked at once, on the screen only, never printed. */
  upload?: boolean;
}) {
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  if (!editable && photos.length === 0) return null;
  const add = async (files: FileList | null) => {
    const picked = Array.from(files ?? []).slice(0, Math.max(0, max - photos.length));
    if (picked.length === 0) return;
    setBusy(true);
    const added: SheetPhoto[] = [];
    const unread: string[] = [];
    for (const file of picked) {
      try {
        added.push({ id: generateId("photo"), name: file.name, dataUrl: await imageFileToDataUrl(file) });
      } catch {
        unread.push(file.name);
      }
    }
    if (added.length) onChange([...photos, ...added].slice(0, max));
    const over = (files?.length ?? 0) - picked.length;
    setProblem(
      [
        unread.length ? `${unread.join(", ")} couldn't be read as ${unread.length === 1 ? "a picture" : "pictures"} — use a JPG or PNG.` : "",
        over > 0 ? `Only ${max} images fit on one record; ${over} not added.` : "",
      ]
        .filter(Boolean)
        .join(" ") || null
    );
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };
  if (upload) {
    return (
      <div className="card mt-4 no-print" data-section="uploaded-images" data-count={photos.length}>
        <div className="card-pad">
          <div className="text-sm" style={{ fontWeight: 600 }}>
            Images ({photos.length} of {max})
          </div>
          {photos.length > 0 && (
            <div className="sheet-photos mt-2">
              {photos.map((p) => (
                <figure key={p.id} className="sheet-photo" data-photo={p.id}>
                  <a href={p.dataUrl} target="_blank" rel="noreferrer" title="Open full size">
                    <img src={p.dataUrl} alt={p.name || "Uploaded image"} />
                  </a>
                  {editable && (
                    <button className="btn btn-ghost btn-sm" title="Remove this image" aria-label="Remove this image" data-action="remove-uploaded-image" onClick={() => onChange(photos.filter((x) => x.id !== p.id))}>
                      <FiTrash2 size={13} />
                    </button>
                  )}
                </figure>
              ))}
            </div>
          )}
          {!editable && photos.length === 0 && <div className="text-xs text-muted mt-1">No image was uploaded to this record.</div>}
          {editable && photos.length < max && (
            <button type="button" className="btn btn-secondary btn-sm mt-2" data-action="upload-image" disabled={busy} onClick={() => fileRef.current?.click()}>
              <FiUpload size={13} /> {busy ? "Uploading…" : "Upload image"}
            </button>
          )}
          {editable && <input ref={fileRef} type="file" accept="image/*" multiple hidden data-field="image-upload" onChange={(e) => void add(e.target.files)} />}
          {problem && (
            <div className="text-xs mt-1" style={{ color: "var(--color-warning)" }}>
              {problem}
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="sheet-photos mt-4" data-section="sheet-photos">
      {photos.map((p) => (
        <figure key={p.id} className="sheet-photo" data-photo={p.id}>
          <img src={p.dataUrl} alt={p.name || "Photograph"} />
          {editable && (
            <button className="btn btn-ghost btn-sm no-print" title="Remove this photograph" aria-label="Remove this photograph" data-action="remove-sheet-photo" onClick={() => onChange(photos.filter((x) => x.id !== p.id))}>
              <FiTrash2 size={13} />
            </button>
          )}
        </figure>
      ))}
      {editable && photos.length < max && (
        <button type="button" className="btn btn-secondary btn-sm no-print" data-action="add-sheet-photo" disabled={busy} onClick={() => fileRef.current?.click()}>
          <FiPlus size={13} /> {busy ? "Adding…" : "Add photograph"}
        </button>
      )}
      {editable && <input ref={fileRef} type="file" accept="image/*" hidden data-field="sheet-photo-upload" onChange={(e) => void add(e.target.files)} />}
      {problem && (
        <div className="text-xs no-print mt-1" style={{ color: "var(--color-warning)" }}>
          {problem}
        </div>
      )}
    </div>
  );
}

/**
 * THE GRID PRINTED ACROSS THE PAGE (REQUIREMENTS §111): each line of the record is a column and each
 * column a line, as F/QC/06 and F/QC/07 print their PRINTING table — "No. of Colors" over 1 to 10, then
 * Given By Client and Color Shade Verified. The cells are the record's own (the same binding, the same
 * words for a printed cell, the same highlight out of band), so what is written, checked, downloaded and
 * read back is as on any grid. The spanning heading the columns share (PRINTING) heads the table.
 */
function AcrossGrid({
  columns,
  issuedColumns,
  rows,
  fixedRows,
  editable,
  lang,
  employees,
  lists,
  onCell,
}: {
  columns: LogColumn[];
  issuedColumns: LogColumn[] | undefined;
  rows: LogSheetRow[];
  fixedRows: Record<string, string | number | null>[] | undefined;
  editable: boolean;
  lang: Parameters<typeof documentTextIn>[1];
  employees: string[];
  lists?: Record<string, string>;
  onCell: (rowId: string, key: string, value: string | number | null) => void;
}) {
  const shared = columns.length > 0 && columns.every((c) => c.group !== undefined && c.group === columns[0].group) ? columns[0].group : undefined;
  return (
    <div className="doc-table mt-4">
      <table className={editable ? "compact log-sheet log-sheet-across is-editing" : "compact log-sheet log-sheet-across"} data-across="">
        {shared && (
          <thead>
            <tr>
              <th className="col-group" colSpan={rows.length + 1}>
                {shared}
              </th>
            </tr>
          </thead>
        )}
        <tbody>
          {columns.map((c, ci) => (
            <tr key={c.key} data-column={c.key}>
              <th scope="row" className="log-sheet-across-head">
                {columnHeading(c)}
              </th>
              {rows.map((row, i) => {
                const col = effectiveColumn(c, fixedRows?.[i]);
                return (
                  <td key={row.id} className={isOutOfBand(c, row[c.key]) ? "cell-out-of-band" : ""}>
                    <CellInput
                      col={col}
                      tick={tickCell(col, row)}
                      bind={bindProps(logCellBind(row, i, col, logRowName(row, columns)))}
                      issuedLabel={issuedColumns?.[ci]?.label ?? c.label}
                      // A printed cell (the colour's number) reads in the chosen language; a written one as it was written.
                      value={col.fixed ? documentTextIn(row[c.key], lang) : row[c.key]}
                      editable={editable && writable(col)}
                      onChange={(v) => onCell(row.id, c.key, v)}
                      employees={employees}
                      list={lists?.[c.key] ?? c.list}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * ONE ANSWER ACROSS THE PAPER'S COLUMNS (REQUIREMENTS §111, part 4), as F/QC/25 prints its fourteen lines: the top
 * line holds Sr.No., the printed words' empty heading and the boxes the paper prints there (OID :- and Job Code:);
 * every line has its one answer box across the paper's four columns, but the lines written in those columns (7.1,
 * 7.2, 7.3), whose headings — GSM over Specified GSM and Tested GSM, BF, Grade of Paper — stand on the printed line
 * the paper heads them on (7, Material Specification). The cells are the record's own (the same binding, the same
 * words for a printed cell, the same highlight out of band); the record still holds every column on every line.
 */
function AnswerAcrossGrid({
  spec,
  headBoxes,
  rows,
  fixedRows,
  columns,
  issuedColumns,
  editable,
  lang,
  employees,
  lists,
  onCell,
}: {
  spec: AnswerAcross;
  /** The boxes the paper prints on the grid's top line, drawn by the sheet (they are header boxes). */
  headBoxes: React.ReactNode[];
  rows: LogSheetRow[];
  fixedRows: Record<string, string | number | null>[] | undefined;
  columns: LogColumn[];
  issuedColumns: LogColumn[] | undefined;
  editable: boolean;
  lang: Parameters<typeof documentTextIn>[1];
  employees: string[];
  lists?: Record<string, string>;
  onCell: (rowId: string, key: string, value: string | number | null) => void;
}) {
  const { answer, across, lead, headingLine, lines } = spec;
  const spans = gridHeadSpans(headBoxes.length, across.length);
  const runs = headingRuns(across);
  const twoHeadingRows = runs.some((r) => r.group !== undefined);
  const cell = (c: LogColumn, row: LogSheetRow, i: number, extra: { colSpan?: number; rowSpan?: number } = {}) => {
    const col = effectiveColumn(c, fixedRows?.[i]);
    const at = columns.indexOf(c);
    return (
      <td key={c.key} className={isOutOfBand(c, row[c.key]) ? "cell-out-of-band" : ""} {...extra}>
        <CellInput
          col={col}
          tick={tickCell(col, row)}
          bind={bindProps(logCellBind(row, i, col, logRowName(row, columns)))}
          issuedLabel={issuedColumns?.[at]?.label ?? c.label}
          // A printed cell (the line's number, its words) reads in the chosen language; a written one as it was written.
          value={col.fixed ? documentTextIn(row[c.key], lang) : row[c.key]}
          editable={editable && writable(col)}
          onChange={(v) => onCell(row.id, c.key, v)}
          employees={employees}
          list={lists?.[c.key] ?? c.list}
        />
      </td>
    );
  };
  return (
    <div className="doc-table mt-4">
      <table className={editable ? "compact log-sheet log-sheet-answer-across is-editing" : "compact log-sheet log-sheet-answer-across"} data-answer-across={answer.key}>
        <thead>
          <tr>
            {lead.map((c) => (
              <ColumnHead key={c.key} col={c} />
            ))}
            {headBoxes.length > 0 ? (
              headBoxes.map((box, bi) => (
                <th key={bi} className="grid-head-box" colSpan={spans[bi] ?? 1}>
                  {box}
                </th>
              ))
            ) : (
              <ColumnHead col={answer} colSpan={across.length} />
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            if (i === headingLine) {
              // The printed line that heads the paper's columns: its own number and words, then their headings.
              return (
                <React.Fragment key={row.id}>
                  <tr data-heading-line="">
                    {lead.map((c) => cell(c, row, i, twoHeadingRows ? { rowSpan: 2 } : {}))}
                    {runs.map((run, ri) =>
                      run.group !== undefined ? (
                        <th key={`g-${ri}`} className="col-group" colSpan={run.columns.length}>
                          {run.group}
                        </th>
                      ) : (
                        run.columns.map((c) => <ColumnHead key={c.key} col={c} rowSpan={twoHeadingRows ? 2 : undefined} />)
                      )
                    )}
                  </tr>
                  {twoHeadingRows && (
                    <tr data-heading-line="">
                      {across
                        .filter((c) => c.group !== undefined)
                        .map((c) => (
                          <ColumnHead key={c.key} col={c} />
                        ))}
                    </tr>
                  )}
                </React.Fragment>
              );
            }
            return (
              <tr key={row.id}>
                {lead.map((c) => cell(c, row, i))}
                {lines.has(i) ? across.map((c) => cell(c, row, i)) : cell(answer, row, i, { colSpan: across.length })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * How many cells the column at `at` spans on a line drawn one cell a heading (groupCellLines): the whole run of
 * columns under its heading for the run's first column, 0 for the others (drawn by the first), 1 for a column
 * under no heading.
 */
function groupSpan(columns: LogColumn[], at: number): number {
  const group = columns[at].group;
  if (group === undefined) return 1;
  if (at > 0 && columns[at - 1].group === group) return 0;
  let n = 1;
  while (at + n < columns.length && columns[at + n].group === group) n += 1;
  return n;
}

/**
 * ONE LINE OF THE GRID, drawn again only when that line changes (REQUIREMENTS
 * §76). Everything it is handed is either the line itself — a new object only
 * when one of its cells was written — or the same on every render: the layout's
 * columns, the handlers (which carry the line's id when they are called), the
 * employee names. So a keystroke in one cell of F/SYS/01's 173 lines redraws one
 * line, where it used to redraw every box on the sheet and the browser then laid
 * all 1,557 of them out again: 900 ms a keystroke on a slow laptop.
 */
const SheetRow = React.memo(function SheetRow({
  row,
  index,
  pageStart,
  spans,
  columns,
  issuedColumns,
  second,
  fixedRow,
  judge,
  groupCells,
  spanDown,
  joinsAbove,
  numbered,
  srNo,
  editable,
  lang,
  employees,
  lists,
  personKey,
  machineKey,
  supplierKey,
  lineMerges,
  linked,
  canRemove,
  tools,
  height,
  height2,
  unwritten,
  paper,
  arial,
  onCell,
  onPersonBlur,
  onMachineBlur,
  onSupplierBlur,
  onRemove,
  onInsert,
}: {
  row: LogSheetRow;
  index: number;
  /** By merged column, how many lines its cell runs down from this line — 0 where a cell above covers it (LogColumn.merged, REQUIREMENTS §111). */
  spans?: Record<string, number>;
  columns: LogColumn[];
  issuedColumns: LogColumn[] | undefined;
  /** The entry's second line, where the paper gives it one (REQUIREMENTS §111): its heading, and the column under each of `columns`. */
  second?: GridLines["second"];
  /** The line the form prints here, on a form that prints its lines. */
  fixedRow: Record<string, string | number | null> | undefined;
  /** Whether a cell is outside the band its paper prints (engine/printedBands.ts): the same function until a tolerance box changes. */
  judge: CellJudge;
  /** A line the paper prints with one cell under each heading (LogSheetLayout.groupCellLines): F/QC/11's Pass/Fail and Sign. */
  groupCells?: boolean;
  /** The printed cells of this line that stand down over the next, which continues it (continuationLines): its Sr. No. too. */
  spanDown?: string[];
  /** The printed cells of this line drawn by the line above, which it continues: and its Sr. No. */
  joinsAbove?: string[];
  /** The sheet's own Sr. No. is drawn (the form does not number its lines itself, REQUIREMENTS §102). */
  numbered: boolean;
  /** What the Sr. No. shows: the line's number, or the record's date on a sheet that writes the day there (REQUIREMENTS §111). */
  srNo?: string;
  editable: boolean;
  lang: Parameters<typeof documentTextIn>[1];
  employees: string[];
  lists?: Record<string, string>;
  /** The column that names a person HR Master Data can fill a line from (REQUIREMENTS §53). */
  personKey?: string;
  /** The column that names a machine the equipment master can fill a line from (REQUIREMENTS §74). */
  machineKey?: string;
  /** The column that names a supplier Purchase Master Data can fill a line from (REQUIREMENTS §186). */
  supplierKey?: string;
  /** Runs of a line's cells drawn as one on the lines that call for it (REQUIREMENTS §188). */
  lineMerges?: LogSheetLayout["lineMerges"];
  /** The line's cells read from another document (REQUIREMENTS §82), by column key; never stored on the line. */
  linked?: RowLinks;
  canRemove: boolean;
  /** The line's tools cell is drawn (a bin, a "+"), as the heading's. */
  tools?: boolean;
  /** The height the paper gives this line (qcIncomingGeometry.ts), in millimetres. */
  height?: number;
  /** The height the paper gives the entry's second line (F/QC/12's Deviation % line, qcCalibrationGeometry.ts). */
  height2?: number;
  /** Nobody wrote in this line while another line is written: it does not print (the owner, 25-Oct-2026). */
  unwritten?: boolean;
  /** The line a printed page starts with (LogSheetLayout.printPages, §263: the 16th on F/PRD/10, 22, 23 and 24). */
  pageStart?: boolean;
  /** The line is drawn on the paper's own table: its printed paragraphs stand as the paper sets them. */
  paper?: boolean;
  /** The columns of this line the paper sets in Arial 10 pt (qcIncomingGeometry.ts). */
  arial?: number[];
  onCell: (rowId: string, key: string, value: string | number | null) => void;
  onPersonBlur: (rowId: string | null, value: string) => void;
  onMachineBlur: (rowId: string | null, value: string) => void;
  onSupplierBlur: (rowId: string | null, value: string) => void;
  onRemove: (rowId: string) => void;
  /** A line put in under this one (F/QC/11, REQUIREMENTS §233). */
  onInsert?: (afterId: string) => void;
}) {
  // (the markers a style is laid over by, on a styled format only: every other sheet's markup is as before, §318)
  const styled = React.useContext(FormatStyled);
  // What the line is called in a downloaded file's list of boxes: its time slot, its parameter (REQUIREMENTS §81).
  const rowName = logRowName(row, columns);
  const merge = lineMergeFor(lineMerges, row, columns);
  const lineSpan = second ? 2 : undefined;
  // A second line headed with nothing (F-QC-40.C's sign under each reading, REQUIREMENTS §111): the first column — the
  // day — runs down both lines, as the one cell of the paper holds the reading and the sign.
  const leadSpans = !!second && second.label === "";
  const firstLine = (
    <tr data-line={second ? "first" : undefined} data-continues={joinsAbove ? "" : undefined} data-empty-line={unwritten ? "" : undefined} data-page-start={pageStart ? "" : undefined} style={paperRowStyle(height)}>
      {numbered && !joinsAbove && (
        <td className="text-muted" rowSpan={spanDown ? 2 : lineSpan} data-sr-no="">
          {srNo ?? index + 1}
        </td>
      )}
      {columns.map((c, ci) => {
        // ONE CELL A HEADING (REQUIREMENTS §111): on F/QC/11's Pass/Fail and Sign. lines a plate's size and Deviation
        // columns are one cell, the first column's; the record keeps the others, empty.
        const across = groupCells && c.group !== undefined ? groupSpan(columns, ci) : 1;
        if (across === 0) return null;
        // A run of the line's cells drawn as one (F/PUR/03's service provider, REQUIREMENTS §188): its first cell, across.
        if (merge && ci > merge.start && ci < merge.start + merge.count) return null;
        const mergedAcross = merge && ci === merge.start ? merge.count : 1;
        // A printed cell the line above draws down over this one (F/QC/18's DRYING TEST, §111 part 6).
        if (joinsAbove?.includes(c.key)) return null;
        // A line the form prints blank (F/HR/05's two spare topic lines)
        // has nothing fixed in it, so it is written in like any cell.
        const col = effectiveColumn(c, fixedRow);
        if (c.linkedFrom) {
          return (
            <td key={c.key}>
              <LinkedCell colKey={c.key} from={c.linkedFrom} cell={linked?.[c.key]} />
            </td>
          );
        }
        // A cell the paper merges down a run of lines is drawn on the run's first line only, across the run.
        const span = spans?.[c.key];
        if (span === 0) return null;
        // A printed cell standing down over the next line, which continues it (F/QC/18's DRYING TEST, §111 part 6).
        const rowSpan = span !== undefined && span > 1 ? span : spanDown?.includes(c.key) || (ci === 0 && leadSpans) ? 2 : undefined;
        return (
          <td
            key={c.key}
            className={judge(row, c, fixedRow) ? "cell-out-of-band" : ""}
            data-typed={c.computed && c.typable && isTyped(row, c.key) ? "" : undefined}
            title={c.computed && c.typable ? (isTyped(row, c.key) ? "Typed over the worked-out figure. Empty the cell to have it worked out again." : "Worked out. Type a figure to put your own in its place.") : undefined}
            colSpan={across > 1 ? across : mergedAcross > 1 ? mergedAcross : undefined}
            rowSpan={rowSpan}
            data-merged={span !== undefined && span > 1 ? String(span) : undefined}
            data-pf-arial={arial?.includes(ci) ? "" : undefined}
            // (F/PUR/03's SERVICE AGREEMENT across its six document columns, centred; a supplier's name on one line: §309)
            data-line-merge={mergedAcross > 1 ? "" : undefined}
            data-one-line={c.oneLine ? "" : undefined}
            data-style-col={styled ? c.key : undefined}
          >
            <CellInput
              col={col}
              tick={tickCell(col, row)}
              bind={bindProps(logCellBind(row, index, col, rowName))}
              issuedLabel={issuedColumns?.[ci]?.label ?? c.label}
              // A printed cell — the parameter, the material, the specification
              // the form prints down its side — reads in the chosen language;
              // a written one reads exactly as it was written. Its own number is the Sr. No.'s (§102).
              value={col.fixed ? documentTextIn(numbered ? withoutLineNumber(printedCell(row, c.key, fixedRow), index + 1) : printedCell(row, c.key, fixedRow), lang) : row[c.key]}
              editable={editable && writable(col)}
              paper={paper}
              onChange={(v) => onCell(row.id, c.key, v)}
              employees={employees}
              list={personKey === c.key ? "hr-master-people" : machineKey === c.key ? "equipment-machines" : supplierKey === c.key ? SUPPLIER_NAMES_LIST : (lists?.[c.key] ?? c.list)}
              onBlur={
                personKey === c.key
                  ? (v) => onPersonBlur(row.id, v)
                  : machineKey === c.key
                    ? (v) => onMachineBlur(row.id, v)
                    : supplierKey === c.key
                      ? (v) => onSupplierBlur(row.id, v)
                      : col.unitFrom
                      ? (v) => {
                          // The unit of the cell it is read against (F/QC/12: "100.002" → "100.002gm").
                          const withUnit = unitized(v, row[col.unitFrom!]);
                          if (withUnit && withUnit !== v) onCell(row.id, c.key, withUnit);
                        }
                      : undefined
              }
            />
          </td>
        );
      })}
      {(tools ?? canRemove) && (
        <td className="pf-remove" rowSpan={lineSpan}>
          {onInsert && (
            <button className="btn btn-ghost btn-sm btn-icon" data-action="insert-row" onClick={() => onInsert(row.id)} title="Add a row below" aria-label="Add a row below">
              <FiPlus size={13} />
            </button>
          )}
          {canRemove && (
            <button className="btn btn-ghost btn-sm btn-icon" data-action="remove-row" onClick={() => onRemove(row.id)} title="Remove row" aria-label="Remove row">
              <FiTrash2 size={13} />
            </button>
          )}
        </td>
      )}
    </tr>
  );
  if (!second) return firstLine;
  // THE ENTRY'S SECOND LINE (REQUIREMENTS §111): its heading in the first column, and under each
  // column of the first line the column the paper draws beneath it — F/QC/12's Deviation % under
  // each Tested Value. The values are the same line's; nothing is stored apart.
  return (
    <>
      {firstLine}
      <tr data-line="second" className="log-second-line" data-empty-line={unwritten ? "" : undefined} style={paperRowStyle(height2)}>
        {columns.map((c, ci) => {
          if (ci === 0) {
            if (leadSpans) return null;
            return (
              <td key={c.key} className="second-line-label">
                {second.label}
              </td>
            );
          }
          const under = second.under[ci];
          if (!under) return <td key={c.key} />;
          return (
            <td key={c.key} className={judge(row, under, fixedRow) ? "cell-out-of-band" : ""} data-beneath={under.key}>
              <CellInput
                col={under}
                tick={tickCell(under, row)}
                bind={bindProps(logCellBind(row, index, under, rowName))}
                issuedLabel={under.label}
                value={row[under.key]}
                editable={editable && writable(under)}
                onChange={(v) => onCell(row.id, under.key, v)}
                employees={employees}
                list={lists?.[under.key] ?? under.list}
              />
            </td>
          );
        })}
      </tr>
    </>
  );
});

/**
 * One box above or below the grid, drawn again only when its own value changes
 * (REQUIREMENTS §76) — F/SYS/04's eighty boxes are not redrawn for a keystroke in
 * its objectives table. The handlers are the sheet's stable ones and are handed
 * the box's key when they are called.
 */
const SheetBox = React.memo(function SheetBox({
  field,
  issuedLabel,
  value,
  editable,
  onBox,
  employees,
  list,
  onBoxBlur,
  inTable,
  outOfBand,
  ordinals,
  labelShown,
  onLabel,
}: {
  field: LogHeaderField;
  issuedLabel: string;
  value: string;
  editable: boolean;
  onBox: (key: string, value: string) => void;
  employees: string[];
  list?: string;
  /** The person or machine fetch a box offers when it is left (REQUIREMENTS §53, §74); called with no line. */
  onBoxBlur?: (rowId: string | null, value: string) => void;
  /** A cell of the paper's table of boxes (boxTable, REQUIREMENTS §111). */
  inTable?: boolean;
  /** Outside the paper's tolerance of the box it is judged against (LogHeaderField.within, REQUIREMENTS §111 rule 2). */
  outOfBand?: boolean;
  /** The paper sets "1st", "2nd" as small raised letters (a paper form's boxes). */
  ordinals?: boolean;
  /** The label as the record words it, typed over where it stands (REQUIREMENTS §189). */
  labelShown?: string;
  onLabel?: (key: string, words: string) => void;
}) {
  return (
    <HeaderFieldInput
      field={field}
      issuedLabel={issuedLabel}
      value={value}
      editable={editable}
      onChange={(v) => onBox(field.key, v)}
      employees={employees}
      list={list}
      onBlur={onBoxBlur ? (v) => onBoxBlur(null, v) : undefined}
      inTable={inTable}
      outOfBand={outOfBand}
      ordinals={ordinals}
      labelShown={labelShown}
      onLabel={onLabel ? (w) => onLabel(field.key, w) : undefined}
    />
  );
});

function HeaderFieldInput({
  field,
  issuedLabel,
  value,
  editable,
  onChange,
  employees,
  list,
  onBlur,
  inTable = false,
  outOfBand = false,
  ordinals = false,
  labelShown,
  onLabel,
}: {
  field: LogHeaderField;
  /** The label AS ISSUED — which boxes offer the employee list cannot depend on the language being read (REQUIREMENTS §58). */
  issuedLabel: string;
  value: string;
  editable: boolean;
  onChange: (v: string) => void;
  employees: string[];
  /** A suggestion list of its own (HR Master Data's people), in place of the employees. */
  list?: string;
  onBlur?: (v: string) => void;
  /** A cell of the paper's table of boxes (boxTable, REQUIREMENTS §111): the table's words head it. */
  inTable?: boolean;
  /** Outside the paper's tolerance (LogHeaderField.within): highlighted as a reading outside its band is. */
  outOfBand?: boolean;
  /** The paper sets "1st", "2nd" as small raised letters (a paper form's boxes). */
  ordinals?: boolean;
  /** The label as the record words it (REQUIREMENTS §189): typed over where it stands when `onLabel` is given. */
  labelShown?: string;
  onLabel?: (words: string) => void;
}) {
  // (the markers a style is laid over by, on a styled format only: every other sheet's markup is as before, §318)
  const styled = React.useContext(FormatStyled);
  // THE LABEL AS THIS RECORD WORDS IT (REQUIREMENTS §189): the paper's label (set as the paper sets it) until typed over;
  // on a record that can be written on, the words take the caret where they stand, asked first.
  const ownLabel = field.printedLabel ?? field.label;
  const typedLabel = labelShown !== undefined && labelShown !== ownLabel ? labelShown : null;
  const labelWords = (drawn: React.ReactNode): React.ReactNode =>
    onLabel ? (
      <EditableWords shown={labelShown ?? ownLabel} editable={editable} onChange={onLabel} label={`The label ${ownLabel}`}>
        {typedLabel ?? drawn}
      </EditableWords>
    ) : (
      (typedLabel ?? drawn)
    );
  // A CELL OF THE PAPER'S TABLE OF BOXES (REQUIREMENTS §111) — F/QC/06's LABEL STOCK — is headed by the
  // table's own words, so it draws no label of its own: its name is what a screen reader says. Every other
  // box stands under its label, in its column of the line where the paper puts it there (paperColumn).
  const named = inTable ? { "aria-label": field.label } : {};
  // THE WORDS THE PAPER PRINTS UNDER THE BOX (REQUIREMENTS §111, part 4): "QA INSPECTOR" under the space INSPECTED BY
  // is signed in. Printed words, not a value: a downloaded file names the box by its label, as before.
  const below = field.printedBelow ? (
    <span className="box-printed-below" aria-hidden="true" data-printed-below={field.key}>
      {field.printedBelow}
    </span>
  ) : null;
  const box = (plain: string, label: React.ReactNode, body: React.ReactNode) => {
    const className = outOfBand ? `${plain} field-out-of-band` : plain;
    return inTable ? (
      <div className={`${className} field-in-table`} data-box={field.key} data-style-box={styled ? field.key : undefined}>
        {body}
      </div>
    ) : (
      <div className={below ? `${className} field-printed-below` : className} {...paperColumnProps(field)} data-style-box={styled ? field.key : undefined}>
        {label}
        {body}
        {below}
      </div>
    );
  };
  // A box that names a PERSON offers the employee names. "Machine Name:",
  // "Name of Equipment:" and "EQUIPMENT NAME" name a machine (REQUIREMENTS §74),
  // and offering them the people on the payroll put a person's name one tap
  // away from a machine's box. "Sign" is a word of its own: "Designation" holds
  // a post, not a person (REQUIREMENTS §76).
  // A Gujarati paper's label is read by its English (F/QC/13's "ઓપરેટર", "QA પર્સન", REQUIREMENTS §111).
  const readLabel = `${issuedLabel} ${documentTextIn(issuedLabel, "en")}`;
  const isName =
    /operator|name|inspected|person|\bsign/i.test(readLabel) && field.type === "text" && !/job name|customer name|product name|reason|machine|equipment|equipoment/i.test(readLabel);
  // Where the box's value lives in the record — header and footer boxes alike
  // live in data.header — for an edited Excel file read back (REQUIREMENTS §81).
  // A box the sheet works out is not bound.
  const bound = bindProps(logHeaderBind(field));
  // A BOX THE PAPER FILLS IN PRINT — F/QC/11's Device ID No "1-54, 2-55, 3-56, 4-57" — reads as the
  // paper prints it, as text, and is never typed into (REQUIREMENTS §111). What a record holds there is
  // the same words (engine/paperLayout.ts), so nothing is bound.
  if (isPrintedBox(field)) {
    return box(
      "field",
      <label>{labelWords(ownLabel)}</label>,
      <span className="cell-text notranslate" translate="no" data-printed={field.key}>
        {field.printed}
      </span>
    );
  }
  // A box WORKED OUT from the sheet — F/MKT/02's totals and its % Satisfaction
  // Index (REQUIREMENTS §77) — reads as text, as a worked-out cell does.
  if (field.computed) {
    return box(
      "field",
      <label>{labelWords(ownLabel)}</label>,
      <span className="cell-text notranslate" translate="no" data-computed={field.key}>
        {value}
      </span>
    );
  }
  // The "*" of a box that must be written is the screen's mark, not the paper's: it does not print
  // (REQUIREMENTS §111, part 4 — the incoming records printed "Date of Inspection *").
  const required = field.required ? <span className="no-print"> *</span> : null;
  const label = (
    <label>
      {field.inSentence ? field.inSentence.before : labelWords(ordinals ? withOrdinals(ownLabel) : ownLabel)}
      {required}
    </label>
  );
  // A block of prose is its own kind of box: it takes the width of the row it
  // sits in and grows with what is written (REQUIREMENTS §68).
  if (field.type === "paragraph") {
    return box("field field-paragraph", label, <ParagraphInput value={value} editable={editable} onChange={onChange} bind={bound} />);
  }
  const input = (
    <input
      className="input input-sm"
      {...bound}
      {...named}
      type={field.type === "date" ? "date" : field.type === "time" ? "time" : "text"}
      // An empty date or time box prints empty, not "dd-mm-yyyy" (REQUIREMENTS §111, styles.css).
      data-empty={value ? undefined : ""}
      list={list ?? (isName ? "log-sheet-employees" : undefined)}
      disabled={!editable}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
    />
  );
  // THE PAPER'S HEADING, WRITTEN BY THE PERSON (REQUIREMENTS §111, the review of 13-Oct-2026): F/QC/29's "PSL Analysis
  // Report", centred over the table in bold with no label. The label stays the box's name for a downloaded file and a
  // screen reader, and is not printed.
  if (field.asHeading && field.type === "text") {
    return box("field field-as-heading", <label className="sr-only">{field.label}</label>, input);
  }
  // THE VALUE INSIDE THE PAPER'S SENTENCE (REQUIREMENTS §111, part 4): "This material should be retested on
  // 03/07/2022 before usage." on one line. The words after the box are printed words: a downloaded file names
  // the box by the words before it and holds the date alone, as before.
  if (field.inSentence && field.type !== "select" && field.type !== "yesno") {
    return box(
      "field field-in-sentence",
      label,
      <>
        {input}
        <span className="field-sentence-after" aria-hidden="true">
          {field.inSentence.after}
        </span>
      </>
    );
  }
  // A BOX THE FORM PRINTS AS A CHOICE is offered as one, and "yesno"
  // means the same thing here as it does in the grid above: the two
  // answers, without them having to be written out in the layout. It did
  // not, and so F/PUR/01's "DO YOU HOLD ISO 9001 ... CERTIFICATION:"
  // asked a yes-or-no question and gave a free text box to answer it
  // (REQUIREMENTS §68, found while adding F/STR/01 in §71, whose stamp is
  // seven such questions).
  if (field.type !== "select" && field.type !== "yesno") return box("field", label, input);
  const listed = field.type === "yesno" ? ["Yes", "No"] : (field.options ?? []);
  // A name written before the box was a choice (F/QC/15-A to G's machine box, §461) stays shown and printed, and can be
  // changed, as the grid's choices keep theirs (§437).
  const choices = typeof value === "string" && value && !listed.includes(value) ? [value, ...listed] : listed;
  const choice = (
    <select className="input input-sm" {...bound} {...named} data-empty={value ? undefined : ""} disabled={!editable} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select…</option>
      {choices.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
  // THE CHOICES THE PAPER PRINTS ACROSS THE LINE (REQUIREMENTS §111, part 4): an incoming record's "LOT STATUS
  // ⇒ ACCEPTED | REJECT & SEND BACK TO SUPPLIER / SCRAP | SEGREGATION | ACCEPTED ON DEVIATION", the one that
  // holds marked. Open for writing, the choice box is what is used and the words print; signed off, the words
  // are what is shown. The choice box stays the record's bound box either way (the downloads, a screen reader).
  const words = choiceWords(field, value);
  if (words) {
    return box(
      `field field-choices-across${editable ? " is-editable" : ""}`,
      label,
      <>
        {choice}
        <span className="choices-across" aria-hidden="true" data-choices-across={field.key}>
          {words.map((w) => (
            <span key={w.option} className={w.chosen ? "choice-across is-chosen" : "choice-across"} data-chosen={w.chosen ? "" : undefined}>
              {w.word}
            </span>
          ))}
        </span>
      </>
    );
  }
  return box("field", label, choice);
}

/**
 * The box a form prints for a block of prose. It is never given a placeholder —
 * a hint sitting in an empty box on a controlled record could be read as
 * something somebody wrote — and it is sized to what it holds, so the whole
 * block is on the paper with no scrollbar cutting it off. A record that cannot
 * be written on shows the block as text, exactly as it was written.
 */
const SIZES_ITSELF = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("field-sizing", "content");

function ParagraphInput({ value, editable, onChange, bind }: { value: string; editable: boolean; onChange: (v: string) => void; bind?: Record<string, string> }) {
  const box = React.useRef<HTMLTextAreaElement | null>(null);
  React.useLayoutEffect(() => {
    // A browser that sizes the box to its words by itself (styles.css,
    // field-sizing) is left to: measuring every box in turn made opening a form
    // of 37 of them for Edit wait on 37 layouts (REQUIREMENTS §76).
    if (SIZES_ITSELF) return;
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, editable]);
  if (!editable) {
    return (
      <p className="paragraph-text notranslate" translate="no" {...bind}>
        {value}
      </p>
    );
  }
  return <textarea ref={box} className="input input-sm input-paragraph" {...bind} rows={2} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/** The paper underlines the words that open a line (F/QC/15's "Line Clearance *", and the "Line Clearance*" heading). */
function underlinedLead(text: string, lead: RegExp = /^Line Clearance \*/): React.ReactNode {
  const m = lead.exec(text);
  return m ? (
    <>
      <u>{m[0]}</u>
      {text.slice(m[0].length)}
    </>
  ) : (
    text
  );
}

/** "1st SUBSTRATE", "2nd Pass": the paper sets st / nd / rd after a figure as small raised letters. */
function withOrdinals(text: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const find = /(\d)(st|nd|rd|th)\b/g;
  let last = 0;
  for (let m = find.exec(text); m; m = find.exec(text)) {
    parts.push(text.slice(last, m.index + 1), <sup key={m.index}>{m[2]}</sup>);
    last = m.index + 1 + m[2].length;
  }
  if (last === 0) return text;
  parts.push(text.slice(last));
  return <>{parts}</>;
}

/** A line of a printed cell that the paper sets in bold: capitals ending in a colon ("PVC BLOWN:", "PET:"). */
const PAPER_HEADING_LINE = /^[A-Z][A-Z .&/+-]*:$/;

function CellInput({
  col,
  issuedLabel,
  value,
  editable,
  onChange,
  employees,
  list,
  onBlur,
  bind,
  paper,
  tick,
}: {
  col: LogColumn;
  /** As in HeaderFieldInput: the issued label, so a signature column is one in either language. */
  issuedLabel: string;
  value: string | number | null | undefined;
  editable: boolean;
  onChange: (v: string | number | null) => void;
  employees: string[];
  list?: string;
  onBlur?: (v: string) => void;
  /** Where the cell's value lives in the record (REQUIREMENTS §81) — on the box, and on the words a locked sheet shows. None on a printed cell. */
  bind?: Record<string, string>;
  /** On the paper's own table: a printed cell's lines are the paper's paragraphs, a heading of a few capitals ending in a colon in bold (F/QC/05's PVC BLOWN:). */
  paper?: boolean;
  /** A tick box (LogColumn.tickOnLinesWith, §378): a click puts the tick, another takes it off. */
  tick?: boolean;
}) {
  const suggestId = React.useId();
  // A TICK BOX (F/HR/15's and F/HR/16's area boxes, REQUIREMENTS §378): the box shows the tick, a click (or Space / Enter) puts it or
  // takes it off. It stays a box with its value, so the print, Word and Excel read the tick as they read a written box; a word
  // written before the tick shows as written, and a click clears it.
  if (tick && !col.fixed) {
    const shown = String(value ?? "").trim();
    const toggle = () => onChange(shown ? "" : TICK);
    return (
      <input
        className="input input-sm tick-box"
        {...bind}
        data-tick={shown === TICK ? "on" : ""}
        readOnly
        disabled={!editable}
        value={shown}
        aria-label={`${col.label}: ${shown ? "ticked, click to clear" : "click to tick"}`}
        title={editable ? (shown ? "Click to clear" : "Click to tick") : undefined}
        onClick={editable ? toggle : undefined}
        onKeyDown={
          editable
            ? (e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  toggle();
                }
              }
            : undefined
        }
        style={{ cursor: editable ? "pointer" : undefined, textAlign: "center", caretColor: "transparent", fontWeight: 700 }}
      />
    );
  }
  // A TIME FROM - TO (F/SYS/06's Audit Time, §475): the box shows and takes the words; the From and To pickers under it
  // write "9:00 am to 1:30 pm". The pickers never print.
  if (col.timeRange && col.type === "text" && !col.fixed) {
    const shown = String(value ?? "");
    const { from, to } = timeRangeOf(shown);
    const picker = (which: "from" | "to", at: string) => (
      <select
        className="input input-sm"
        data-action={`time-${which}`}
        aria-label={`${col.label} ${which === "from" ? "from" : "to"}`}
        value={at}
        onChange={(e) => onChange(which === "from" ? timeRangeWords(e.target.value, to) : timeRangeWords(from, e.target.value))}
      >
        <option value="">{which === "from" ? "From" : "To"}</option>
        {(at && !QUARTER_HOURS.includes(at) ? [at, ...QUARTER_HOURS] : QUARTER_HOURS).map((t) => (
          <option key={t} value={t}>
            {clockWords(t)}
          </option>
        ))}
      </select>
    );
    return (
      <span className="pick-more time-range">
        <textarea
          className="input input-sm"
          {...bind}
          rows={Math.max(2, Math.ceil(shown.length / 16))}
          data-empty={shown === "" ? "" : undefined}
          disabled={!editable}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
        />
        {editable && (
          <span className="time-range-pick no-print">
            {picker("from", from)}
            {picker("to", to)}
          </span>
        )}
      </span>
    );
  }
  // SEVERAL NAMES IN ONE CELL (F/SYS/06's Auditee, §474): the box takes any words; the picker under it adds a name after
  // the ones written ("Shail Patel / Kapila Barad"), offering only those not in the cell yet. The picker never prints.
  if (col.pickMore && col.type === "text" && !col.fixed) {
    const { names, joiner } = col.pickMore;
    const shown = String(value ?? "");
    const inCell = pickedNames(shown, joiner).map((n) => n.toLowerCase());
    const left = names.filter((n) => !inCell.includes(n.toLowerCase()));
    return (
      <span className="pick-more">
        {/* (a box that wraps, so "Shail Patel / Kapila Barad / Virat Rajgor" reads whole on the screen too) */}
        <textarea
          className="input input-sm"
          {...bind}
          rows={Math.max(2, Math.ceil(shown.length / 16))}
          data-empty={shown === "" ? "" : undefined}
          disabled={!editable}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
        />
        {editable && left.length > 0 && (
          <select
            className="input input-sm pick-more-add no-print"
            data-action="pick-more"
            aria-label={`Add a name to ${col.label}`}
            value=""
            onChange={(e) => {
              if (e.target.value) onChange(withPickedName(shown, e.target.value, joiner));
            }}
          >
            <option value="">+ Add name</option>
            {left.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
      </span>
    );
  }
  // A LINE'S PRINTED WORDS (a parameter, a specification, a check point's question) are drawn as the paper draws them,
  // and typed over on the record while it can be written on (REQUIREMENTS §135): the record's own words for the line.
  if (col.fixed && paper) {
    return (
      <EditableWords className="pf-text" shown={String(value ?? "")} editable={editable} onChange={(w) => onChange(w)} label={col.label}>
        {String(value ?? "").split("\n").map((line, i) => (
          <span key={i} className={PAPER_HEADING_LINE.test(line) ? "pf-par pf-bold" : "pf-par"}>
            {withOrdinals(line)}
          </span>
        ))}
      </EditableWords>
    );
  }
  if (col.fixed) {
    return (
      <EditableWords
        className={`text-sm ${col.key === "specification" || col.key === "testChart" ? "text-muted" : "font-semibold"}`}
        style={{ whiteSpace: "pre-line" }}
        shown={String(value ?? "")}
        editable={editable}
        onChange={(w) => onChange(w)}
        label={col.label}
      >
        {value ?? ""}
      </EditableWords>
    );
  }
  // A STANDARD NOBODY TYPES OVER (F/QC/12's weights, the owner, 30-Oct-2026, REQUIREMENTS §146): the format's own figure
  // on every line, shown as words, never a box.
  if (col.locked) {
    return (
      <span className="cell-text notranslate" translate="no" data-locked={col.key}>
        {value ?? ""}
      </span>
    );
  }
  // A sheet that cannot be written on (a preview, a submitted or verified record)
  // shows what is written as text: the same words, without a greyed-out box —
  // and a fraction of the page to build (a disabled choice box carried every
  // option with it).
  if (!editable) {
    const shown = value === null || value === undefined ? "" : col.type === "date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDisplayDate(value) : String(value);
    // What was WRITTEN into the record — a reading, a name signed, a remark —
    // reads exactly as it was written in either language (REQUIREMENTS §58).
    // The form's own printed cells are above, and those do follow the language.
    // A date stays on one line, never broken at a dash (REQUIREMENTS §183: F/HR/01's "01-04-" over "2014"); the print fits
    // the grid to the page with it.
    return (
      <span className={`cell-text notranslate${CELL_DATE.test(shown.trim()) ? " cell-date" : ""}`} translate="no" data-box-kind={col.type} {...bind}>
        {shown}
      </span>
    );
  }
  if (col.type === "number") {
    return (
      <input
        type="number"
        step={col.decimals === 0 ? 1 : Math.pow(10, -(col.decimals ?? 2))}
        className="input input-sm"
        {...bind}
        disabled={!editable}
        value={value === null || value === undefined ? "" : value}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        title={col.unit}
      />
    );
  }
  if (col.type === "yesno" || col.type === "select") {
    const listed = col.type === "yesno" ? ["Yes", "No"] : (col.options ?? []);
    // A value written before the column was a choice (or since taken off its list) stays shown, and can be changed (§437).
    const opts = typeof value === "string" && value && !listed.includes(value) ? [value, ...listed] : listed;
    return (
      <select className="input input-sm" {...bind} data-empty={value ? undefined : ""} disabled={!editable} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {opts.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  // A cell of several lines — a bulleted observation, a requirement's text —
  // is written in a box that keeps its line breaks (REQUIREMENTS §76). It is
  // sized by the stylesheet (field-sizing) and its line count, never measured
  // in a layout effect: a checklist of 150 such cells would otherwise force 150
  // reflows as it opened on a slow laptop.
  if (col.multiline && col.type === "text") {
    const written = typeof value === "string" ? value : value === null || value === undefined ? "" : String(value);
    return (
      <textarea
        className="input input-sm input-cell-multiline"
        {...bind}
        rows={Math.min(8, Math.max(2, written.split("\n").length))}
        value={written}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
      />
    );
  }
  const isSign = !!col.autoFill?.sign || /\bsign|by$/i.test(issuedLabel);
  // A NAME PICKED OR TYPED (F/STR/02's ISSUED TO (NAME), §447): the column's words offered on the box, any other written.
  if (col.suggest?.length && col.type === "text") {
    return (
      <>
        <input
          type="text"
          className="input input-sm"
          {...bind}
          data-suggest=""
          data-empty={value === null || value === undefined || value === "" ? "" : undefined}
          list={suggestId}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
        />
        <datalist id={suggestId}>
          {col.suggest.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </>
    );
  }
  return (
    <input
      type={col.type === "time" ? "time" : col.type === "date" ? "date" : "text"}
      className="input input-sm"
      {...bind}
      // An empty date or time box prints empty, not "dd-mm-yyyy" or "--:--" (REQUIREMENTS §111, styles.css).
      data-empty={value === null || value === undefined || value === "" ? "" : undefined}
      list={list ?? (isSign && employees.length ? "log-sheet-employees" : undefined)}
      disabled={!editable}
      value={(value as string) ?? ""}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined}
    />
  );
}

/**
 * F/SYS/10 -> F/SYS/03 (REQUIREMENTS §480): when an NC needs a controlled document changed, its Document Change Request is
 * made from the report (the reason is the NC) and opened; a second press opens the one already made. Screen only.
 */
function NcDocumentChangeButton({ recordId }: { recordId: string }) {
  const { navigate } = useRouter();
  return (
    <div className="nc-doc-change no-print">
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        data-action="nc-document-change"
        onClick={() => {
          const id = requestFromNc(recordId);
          if (id) navigate(routeForRecord(docRepo.getByIdUnscoped(CHANGE_REQUEST_ID), id));
        }}
      >
        Document change needed: make F/SYS/03 from this NC
      </button>
    </div>
  );
}
