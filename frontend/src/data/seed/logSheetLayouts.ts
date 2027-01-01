import { withIndexRanges } from "../../../../indexing/rangeRuntime";
import { withPageFields } from "../../../../indexing/pageLayout";
import { formulaTimeOf } from "../../../../indexing/formulaRuntime";
import type { LogColumn, LogHeaderField, LogSheetLayout } from "../../types";
import { HR_LAYOUTS } from "./hrLayouts";
import { CALIBRATION_PROCEDURE, QC_CALIBRATION_LAYOUTS } from "./qcCalibrationLayouts";
import { FLEXO_INK_SYSTEM_NOTE, INCOMING_ADDRESS, OBSERVATION_BAND, QC_INCOMING_LAYOUTS, signatureBoxes } from "./qcIncomingLayouts";
import { FQC13_WITHDRAWN_LINES, QC_IN_PROCESS_LAYOUTS } from "./qcInProcessLayouts";
import { LINE_CLEARANCE_TITLE_LINES, QC_LINE_CLEARANCE_LAYOUTS } from "./qcLineClearanceLayouts";
import { QC_GUJARATI_LINE_CLEARANCE_LAYOUTS } from "./qcGujaratiLineClearanceLayouts";
import { PRINTING_AIDS_WITHDRAWN_LINE, QC_REGISTER_LAYOUTS, TOLERANCE_CARD_NOTE } from "./qcRegisterLayouts";
import { COA_WITHDRAWN_LINES, QC_COA_LAYOUTS } from "./qcCoaLayouts";
import { QC_REPORT_LAYOUTS, QC_REPORT_WITHDRAWN_LINES } from "./qcReportLayouts";
import { QC_TEST_RELIABILITY_LAYOUTS } from "./qcTestReliabilityLayouts";
import { QC_TEMPERATURE_LAYOUTS } from "./qcTemperatureLayouts";
import { RECOMMENDED_40C, recommendedBands } from "./recommendedRange";
import { QC_RULER_VERIFICATION_LAYOUTS } from "./qcRulerVerificationLayouts";
import { PURCHASE_LAYOUTS } from "./purchaseLayouts";
import { DISPATCH_LAYOUTS } from "./dispatchLayouts";
import { STORE_LAYOUTS } from "./storeLayouts";
import { MAINTENANCE_LAYOUTS } from "./maintenanceLayouts";
import { SYS_DOCUMENT_CONTROL_LAYOUTS } from "./sysDocumentControlLayouts";
import { SYS_MANAGEMENT_REVIEW_LAYOUTS } from "./sysManagementReviewLayouts";
import { SYS_INTERNAL_AUDIT_LAYOUTS } from "./sysInternalAuditLayouts";
import { SYS_HARA_TRACEABILITY_LAYOUTS } from "./sysHaraTraceabilityLayouts";
import { MKT_LAYOUTS } from "./mktLayouts";
import { PRODUCTION_LAYOUTS } from "./productionLayouts";
import { SLEEVE_LOGBOOK_LAYOUTS } from "./sleeveLogbookLayouts";
import { DRIVE_LAYOUTS_332 } from "./driveLayouts332";
import { POUCH_10AB_LAYOUTS } from "./prdPouch10ab";
import { QC_PORTABLE_ITEMS_LAYOUT } from "./qcPortableItems341";
import { QC_CURING_TIME_LAYOUT } from "./qcCuringTime410";
import { SYS_LAYOUTS_490 } from "./sysMonthlyRegisters490";
import { formatEditFor } from "../formatEdits";
import { withoutLineNumber } from "../../engine/lineNumbers";

// Grid layouts for every "log-sheet" document, transcribed from the
// photographed specimens in the uploaded "Audit documents.zip" (WhatsApp
// images dated 2026-09-07). Column headings and instruction text are kept
// verbatim; specimen rows are the actual handwritten values (best-effort
// reads of handwriting are flagged in docs/REQUIREMENTS.md).

/**
 * F-QC-40.C's six readings, each "... HRS TEMP. + SIGN": the temperature, and under it in the same cell the sign of who
 * took it (REQUIREMENTS §111, the review of 13-Oct-2026). The sign is a column of its own drawn on the entry's second
 * line, beneath its reading, with no heading of its own; the shift's QC tester signs (the day's three, the night's three).
 */
/** The hot room's band, read from the line printed above its table (RECOMMENDED_40C: 45°C ± 2°C). */
const HOT_ROOM_BAND = recommendedBands(RECOMMENDED_40C)[0];

const hotRoomReading = (key: string, heading: string, time: string): LogColumn[] => [
  { key, label: heading, type: "number", unit: "°C", ...HOT_ROOM_BAND, decimals: 0, required: true, width: 110 },
  {
    key: `${key}Sign`,
    label: `${heading.replace(/ TEMP\. \+ SIGN$/, "")} SIGN`,
    type: "text",
    required: true,
    beneath: key,
    width: 110,
    autoFill: { sign: true, byShift: { day: "Jeni", night: "Singh" }, atTime: time },
  },
];

// F-QC-30's day, as its page is written (REQUIREMENTS §111 part 6): 9:00 to 07:00 — twenty-three readings, the next
// day's first at 9:00. DCRS printed an 08:00 line the page does not have, and filled it on its specimen with the
// next morning's 9:00 reading (7/9/26, 19.59, Jeni).
const HOURLY_SLOTS = [
  "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00",
  "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00", "01:00", "02:00",
  "03:00", "04:00", "05:00", "06:00", "07:00",
];

export const LOG_SHEET_LAYOUTS: Record<string, LogSheetLayout> = {
  // ---- F-QC-30 — Lamination Adhesive Viscosity Record (Rev 00, 15.12.2024)
  // As the paper (REQUIREMENTS §111): Sr. No. | Date/Time | Viscosity (20.0 ± 1.0 Sec.) | Tested By, and
  // nothing printed above the grid — the specification is in the Viscosity heading, where the paper prints it
  // and where it sets the band a reading outside is highlighted by. The owner crossed out the line DCRS
  // printed above. The Sr. No. column numbers the lines: on 14-Oct-2026 he sent a phone picture of the date
  // standing in it ("there is a separate column for Sr. Number but there the date is coming ... I don't want
  // this in any document"), so the day is the header's DATE alone and srNoShowsDate is set on no issued format.
  "qc-viscosity": {
    documentId: "qc-viscosity",
    // "Viscosity (20.0 ± 1.0 Sec.)" and "Tested By" in the paper's own letters, not the sheet's capitals (§111 part 6).
    headingsAsPrinted: true,
    headerFields: [],
    columns: [
      { key: "time", label: "Date/Time", type: "time", fixed: true, width: 90 },
      { key: "viscosity", label: "Viscosity (20.0 ± 1.0 Sec.)", type: "number", unit: "Sec.", nominal: 20.0, min: 19.0, max: 21.0, decimals: 2, required: true, width: 150 },
      { key: "testedBy", label: "Tested By", type: "text", required: true, autoFill: { sign: true, byShift: { day: "Jeni", night: "Singh" } }, width: 140 },
    ],
    rowMode: { kind: "timeSlots", slots: HOURLY_SLOTS, slotKey: "time" },
    specimenRows: [
      { time: "09:00", viscosity: 19.93, testedBy: "Jeni" }, { time: "10:00", viscosity: 20.19, testedBy: "Jeni" },
      { time: "11:00", viscosity: 21.08, testedBy: "Jeni" }, { time: "12:00", viscosity: 20.96, testedBy: "Jeni" },
      { time: "13:00", viscosity: 21.0, testedBy: "Jeni" }, { time: "14:00", viscosity: 20.89, testedBy: "Jeni" },
      { time: "15:00", viscosity: 19.73, testedBy: "Jeni" }, { time: "16:00", viscosity: 19.92, testedBy: "Jeni" },
      { time: "17:00", viscosity: 19.2, testedBy: "Jeni" }, { time: "18:00", viscosity: 20.12, testedBy: "Singh" },
      { time: "19:00", viscosity: 20.52, testedBy: "Singh" }, { time: "20:00", viscosity: 20.54, testedBy: "Singh" },
      { time: "21:00", viscosity: 20.16, testedBy: "Singh" }, { time: "22:00", viscosity: 19.78, testedBy: "Singh" },
      { time: "23:00", viscosity: 20.15, testedBy: "Singh" }, { time: "00:00", viscosity: 20.89, testedBy: "Singh" },
      { time: "01:00", viscosity: 20.58, testedBy: "Singh" }, { time: "02:00", viscosity: 19.76, testedBy: "Singh" },
      { time: "03:00", viscosity: 19.87, testedBy: "Singh" }, { time: "04:00", viscosity: 19.52, testedBy: "Singh" },
      { time: "05:00", viscosity: 19.78, testedBy: "Singh" }, { time: "06:00", viscosity: 19.16, testedBy: "Singh" },
      { time: "07:00", viscosity: 19.76, testedBy: "Singh" },
    ],
    specimenSource: "WhatsApp Image 2026-09-07 at 2.15.18 PM.jpeg (F-QC-30, filled 6/9/26 – 7/9/26)",
  },

  // ---- F-QC-32 — Adhesive Mixing Ratio Record (Rev 00, 15.12.2024)
  // As the paper (REQUIREMENTS §111): Sr. No. | Date | Time | Adhesive (kg) | Hardener (kg) | Ethyl (kg) |
  // Viscosity (Sec.) | Remark | Checked by | Verified by. The Date column was missing; nothing is printed above
  // the grid (DCRS's "One row per adhesive batch mixed..." was its own explanation, not the paper's).
  "qc-adhesive-mixing": {
    documentId: "qc-adhesive-mixing",
    // "Adhesive (kg)", "Viscosity (Sec.)", "Checked by" in the paper's own letters, not the sheet's capitals (§111 part 6).
    headingsAsPrinted: true,
    headerFields: [],
    columns: [
      // The day the batch was mixed: the record's date (a line written after midnight is changed by the person).
      { key: "date", label: "Date", type: "date", width: 130, autoFill: { dueDate: true } },
      { key: "time", label: "Time", type: "time", required: true, width: 90, autoFill: { nowTime: true } },
      // Weighed set quantities — always the same 15 / 1.65 / 19.5 on the
      // specimen, so they are copied exactly (band only drives highlighting).
      { key: "adhesive", label: "Adhesive (kg)", type: "number", unit: "kg", min: 14.5, max: 15.5, decimals: 2, required: true, autoFill: { carryForward: true, default: 15 }, width: 100 },
      { key: "hardener", label: "Hardener (kg)", type: "number", unit: "kg", min: 1.6, max: 1.7, decimals: 2, required: true, autoFill: { carryForward: true, default: 1.65 }, width: 100 },
      { key: "ethyl", label: "Ethyl (kg)", type: "number", unit: "kg", min: 19.0, max: 20.0, decimals: 2, required: true, autoFill: { carryForward: true, default: 19.5 }, width: 100 },
      { key: "viscosity", label: "Viscosity (Sec.)", type: "number", unit: "Sec.", nominal: 20.0, min: 19.0, max: 21.0, decimals: 2, required: true, width: 110 },
      { key: "remark", label: "Remark", type: "text" },
      // The page is signed under Verified by, by the shift's QC tester; Checked by is left blank (§111 part 6).
      { key: "checkedBy", label: "Checked by", type: "text", width: 130 },
      { key: "verifiedBy", label: "Verified by", type: "text", autoFill: { sign: true, byShift: { day: "Jeni", night: "Singh" } }, width: 130 },
    ],
    rowMode: { kind: "free", minRows: 1, typicalRows: 3 },
    // As the page is written (REQUIREMENTS §111 part 6): the signatures stand under Verified by, Checked by is left
    // blank, and its fifth line is of the next morning, 7/9/26.
    specimenRows: [
      { date: "2026-09-06", time: "04:30", adhesive: 15, hardener: 1.65, ethyl: 19.5, viscosity: 19.9, remark: "", checkedBy: "", verifiedBy: "Jeni" },
      { date: "2026-09-06", time: "21:00", adhesive: 15, hardener: 1.65, ethyl: 19.5, viscosity: 19.76, remark: "", checkedBy: "", verifiedBy: "Singh" },
      { date: "2026-09-06", time: "02:50", adhesive: 15, hardener: 1.65, ethyl: 19.5, viscosity: 19.89, remark: "", checkedBy: "", verifiedBy: "Singh" },
      { date: "2026-09-06", time: "06:00", adhesive: 15, hardener: 1.65, ethyl: 19.5, viscosity: 20.15, remark: "", checkedBy: "", verifiedBy: "Singh" },
      { date: "2026-09-07", time: "11:20", adhesive: 15, hardener: 1.65, ethyl: 19.5, viscosity: 20.12, remark: "", checkedBy: "", verifiedBy: "Jeni" },
    ],
    specimenSource: "WhatsApp Image 2026-09-07 at 2.15.17 PM.jpeg (F-QC-32, filled 6/9/26 – 7/9/26)",
  },

  // ---- F-QC-40.C — Temperature Monitoring Record (00/28.02.25)
  // As the photographed register (REQUIREMENTS §111): headed TEMPERATURE MONITORING RECORD, the recommended
  // temperature printed above the grid, then SR NO | DATE | six readings, each column "... HRS TEMP. + SIGN" — the
  // reading and the tester's sign written in the one cell. The DATE column was missing (the record's day; one line a
  // day). DCRS's own Sign column, one for the day, is gone (a record that holds one keeps it); since the review of
  // 13-Oct-2026 each reading has its sign under it, in its cell, as the paper asks — the reading on the cell's first
  // line, the sign on its second, the day running down both. The paper heads its numbers "SR NO", in its own letters.
  "qc-temperature": {
    documentId: "qc-temperature",
    paperTitle: "TEMPERATURE MONITORING RECORD",
    instructions: [RECOMMENDED_40C],
    headingsAsPrinted: true,
    srNoLabel: "SR NO",
    // The sign is written in the reading's own cell: a second line with no heading of its own.
    secondLine: { label: "" },
    headerFields: [],
    columns: [
      { key: "date", label: "DATE", type: "date", width: 130 },
      ...hotRoomReading("t0830", "08:30 HRS TEMP. + SIGN", "08:30"),
      ...hotRoomReading("t1230", "12:30 HRS TEMP. + SIGN", "12:30"),
      ...hotRoomReading("t1630", "16:30 HRS TEMP. + SIGN", "16:30"),
      ...hotRoomReading("t2030", "20:30 HRS TEMP. + SIGN", "20:30"),
      ...hotRoomReading("t0030", "12:30am HRS TEMP. + SIGN", "00:30"),
      ...hotRoomReading("t0430", "04:30 HRS TEMP. + SIGN", "04:30"),
    ],
    // A line for every day of the month (the owner, 3-Dec-2026, §421).
    rowMode: { kind: "free", minRows: 1, typicalRows: 1 },
    monthlyDays: true,
    specimenRows: [
      { date: "2026-08-21", t0830: 45, t1230: 45, t1630: 46, t2030: 44, t0030: 45, t0430: 46 },
      { date: "2026-08-22", t0830: 44, t1230: 44, t1630: 45, t2030: 46, t0030: 44, t0430: 45 },
      { date: "2026-08-23", t0830: 46, t1230: 44, t1630: 46, t2030: 45, t0030: 45, t0430: 44 },
    ],
    specimenSource: "WhatsApp Image 2026-09-07 at 2.15.19 PM (1).jpeg (F-QC-40.C, filled 21-08-26 to 5-9-26)",
  },

  // ---- F-PRD-19 - SOLVENT BASE LAMINATION - PROCESS PARAMETER RECORD (00/15.12.2024)
  // Built from the photographed register (§12), whose number was under the clip; the owner sent the format itself on
  // 06-Oct-2026 (REQUIREMENTS §91), with the company's own .xlsx: it prints F-PRD-19 (00/15.12.2024), and every box
  // and heading below is now the original's own text, its capitals and its spellings ("LINE SPEET", "LAMINATOR NIP
  // PRESSUTE") included. The keys are unchanged, so every record already on file reads as it did. DATE & SHIFT is
  // one box written by the person, as on the paper (productionLayouts.ts says why); it was a Shift choice (A, B, C),
  // and a record that holds one still shows it.
  "prd-process-parameter": {
    documentId: "prd-process-parameter",
    headerFields: [
      { key: "operatorName", label: "OPERATOR NAME :", type: "text", required: true, autoFill: { carryForward: true, default: "Gaurav Singh" } },
      { key: "machineName", label: "MACHINE NAME :", type: "text", required: true, autoFill: { carryForward: true, default: "Lamination-1" } },
      { key: "shift", label: "DATE & SHIFT :", type: "text" },
      { key: "mixingRatio", label: "ADHESIVE + HARDENER + SOLVENT MIXING RATIO :", type: "text", autoFill: { carryForward: true, default: "10 : 1.1 : 9.5" } },
      { key: "adhesiveMake", label: "ADHESIVE (MAKE) :", type: "text", autoFill: { carryForward: true, default: "DOW" } },
      { key: "adhesiveCode", label: "ADHESIVE (PRODUCT CODE) :", type: "text", autoFill: { carryForward: true, default: "545S" } },
      { key: "adhesiveBatch", label: "ADHESIVE (BATCH NUMBER) :", type: "text", autoFill: { carryForward: true, default: "B35007107" } },
      { key: "hardenerMake", label: "HARDENER (MAKE) :", type: "text", autoFill: { carryForward: true, default: "DOW" } },
      { key: "hardenerCode", label: "HARDENER (PRODUCT CODE) :", type: "text", autoFill: { carryForward: true, default: "F-854" } },
      { key: "hardenerBatch", label: "HARDENER (BATCH NUMBER) :", type: "text", autoFill: { carryForward: true, default: "44000N0301" } },
    ],
    columns: [
      { key: "poNo", label: "INTERNAL PO No.", type: "text", required: true, width: 90 },
      { key: "fgCode", label: "FG CODE", type: "text", required: true, width: 70 },
      { key: "jobName", label: "JOB NAME", type: "text", required: true, width: 190 },
      // Machine set-points: repeated verbatim job to job on the specimen, so
      // they are carried forward exactly; min/max only drive highlighting.
      { key: "coatingNip", label: "COATING NIP PRESSURE", type: "number", min: 2.5, max: 3.5, decimals: 2, autoFill: { carryForward: true, default: 3.0 }, width: 80 },
      { key: "doctorBlade", label: "DOCTOR BLADE PRESSURE", type: "number", min: 1.5, max: 2.5, decimals: 2, autoFill: { carryForward: true, default: 2.0 }, width: 80 },
      { key: "primaryUw", label: "PRIMARY U/W TENSION", type: "number", min: 30, max: 50, decimals: 0, autoFill: { carryForward: true, default: 45 }, width: 80 },
      { key: "layOnRoll", label: "LAY ON ROLL PRESSURE", type: "number", min: 2.5, max: 3.5, decimals: 2, autoFill: { carryForward: true, default: 3.0 }, width: 80 },
      { key: "hoodA", label: "HOOD A TEMP.", type: "number", unit: "°C", min: 40, max: 45, decimals: 0, autoFill: { carryForward: true, default: 42 }, width: 70 },
      { key: "hoodB", label: "HOOD B TEMP.", type: "number", unit: "°C", min: 50, max: 55, decimals: 0, autoFill: { carryForward: true, default: 52 }, width: 70 },
      // "SPEET" is the original's own spelling.
      { key: "lineSpeed", label: "LINE SPEET", type: "number", min: 60, max: 140, decimals: 0, autoFill: { carryForward: true, default: 81 }, width: 70 },
      { key: "rewinderTension", label: "REWINDER TENSION", type: "number", min: 30, max: 60, decimals: 0, autoFill: { carryForward: true, default: 52 }, width: 80 },
      { key: "secondaryUw", label: "SECONDARY U/W TENSION", type: "number", min: 25, max: 45, decimals: 0, autoFill: { carryForward: true, default: 40 }, width: 80 },
      { key: "tapperTension", label: "TAPPER TENSION", type: "text", autoFill: { carryForward: true, default: "15%" }, width: 70 },
      // "PRESSUTE" is the original's own spelling.
      { key: "laminatorNip", label: "LAMINATOR NIP PRESSUTE", type: "number", min: 5.5, max: 6.5, decimals: 2, autoFill: { carryForward: true, default: 6.0 }, width: 80 },
      { key: "laminationNipTemp", label: "LAMINATION NIP TEMP.", type: "number", unit: "°C", min: 60, max: 90, decimals: 0, autoFill: { carryForward: true, default: 70 }, width: 80 },
    ],
    rowMode: { kind: "free", minRows: 1, typicalRows: 4 },
    specimenHeader: {
      operatorName: "Gaurav Singh", machineName: "Lamination-1", mixingRatio: "10 : 1.1 : 9.5",
      adhesiveMake: "DOW", adhesiveCode: "545S", adhesiveBatch: "B35007107", hardenerMake: "DOW", hardenerCode: "F-854", hardenerBatch: "44000N0301",
    },
    specimenRows: [
      { poNo: "88825", fgCode: "7204", jobName: "VP Bedekar Fenugreek Powder", coatingNip: 3, doctorBlade: 2, primaryUw: 45, layOnRoll: 3, hoodA: 42, hoodB: 52, lineSpeed: 81, rewinderTension: 52, secondaryUw: 40, tapperTension: "15%", laminatorNip: 6, laminationNipTemp: 65 },
      { poNo: "88826", fgCode: "7205", jobName: "VP Bedekar Cumin Powder", coatingNip: 3, doctorBlade: 2, primaryUw: 45, layOnRoll: 3, hoodA: 42, hoodB: 52, lineSpeed: 81, rewinderTension: 52, secondaryUw: 40, tapperTension: "15%", laminatorNip: 6, laminationNipTemp: 70 },
      { poNo: "88827", fgCode: "7206", jobName: "VP Bedekar Jeshthamadh Powder", coatingNip: 3, doctorBlade: 2, primaryUw: 45, layOnRoll: 3, hoodA: 42, hoodB: 52, lineSpeed: 65, rewinderTension: 52, secondaryUw: 40, tapperTension: "15%", laminatorNip: 6, laminationNipTemp: 70 },
      { poNo: "88823", fgCode: "7202", jobName: "VP Bedekar Dry Ginger Powder", coatingNip: 3, doctorBlade: 2, primaryUw: 45, layOnRoll: 3, hoodA: 42, hoodB: 52, lineSpeed: 65, rewinderTension: 52, secondaryUw: 40, tapperTension: "15%", laminatorNip: 6, laminationNipTemp: 70 },
      { poNo: "88903", fgCode: "6766", jobName: "Sweet Karam Gusset", coatingNip: 3, doctorBlade: 2, primaryUw: 35, layOnRoll: 3, hoodA: 42, hoodB: 52, lineSpeed: 130, rewinderTension: 32, secondaryUw: 28, tapperTension: "15%", laminatorNip: 6, laminationNipTemp: 60 },
    ],
    specimenSource: "WhatsApp Image 2026-09-07 at 2.15.19 PM.jpeg (Process Parameter Record, filled 07-09-26)",
    originalPages: [
      { src: "/source/fprd19-sb-lamination-process-parameter-p1.jpg", caption: "F-PRD-19 (00/15.12.2024) - Solvent Base Lamination - Process Parameter Record, the blank format as supplied on 06-Oct-2026" },
      { src: "/source/fprd19-sb-lamination-process-parameter-p2.jpg", caption: "F-PRD-19, page 2: the grid's fifteenth line, which Excel printed on a page of its own" },
    ],
  },

  // ---- F-PRD-18 - SOLVENT BASE LAMINATION - ALC & PRODUCTION REPORT (01/25.06.2025)
  // Built from the photographed register (§13); the owner sent the format itself on 06-Oct-2026 (REQUIREMENTS §91),
  // with the company's own .xls, and every box, heading and line of the ALC PROTOCOL is now the original's own text:
  // its capitals, "OK METERs", "LAMINATED ROLL WEIGHT -  Kgs." with its two spaces, and the space the protocol prints
  // before each question mark (the photograph's reading had dropped them). The ALC PROTOCOL is the original's two
  // lines, broken where its cell breaks. The keys are unchanged, so every record already on file reads as it did.
  // DATE & SHIFT is one box written by the person, as on the paper; it was a Shift choice (A, B, C), and a record
  // that holds one still shows it.
  "prd-alc-production": {
    documentId: "prd-alc-production",
    instructions: [
      "ALC PROTOCOL : Activity to make sure a production line & its processing area are completely cleared of any material from the previous process",
      "(1) Balance roll & scrap of Previous Job removed ? (2) Film type & Width for Current Job verified as per New Job order ? (3) Job change waste removed ? (4) Finished Product Rolls of Previous Job shifted to designated place / Finish Goods Warehouse ? (5) Tools & Tackles if any, removed from machine & put safely in toll box ?",
    ],
    headerFields: [
      { key: "operatorName", label: "OPERATOR NAME :", type: "text", required: true, autoFill: { carryForward: true, default: "Gaurav Singh" } },
      { key: "machineName", label: "MACHINE NAME :", type: "text", required: true, autoFill: { carryForward: true, default: "Lamination-1" } },
      { key: "shift", label: "DATE & SHIFT :", type: "text" },
    ],
    columns: [
      { key: "fgCode", label: "FG CODE", type: "text", required: true, width: 70 },
      { key: "poNo", label: "INTERNAL PO No.", type: "text", required: true, width: 90 },
      { key: "jobName", label: "JOB NAME", type: "text", required: true, width: 190 },
      { key: "layer1Type", label: "LAYER 1 TYPE", type: "text", autoFill: { carryForward: true, default: "PET" }, width: 80 },
      // Actual weights / meters differ a little run to run — small jitter on
      // the carried-forward value rather than an exact copy.
      { key: "layer1Kg", label: "LAYER 1 - Kgs.", type: "number", unit: "kg", decimals: 2, autoFill: { jitter: 0.03 }, width: 80 },
      { key: "layer2Type", label: "LAYER 2 TYPE", type: "text", autoFill: { carryForward: true, default: "MetPET" }, width: 80 },
      { key: "layer2Kg", label: "LAYER 2 - Kgs.", type: "number", unit: "kg", decimals: 2, autoFill: { jitter: 0.03 }, width: 80 },
      { key: "alcDone", label: "ALC DONE AS PER ABOVE (YES/NO)", type: "yesno", required: true, autoFill: { carryForward: true, default: "Yes" }, width: 90 },
      // The operator signs each line, as on F-PRD-20 and F-PRD-26: never the assistant, never a name the
      // role lookup returns (the audit of 7-Oct-2026, H-11; REQUIREMENTS §91.4, §98).
      { key: "operatorSign", label: "OPERATOR SIGN", type: "text", autoFill: { fresh: true }, width: 120 },
      { key: "startTime", label: "START TIME", type: "time", autoFill: { carryForward: true }, width: 90 },
      { key: "endTime", label: "END TIME", type: "time", autoFill: { carryForward: true }, width: 90 },
      // The two spaces before "Kgs." are the original's own.
      { key: "rollWeight", label: "LAMINATED ROLL WEIGHT -  Kgs.", type: "number", unit: "kg", decimals: 2, autoFill: { jitter: 0.03 }, width: 90 },
      { key: "okMeters", label: "OK METERs", type: "number", decimals: 0, autoFill: { jitter: 0.02 }, width: 80 },
      { key: "inTimeHotroom", label: "IN TIME (HOTROOM)", type: "time", autoFill: { carryForward: true }, width: 90 },
    ],
    rowMode: { kind: "free", minRows: 1, typicalRows: 4 },
    specimenHeader: { operatorName: "Gaurav Singh", machineName: "Lamination-1" },
    specimenRows: [
      { fgCode: "7204", poNo: "88825", jobName: "VP Bedekar Fenugreek Powder", layer1Type: "PET", layer1Kg: 12, layer2Type: "MetPET", layer2Kg: 51.5, alcDone: "Yes", operatorSign: "Gaurav Singh", startTime: "09:00", endTime: "09:50", rollWeight: 69.1, okMeters: 1950, inTimeHotroom: "10:00" },
      { fgCode: "7205", poNo: "88826", jobName: "VP Bedekar Cumin Powder", layer1Type: "PET", layer1Kg: 12.5, layer2Type: "MetPET", layer2Kg: 51.1, alcDone: "Yes", operatorSign: "Gaurav Singh", startTime: "09:50", endTime: "10:45", rollWeight: 70.2, okMeters: 1950, inTimeHotroom: "10:50" },
      { fgCode: "7206", poNo: "88827", jobName: "VP Bedekar Jeshthamadh Powder", layer1Type: "PET", layer1Kg: 18, layer2Type: "MetPET", layer2Kg: 51.5, alcDone: "Yes", operatorSign: "Gaurav Singh", startTime: "10:45", endTime: "12:00", rollWeight: 70, okMeters: 1950, inTimeHotroom: "12:10" },
      { fgCode: "7202", poNo: "88823", jobName: "VP Bedekar Dry Ginger Powder", layer1Type: "PET", layer1Kg: 18, layer2Type: "MetPET", layer2Kg: 51, alcDone: "Yes", operatorSign: "Gaurav Singh", startTime: "12:00", endTime: "13:30", rollWeight: 70, okMeters: 1950, inTimeHotroom: "13:40" },
      { fgCode: "6766", poNo: "88903", jobName: "Sweet Karam Gusset", layer1Type: "BOPP", layer1Kg: null, layer2Type: "MetPET", layer2Kg: null, alcDone: "Yes", operatorSign: "Gaurav Singh", startTime: "13:30", endTime: "", rollWeight: null, okMeters: null, inTimeHotroom: "" },
    ],
    specimenSource: "WhatsApp Image 2026-09-07 at 2.15.20 PM.jpeg (F-PRD-18, filled 07-09-26, Shift A)",
    originalPages: [
      { src: "/source/fprd18-sb-lamination-alc-production-p1.jpg", caption: "F-PRD-18 (01/25.06.2025) - Solvent Base Lamination - ALC & Production Report, the blank format as supplied on 06-Oct-2026" },
      { src: "/source/fprd18-sb-lamination-alc-production-p2.jpg", caption: "F-PRD-18, page 2: the grid's twelfth line, which Excel printed on a page of its own" },
    ],
  },
};

// ---------------------------------------------------------------------------
// QC INSPECTION RECORDS (F/QC/34, /35, /36, /37). F/QC/13 is in qcInProcessLayouts.ts.
// Shared shape: job header, a fixed list of test parameters with a printed
// specification and an observation to fill, a lot-status decision, and the
// QA inspector's sign. "Approved by / QA Manager" on the paper is the app's
// Verify action (verifiedBy), so it is deliberately NOT a field to type.

const fixedParams = (list: [string, string][]) => list.map(([parameter, specification]) => ({ parameter, specification }));
/** F/QC/36's four lot statuses, as printed across its LOT STATUS line ("REJECT / SCRAP" where the incoming records print more). */
const SB_LAMINATION_LOT_STATUS = ["ACCEPTED", "REJECT / SCRAP", "SEGREGATION", "ACCEPTED ON DEVIATION"];

Object.assign(LOG_SHEET_LAYOUTS, {
  // ---- F/QC/37 — Inspection Record – Pouching Process (00/15.12.2024)
  // Laid out as its paper (the owner's photograph of 24-Nov-2026, REQUIREMENTS §319): the header box two boxes to a line
  // in the paper's capitals, the grid's lines numbered "1." to "11." in the paper's words, the four lot statuses printed
  // across their line, INSPECTED BY / QA INSPECTOR and APPROVED BY / QA MANAGER side by side, the address at the foot.
  // The keys are the ones every F/QC/37 already holds, so no record loses a word; the lot statuses keep their stored
  // sheets still open take the paper's words once (data/qc35WordsMigration.ts).
  "qc-inspection-pouching": {
    documentId: "qc-inspection-pouching",
    headerColumns: 2,
    srNoFullStop: true,
    headerFields: [
      { key: "fgCode", label: "JOB CODE (FG CODE)", type: "text", required: true, autoFill: { carryForward: true } },
      { key: "poNumber", label: "PO NUMBER", type: "text", required: true, autoFill: { carryForward: true } },
      { key: "customerName", label: "CUSTOMER NAME", type: "text", autoFill: { carryForward: true } },
      { key: "jobName", label: "JOB NAME", type: "text", required: true, autoFill: { carryForward: true } },
      // One box on the paper, the date and the shift written together ("30/4/25 / 1st"): the sheet's own day and the 1st shift.
      { key: "shift", label: "DATE/ SHIFT", type: "text", required: true, autoFill: { dueDateAndShift: "1st" } },
      { key: "substrate", label: "SUBSTRATE DETAILS", type: "text", autoFill: { carryForward: true } },
    ],
    columns: [
      { key: "parameter", label: "TEST PARAMETERS", type: "text", fixed: true, width: 300 },
      { key: "specification", label: "SPECIFICATION", type: "text", fixed: true, width: 200 },
      { key: "observation", label: "OBSERVATION", type: "text", required: true, autoFill: { carryForward: true }, width: 200 },
    ],
    notesAtFoot: [INCOMING_ADDRESS],
    rowMode: {
      kind: "fixedRows",
      rows: fixedParams([
        ["POUCH HEIGHT (mm)", "FG Product specification"],
        ["POUCH WIDTH (mm)", "FG Product specification"],
        ["CENTRE SEAL WIDTH (mm)", "FG Product specification"],
        ["SIDE SEAL WIDTH (mm)", "FG Product specification"],
        ["GUSSET WIDTH (mm) (SIDE/BOTTOM)", "FG Product specification"],
        ["TOTAL POUCH THICKNESS (micron)", "FG Product specification"],
        ["ZIPPER POSITION FROM TOP (Only if customer requirement)", "FG Product specification"],
        ["TOTAL GSM", "FG Product specification"],
        ["Wt. OF POUCH", "FG Product specification"],
        ["TYPE OF POUCH", "FG Product specification"],
        ["LEAK TEST", "NO LEAK"],
      ]),
    },
    footerFields: [
      {
        key: "lotStatus",
        label: "LOT STATUS",
        type: "select",
        options: SB_LAMINATION_LOT_STATUS,
        choicesAcross: SB_LAMINATION_LOT_STATUS,
        required: true,
        autoFill: { default: "ACCEPTED" },
        boxesPerLine: 1,
      },
      { key: "deviationReason", label: "REASON FOR DEVIATION / REJECTION / SEGREGATION", type: "text" },
      // The inspector signs; APPROVED BY is the QA Manager's, never required of the inspector.
      ...signatureBoxes().map((f) => (f.key === "inspectedBy" ? { ...f, required: true } : f)),
    ],
    specimenHeader: {
      fgCode: "5420", poNumber: "81509", customerName: "Gulab Oil And Food", jobName: "California Almonds and Whole Cashews", shift: "06-03-2026 / 1st",
      substrate: "25 mic Matte BOPP + 12 mic METPET + 85 mic Nat LDPE", lotStatus: "ACCEPTED", deviationReason: "",
    },
    specimenRows: [
      { observation: "181" }, { observation: "119" }, { observation: "-" }, { observation: "10" }, { observation: "41" }, { observation: "95" },
      { observation: "-" }, { observation: "97.0" }, { observation: "5.84" }, { observation: "Standy + Zipper" }, { observation: "PASS" },
    ],
    specimenSource: "Photographed F/QC/37 register (filled 06/03/26, 1st shift); laid out as the paper the owner sent on 24-Nov-2026",
    originalPages: [
      { src: "/source/fqc37-inspection-pouching-p1.jpg", caption: "F/QC/37 (00 / 15.12.2024) - Inspection Record – Pouching Process, the paper as sent on 24-Nov-2026" },
    ],
  } satisfies LogSheetLayout,

  // ---- F/QC/36 — Inspection Record – Solvent Base Lamination Film (00/15.12.2024)
  // Supplied 02-Oct-2026 as a PDF with its Word original (REQUIREMENTS §86): every label and
  // line is the .doc's own text, in its own capitals and spacing ("Date / SHIFT", "2nd  SUBSTRATE
  // DETAILS"), where F/QC/34/35/37 were read off photographs. Held against the original again on
  // 13-Oct-2026 (§111): the header box is two boxes to a line, read across as the paper reads it;
  // below the grid the LOT STATUS and the REASON each take a line, and the paper's two signatures,
  // INSPECTED BY (QA INSPECTOR) and APPROVED BY (QA MANAGER), stand side by side — the paper prints
  // both, so both are boxes here (the verifier's Verify is stamped as on every record besides). And
  // (part 4) the statuses printed across their line, QA INSPECTOR and QA MANAGER under the signatures,
  // the lines numbered "1.", "2.", "3.".
  "qc-inspection-sb-lamination": {
    documentId: "qc-inspection-sb-lamination",
    headerColumns: 2,
    // Its lines numbered "1.", "2.", "3." as printed (REQUIREMENTS §111, part 4).
    srNoFullStop: true,
    headerFields: [
      { key: "fgCode", label: "JOB CODE (FG CODE)", type: "text", required: true, autoFill: { carryForward: true } },
      { key: "poNumber", label: "PO NUMBER", type: "text", required: true, autoFill: { carryForward: true } },
      // One box on the paper: the date and the shift written together — by the person, never copied from the last sheet.
      { key: "dateShift", label: "Date / SHIFT", type: "text" },
      { key: "laminatedRoll", label: "Laminated Roll number", type: "text", autoFill: { carryForward: true } },
      { key: "substrate1", label: "1st SUBSTRATE DETAILS", type: "text", autoFill: { carryForward: true } },
      // The two spaces after "2nd" are the paper's own.
      { key: "substrate2", label: "2nd  SUBSTRATE DETAILS", type: "text", autoFill: { carryForward: true } },
      // The header box's last line is this box alone, its answer the width of the sheet (REQUIREMENTS §111).
      // A blank box the person writes in (§320): no choice list, nothing filled in.
      { key: "pass", label: "1st Pass / 2nd Pass / 3rd Pass", type: "text", boxesPerLine: 1 },
    ],
    columns: [
      { key: "parameter", label: "TEST PARAMETERS", type: "text", fixed: true, width: 300 },
      { key: "specification", label: "SPECIFICATION", type: "text", fixed: true, width: 200 },
      { key: "observation", label: "OBSERVATION", type: "text", required: true, autoFill: { carryForward: true }, width: 200 },
    ],
    // A reading outside the specification printed on its line is highlighted, as on the incoming records (§111 part 6).
    specBand: OBSERVATION_BAND,
    // The address printed at the foot of the paper, as on the incoming records (part 6).
    notesAtFoot: [INCOMING_ADDRESS],
    rowMode: {
      kind: "fixedRows",
      rows: fixedParams([
        // "(*)NA" with no space, and the (*) marks with no footnote, are the paper's own.
        ["COMPOSITE GSM (*)NA (IF JOB INVOLVES 2nd Pass / 3rd Pass Lamination process)", "FG Product Specification"],
        ["GREEN BOND STRENGTH (*) – ONLY FOR INDICATIVE PURPOSE", "NA"],
        ["ODOUR TEST", "No abnormal odour"],
      ]),
    },
    footerFields: [
      // The four statuses printed across the line for the inspector to mark one (choicesAcross, §111 part 4).
      {
        key: "lotStatus",
        label: "LOT STATUS",
        type: "select",
        options: SB_LAMINATION_LOT_STATUS,
        choicesAcross: SB_LAMINATION_LOT_STATUS,
        required: true,
        autoFill: { default: "ACCEPTED" },
        boxesPerLine: 1,
      },
      { key: "deviationReason", label: "REASON FOR DEVIATION / REJECTION / SEGREGATION", type: "text" },
      // INSPECTED BY over QA INSPECTOR and APPROVED BY over QA MANAGER, side by side, as on the incoming records. The
      // inspector signs; APPROVED BY is printed on the paper beside it (§111) and signed by the QA Manager, so never
      // required of the inspector.
      ...signatureBoxes().map((f) => (f.key === "inspectedBy" ? { ...f, required: true } : f)),
    ],
    // Nothing was supplied filled in: these are typical values for the assistant, worded as F/QC/35's register words them.
    specimenHeader: {
      fgCode: "5703", poNumber: "81857", laminatedRoll: "1",
      substrate1: "25 mic Matt BOPP", substrate2: "12 mic MetPET", pass: "", lotStatus: "ACCEPTED", deviationReason: "",
    },
    specimenRows: [{ observation: "As per FG specification" }, { observation: "NA" }, { observation: "Pass" }],
    specimenSource: "F-QC-36_Inspection record for SB Lamination Film.pdf (blank form supplied 02-Oct-2026 — typical values as on the F/QC/35 register)",
    originalPages: [
      { src: "/source/fqc36-sb-lamination-film-p1.jpg", caption: "F/QC/36 (00 / 15.12.2024) — Inspection Record – Solvent Base Lamination Film, the blank format as supplied" },
    ],
  } satisfies LogSheetLayout,

  // ---- F/QC/35 — Inspection Record – Slitting - Lamination Grade Film (00/15.12.2024)
  // As the paper the owner sent on 24-Nov-2026 (REQUIREMENTS §313), laid out as F/QC/36 is (§86, §111): the header two boxes
  // to a line, "Date / SHIFT" one box ("28-2-26 / 1st" on the paper), SUBSTRATE DETAILS across the sheet; the lines numbered
  // "1.", "2.", "3." in the paper's capitals; the four statuses across the LOT STATUS line; INSPECTED BY (QA INSPECTOR) and
  // APPROVED BY (QA MANAGER) side by side; the address at the foot. The keys are the old ones, so the sheets on file read on.
  "qc-inspection-slitting": {
    documentId: "qc-inspection-slitting",
    headerColumns: 2,
    srNoFullStop: true,
    headerFields: [
      { key: "fgCode", label: "JOB CODE (FG CODE)", type: "text", required: true, autoFill: { carryForward: true } },
      { key: "poNumber", label: "PO NUMBER", type: "text", required: true, autoFill: { carryForward: true } },
      // (the key is the old Shift box's: a sheet on file shows its "1st")
      { key: "shift", label: "Date / SHIFT", type: "text", required: true, autoFill: { dueDateAndShift: "1st" } },
      { key: "motherRoll", label: "Laminated – Mother Roll number", type: "text", autoFill: { carryForward: true } },
      { key: "substrate", label: "SUBSTRATE DETAILS", type: "text", autoFill: { carryForward: true }, boxesPerLine: 1 },
    ],
    columns: [
      { key: "parameter", label: "TEST PARAMETERS", type: "text", fixed: true, width: 300 },
      { key: "specification", label: "SPECIFICATION", type: "text", fixed: true, width: 200 },
      { key: "observation", label: "OBSERVATION", type: "text", required: true, autoFill: { carryForward: true }, width: 200 },
    ],
    specBand: OBSERVATION_BAND,
    notesAtFoot: [INCOMING_ADDRESS],
    rowMode: {
      kind: "fixedRows",
      rows: fixedParams([
        ["BOND STRENGTH", "FG Product Specification"],
        ["ODOUR TEST", "No abnormal odour"],
        ["SLITTED ROLL WIDTH (mm)", "As per Job card"],
      ]),
    },
    footerFields: [
      {
        key: "lotStatus",
        label: "LOT STATUS",
        type: "select",
        options: SB_LAMINATION_LOT_STATUS,
        choicesAcross: SB_LAMINATION_LOT_STATUS,
        required: true,
        autoFill: { default: "ACCEPTED" },
        boxesPerLine: 1,
      },
      { key: "deviationReason", label: "REASON FOR DEVIATION / REJECTION / SEGREGATION", type: "text" },
      ...signatureBoxes().map((f) => (f.key === "inspectedBy" ? { ...f, required: true } : f)),
    ],
    // The owner's paper of 24-Nov-2026, filled 28-2-26, 1st shift.
    specimenHeader: {
      fgCode: "5703", poNumber: "81857", shift: "28-02-2026 / 1st", motherRoll: "1",
      substrate: "L1 = 25 mic Matt BOPP + 12 mic MetPET", lotStatus: "ACCEPTED", deviationReason: "",
    },
    specimenRows: [{ observation: "L1 = 0.267 kg" }, { observation: "Pass" }, { observation: "260 mm" }],
    specimenSource: "The F/QC/35 paper the owner sent on 24-Nov-2026 (filled 28-2-26, 1st shift)",
    originalPages: [
      { src: "/source/fqc35-slitting-lamination-film-p1.jpg", caption: "F/QC/35 (00 / 15.12.2024) - Inspection Record – Slitting - Lamination Grade Film, the paper as sent on 24-Nov-2026" },
    ],
  } satisfies LogSheetLayout,

  // ---- F/QC/34 — Inspection Record – Lamination Grade Printed Film (00/15.12.2024)
  // As the owner's own Word file on his Drive (REQUIREMENTS §411), the way F/QC/35, 36 and 37 are: the header three lines of
  // two boxes, "Date / SHIFT" one box; the lines numbered "1." to "8." in the paper's capitals; the four statuses across the
  // LOT STATUS line; INSPECTED BY (QA INSPECTOR) and APPROVED BY (QA MANAGER) side by side; the address at the foot. The keys
  // are the old ones, so the sheets on file read on. MACHINE NAME is blank on a new sheet, as the paper prints it.
  "qc-inspection-printed-film": {
    documentId: "qc-inspection-printed-film",
    headerColumns: 2,
    srNoFullStop: true,
    headerFields: [
      { key: "fgCode", label: "JOB CODE (FG CODE)", type: "text", required: true, autoFill: { carryForward: true } },
      { key: "poNumber", label: "PO NUMBER", type: "text", required: true, autoFill: { carryForward: true } },
      // (the key is the old Shift box's: a sheet on file shows its "I", as its register writes the shift)
      { key: "shift", label: "Date / SHIFT", type: "text", required: true, autoFill: { dueDateAndShift: "I" } },
      { key: "printedRoll", label: "Printed Roll number", type: "text", autoFill: { carryForward: true } },
      { key: "substrate", label: "SUBSTRATE DETAILS", type: "text", autoFill: { carryForward: true } },
      { key: "machineName", label: "MACHINE NAME", type: "text", autoFill: { carryForward: true } },
    ],
    columns: [
      { key: "parameter", label: "TEST PARAMETERS", type: "text", fixed: true, width: 300 },
      { key: "specification", label: "SPECIFICATION", type: "text", fixed: true, width: 200 },
      { key: "observation", label: "OBSERVATION", type: "text", required: true, autoFill: { carryForward: true }, width: 200 },
    ],
    notesAtFoot: [INCOMING_ADDRESS],
    rowMode: {
      kind: "fixedRows",
      rows: fixedParams([
        ["SIZE (mm)", "As per Job card"],
        ["THICKNESS OF FILM (µm)", "As per Job card"],
        ["REPEAT LENGTH (mm)", "As per Job card"],
        ["SHADE / COLOUR", "As per Shade card / As per given Reference"],
        ["TEXT MATTER", "As per Shade card / As per Artwork"],
        ["UNWINDING DIRECTION (Only for Roll form job)", "As per Job card"],
        ["TAPE TEST", "PASS / FAIL"],
        ["ODOUR TEST", "No abnormal odour"],
      ]),
    },
    footerFields: [
      {
        key: "lotStatus",
        label: "LOT STATUS",
        type: "select",
        options: SB_LAMINATION_LOT_STATUS,
        choicesAcross: SB_LAMINATION_LOT_STATUS,
        required: true,
        autoFill: { default: "ACCEPTED" },
        boxesPerLine: 1,
      },
      { key: "deviationReason", label: "REASON FOR DEVIATION / REJECTION / SEGREGATION", type: "text" },
      ...signatureBoxes().map((f) => (f.key === "inspectedBy" ? { ...f, required: true } : f)),
    ],
    specimenHeader: { fgCode: "FGP0698Z", poNumber: "88083", shift: "18-08-2026 / I", printedRoll: "I", substrate: "Matt BOPP 25 mic", machineName: "Lombardi", lotStatus: "ACCEPTED", deviationReason: "" },
    specimenRows: [
      { observation: "H-304 W-203.2" }, { observation: "25 mic" }, { observation: "203.2" }, { observation: "OK" },
      { observation: "OK" }, { observation: "N/A" }, { observation: "Pass" }, { observation: "Pass" },
    ],
    specimenSource: "Photographed F/QC/34 register (filled 18/8/26, shift I, Lombardi); laid out as the owner's Word file on his Drive",
    originalPages: [
      { src: "/source/fqc34-printed-film-p1.png", caption: "F/QC/34 (00 / 15.12.2024) - Inspection Record – Lamination Grade Printed Film, the blank format from the owner's Drive" },
    ],
  } satisfies LogSheetLayout,
});

// The sixteen Human Resources formats, F/HR/01 to F/HR/22 — data/seed/hrLayouts.ts.
Object.assign(LOG_SHEET_LAYOUTS, HR_LAYOUTS);
// Quality Control's two internal calibration records, F/QC/11 and F/QC/12.
Object.assign(LOG_SHEET_LAYOUTS, QC_CALIBRATION_LAYOUTS);
// F/QC/13, In Process Quality Control, the Gujarati form as the owner's original of 13-Oct-2026 (REQUIREMENTS §111).
Object.assign(LOG_SHEET_LAYOUTS, QC_IN_PROCESS_LAYOUTS);

// Quality Control's formats supplied on 18-Sep-2026 (REQUIREMENTS §57): the
// thirteen incoming material inspection records, the seven line clearances
// (F/QC/15-A to F/QC/15-G plus the two Gujarati checklists), the registers,
// the three Certificates of Analysis, and the analyses and minutes.
Object.assign(LOG_SHEET_LAYOUTS, QC_INCOMING_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, QC_LINE_CLEARANCE_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, QC_GUJARATI_LINE_CLEARANCE_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, QC_REGISTER_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, QC_COA_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, QC_REPORT_LAYOUTS);
// F-QC-14, the internal test reliability record, its Label and Sleeve sheets, supplied on 13-Oct-2026 (REQUIREMENTS §111).
Object.assign(LOG_SHEET_LAYOUTS, QC_TEST_RELIABILITY_LAYOUTS);
// F-QC-40.A, F-QC-40.B and F/QC/17, supplied on 14-Oct-2026 (REQUIREMENTS §111, part 8).
Object.assign(LOG_SHEET_LAYOUTS, QC_TEMPERATURE_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, QC_RULER_VERIFICATION_LAYOUTS);

// Purchase's formats supplied on 23-Sep-2026 (REQUIREMENTS §68): the supplier
// registration form and the supplier audit report, the list of approved
// suppliers, and the two performance monitoring registers whose weighted
// ratings are worked out (engine/purchaseRatings.ts). F/PUR/04 was not supplied.
Object.assign(LOG_SHEET_LAYOUTS, PURCHASE_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, DISPATCH_LAYOUTS);
// Store's two formats, supplied 23-Sep-2026 (REQUIREMENTS §71): the incoming
// material and vehicle check, supplied as the rubber stamp itself and shown
// beside the form, and the sharp metal objects register.
Object.assign(LOG_SHEET_LAYOUTS, STORE_LAYOUTS);
// Maintenance's eight formats, supplied 24-Sep-2026 (REQUIREMENTS §74): the
// equipment master and the seven formats that name a machine or an area.
Object.assign(LOG_SHEET_LAYOUTS, MAINTENANCE_LAYOUTS);
// System / Management — the PSTL's own F/SYS formats, supplied 25-Sep-2026
// (REQUIREMENTS §76): document control, the management review and the
// objectives, the internal audit and corrective action, HARA verification and
// site security, and traceability and the mock product withdrawal.
Object.assign(LOG_SHEET_LAYOUTS, SYS_DOCUMENT_CONTROL_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, SYS_MANAGEMENT_REVIEW_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, SYS_INTERNAL_AUDIT_LAYOUTS);
Object.assign(LOG_SHEET_LAYOUTS, SYS_HARA_TRACEABILITY_LAYOUTS);
// Marketing (REQUIREMENTS §77): the customer's feedback and its analysis, the complaint trend and its Pareto.
Object.assign(LOG_SHEET_LAYOUTS, MKT_LAYOUTS);
// Production (REQUIREMENTS §91): the slitting, pouching and doctoring records and the sharp object and blade
// records, supplied 06-Oct-2026 with the company's own originals (the two lamination records are above).
Object.assign(LOG_SHEET_LAYOUTS, PRODUCTION_LAYOUTS);
// The sleeve section's four logbooks, as the owner's Sleeve - LOGBOOK.xlsx (REQUIREMENTS §327).
Object.assign(LOG_SHEET_LAYOUTS, SLEEVE_LOGBOOK_LAYOUTS);
// The formats added from the owner's Google Drive (REQUIREMENTS §332).
Object.assign(LOG_SHEET_LAYOUTS, DRIVE_LAYOUTS_332);
// F/PRD/10A and 10B, the pouching department's scissor and safety cutter registers (REQUIREMENTS §454).
Object.assign(LOG_SHEET_LAYOUTS, POUCH_10AB_LAYOUTS);
// F/QC/42, drawn from the owner's Drive page (REQUIREMENTS §341).
LOG_SHEET_LAYOUTS[QC_PORTABLE_ITEMS_LAYOUT.documentId] = QC_PORTABLE_ITEMS_LAYOUT;
// F-QC-41, drawn from the owner's Drive workbook (REQUIREMENTS §410).
LOG_SHEET_LAYOUTS[QC_CURING_TIME_LAYOUT.documentId] = QC_CURING_TIME_LAYOUT;
// F/SYS/18 and F/SYS/19, drawn from the owner's workbooks (REQUIREMENTS §490).
Object.assign(LOG_SHEET_LAYOUTS, SYS_LAYOUTS_490);

// EVERY FORM THAT PRINTS ITS LINES TAKES ADD ROW (REQUIREMENTS §207; the owner, 15-Nov-2026, with F/MKT/02's attributes:
// "add add row button in those documents which have row like this"): §158 opened the HR forms' printed lines; now every
// such form's are open (rowMode.openLines) - the person adds a line, or takes one off, on the record - unless the layout
// says `openLines: false`: a register of one line per day of the month (F/HR/21's hygiene report, F/MNT/04), where a
// 32nd day has no place. The format is unchanged: the next record starts from its printed lines again.
function openPrintedLines(layout: LogSheetLayout | undefined): void {
  if (layout && layout.rowMode.kind === "fixedRows" && layout.rowMode.openLines === undefined) layout.rowMode.openLines = true;
}
for (const layout of Object.values(LOG_SHEET_LAYOUTS)) {
  openPrintedLines(layout);
  for (const old of Object.values(layout.supersededRevisions ?? {})) openPrintedLines(old.layout);
}

// The layout as it stands now: the plant's own change to the format where
// there is one (data/formatEdits.ts, REQUIREMENTS §62), the issued layout
// otherwise. `getIssuedLogSheetLayout` is the paper's own transcription.
// INDEXING: with the ranges the super admin changed in the index laid over it (indexing/rangeRuntime.ts) — in force at
// `asOf` (a signed record's submission), or now. The same object as before while no range is changed.
export function getLogSheetLayout(documentId: string, asOf?: string): LogSheetLayout | undefined {
  const edited = formatEditFor(documentId)?.layout;
  const layout = edited ? printedLinesOnce(asThePaper(edited)) : LOG_SHEET_LAYOUTS[documentId];
  // A format the plant changed keeps the issued form's word on its lines (§207): open, or one line per day.
  if (edited && layout && layout.rowMode.kind === "fixedRows" && layout.rowMode.openLines === undefined) {
    const issued = LOG_SHEET_LAYOUTS[documentId]?.rowMode;
    layout.rowMode.openLines = issued?.kind === "fixedRows" ? issued.openLines !== false : true;
  }
  // ...and the boxes and columns added with its page (indexing/pageLayout.ts, §412).
  return withIndexRanges(documentId, withPageFields(documentId, layout, asOf), asOf);
}

// THE PAPER'S OWN SHAPE IN A FORMAT EDITED BEFORE §111 TOO (REQUIREMENTS §111). A format the
// plant changed before 13-Oct-2026 was stored whole, with DCRS's explanations above its grid and
// none of what the paper does that a layout could not say then: a box it prints the value of, the
// date in its Sr. No., an entry of two lines, its text below the grid and at its foot, its boxes in
// the paper's groups under the lines and tables printed above them, a heading it leaves out, a box
// in its column of the line, boxes printed as a table, a grid printed across. Such a
// layout (one that says none of those) takes them from the issued one, box by box and column by
// column where the key is still there, and loses the explanation lines §111 took off the issued
// layouts (and the paper's own lines §111 moved below the grid or to the foot, which would print twice). A format edited
// since is the plant's own word and is left as it is. The same object until the edit changes.
const WITHDRAWN_EXPLANATIONS: Record<string, string[]> = {
  "qc-viscosity": ["Viscosity specification: 20.0 ± 1.0 Sec. One reading every hour, round the clock (09:00 to 08:00 next day)."],
  "qc-adhesive-mixing": ["One row per adhesive batch mixed. Standard mix observed on the specimen: 15 kg adhesive : 1.65 kg hardener : 19.5 kg ethyl acetate."],
  "qc-weight-scale-calibration": [
    "WEEKLY INTERNAL CALIBRATION RECORDS - WEIGHT SCALE. One line per weekly calibration: the five test weights, the value the scale showed for each, the deviation, Pass / Fail, the tester's sign and when the next one is due.",
    "On the paper the Deviation % of each entry is written on a second line beneath it; here every weight carries its own Deviation % column on the same line. Each Deviation % is worked out from the weight and its tested value — (tested − weight) ÷ weight × 100, in whatever unit they are written — and Pass / Fail follows the Acceptable Tolerance above.",
    // Printed below the grid now, as the paper prints it.
    `PROCEDURE: ${CALIBRATION_PROCEDURE}`,
  ],
  "qc-gsm-plate-calibration": [
    "WEEKLY INTERNAL CALIBRATION RECORDS – GSM CUTTING PLATE. The four plates — No. 54 (20 x 20cm), No. 55 (10 x 10cm), No. 56 (5 x 5cm), No. 57 (2.5 x 2.5cm) — measured four times each, with the deviation beside every measurement, then Pass / Fail and the tester's sign for each plate.",
    "Each Deviation % is worked out from the size written beside it, by area, against the plate's own size printed at the head of its column.",
    `PROCEDURE: ${CALIBRATION_PROCEDURE}`,
  ],
  // Printed at the foot of the page now, as the paper prints it.
  "qc-flexo-ink": [FLEXO_INK_SYSTEM_NOTE],
  // The certificates' explanations, and their printed notes now in the paper's places (qcCoaLayouts.ts).
  ...COA_WITHDRAWN_LINES,
  "qc-tolerance-card-nivea": [TOLERANCE_CARD_NOTE],
  // F/QC/15-A to F/QC/15-G: the title, printed in the header, was printed again above the grid.
  ...Object.fromEntries(Object.entries(LINE_CLEARANCE_TITLE_LINES).map(([id, title]) => [id, [title]])),
  // F/QC/29 (both), F/QC/30 and F/QC/20: DCRS's lines above their grids.
  ...QC_REPORT_WITHDRAWN_LINES,
  "qc-printing-aids-destruction": [PRINTING_AIDS_WITHDRAWN_LINE],
  // F/QC/13: two lines of grading rules the owner's original of 13-Oct-2026 does not print.
  "qc-inprocess-printing": FQC13_WITHDRAWN_LINES,
  // The two Gujarati checklists: DCRS's own line saying the two are printed on one page.
  "qc-line-clearance-materials": ["આ ફોર્મ અને ક્વોલીટી શહી (Line Clearance — Quality) એક જ પાના પર છપાયેલાં છે."],
  "qc-line-clearance-quality": ["આ ફોર્મ અને લાઈન કિલયરન્સ (Line Clearance — Materials) એક જ પાના પર છપાયેલાં છે."],
};

const asPaper = new WeakMap<LogSheetLayout, LogSheetLayout>();
/** The edited format's tables, with each table an issued box prints above it (tableAbove) that the edit does not hold. */
function placedTablesFrom(issued: LogSheetLayout, edited: LogSheetLayout): { referenceTables?: LogSheetLayout["referenceTables"] } {
  const own = edited.referenceTables ?? [];
  const keys = new Set([...edited.headerFields, ...(edited.footerFields ?? [])].map((f) => f.key));
  const wanted = new Set([...issued.headerFields, ...(issued.footerFields ?? [])].filter((f) => f.tableAbove && keys.has(f.key)).map((f) => f.tableAbove!));
  const missing = (issued.referenceTables ?? []).filter((t) => wanted.has(t.title) && !own.some((o) => o.title === t.title));
  return missing.length > 0 ? { referenceTables: [...own, ...missing] } : {};
}
/** The paper's letterhead (part 6), with its table where the edited format never held it; none where the format holds its own table of that title. */
function letterheadFrom(issued: LogSheetLayout, edited: LogSheetLayout): Pick<LogSheetLayout, "letterhead" | "referenceTables"> {
  const table = issued.letterhead ? issued.referenceTables?.find((t) => t.title === issued.letterhead) : undefined;
  if (!issued.letterhead || !table) return {};
  const own = edited.referenceTables ?? [];
  return own.some((t) => t.title === table.title) ? { letterhead: issued.letterhead } : { letterhead: issued.letterhead, referenceTables: [...own, table] };
}
/** The paper's words for a box's choices fit an edited box only while it offers the same choices (else they would print other words). */
const sameChoices = (own: LogHeaderField, edited: LogHeaderField): boolean =>
  (own.options ?? []).length === (edited.options ?? []).length && (own.options ?? []).every((o, i) => edited.options?.[i] === o);
function asThePaper(edited: LogSheetLayout): LogSheetLayout {
  const known = asPaper.get(edited);
  if (known) return known;
  let out = edited;
  const issued = LOG_SHEET_LAYOUTS[edited.documentId];
  const boxes = [...edited.headerFields, ...(edited.footerFields ?? [])];
  const saysPaper =
    edited.srNoShowsDate !== undefined || edited.secondLine !== undefined || edited.notesBelow !== undefined || edited.headerColumns !== undefined ||
    edited.notesAtFoot !== undefined || edited.gridAcross !== undefined || edited.srNoFullStop !== undefined || edited.headingsAsPrinted !== undefined ||
    edited.answerAcross !== undefined ||
    // From the review of 13-Oct-2026 (REQUIREMENTS §111).
    edited.srNoLabel !== undefined || edited.numberNotPrinted !== undefined || edited.printedWithNumber !== undefined ||
    edited.boxesAboveInstructions !== undefined || edited.gapBetweenRuns !== undefined || edited.photoBelowGrid !== undefined ||
    edited.approvedOnVerify !== undefined || edited.panels !== undefined ||
    boxes.some(
      (f) =>
        f.printed !== undefined || f.tableAbove !== undefined || f.boxesPerLine !== undefined || f.paperColumn !== undefined || f.boxTable !== undefined ||
        f.choicesAcross !== undefined || f.printedBelow !== undefined || f.inSentence !== undefined || f.inGridHead !== undefined || f.asHeading !== undefined
    ) ||
    // (Part 6's marks — groupCellLines, specBand, toleranceFrom, within — are no part of this test: the format editor
    // holds none of them, so a format it saved since carries them only as the issued layout gave them.)
    edited.columns.some((c) => c.beneath !== undefined || c.printedLabel !== undefined || c.groupApart !== undefined || c.merged !== undefined);
  if (issued && !saysPaper) {
    const issuedBoxes = new Map([...issued.headerFields, ...(issued.footerFields ?? [])].map((f) => [f.key, f]));
    const issuedColumns = new Map(issued.columns.map((c) => [c.key, c]));
    const keys = new Set(boxes.map((f) => f.key));
    // The paper's own words and places of a box (§111): its printed value, the table and lines printed above it, how
    // many boxes stand to a line from it, the words printed beside it — each where the edited box says nothing of its own.
    const box = (f: LogHeaderField): LogHeaderField => {
      const own = issuedBoxes.get(f.key);
      if (!own) return f;
      const paper: Partial<LogHeaderField> = {};
      if (own.printed !== undefined) paper.printed = own.printed;
      if (own.tableAbove !== undefined) paper.tableAbove = own.tableAbove;
      if (own.boxesPerLine !== undefined) paper.boxesPerLine = own.boxesPerLine;
      if (own.paperColumn !== undefined) paper.paperColumn = own.paperColumn;
      if (own.boxTable !== undefined) paper.boxTable = own.boxTable;
      // The paper's own marks (part 4): its choices printed across, its words under the box, its sentence.
      if (own.choicesAcross !== undefined && sameChoices(own, f)) paper.choicesAcross = own.choicesAcross;
      if (own.printedBelow !== undefined) paper.printedBelow = own.printedBelow;
      if (own.inSentence !== undefined) paper.inSentence = own.inSentence;
      if (own.inGridHead !== undefined) paper.inGridHead = own.inGridHead;
      // The tolerance a box is judged by (a certificate's TOLERANCE table, part 6), where it is judged against a box the edit still has.
      if (own.within !== undefined && keys.has(own.within.of)) paper.within = own.within;
      if (own.printedAbove !== undefined && f.printedAbove === undefined) paper.printedAbove = own.printedAbove;
      if (own.printedLabel !== undefined && f.printedLabel === undefined) paper.printedLabel = own.printedLabel;
      // The paper's heading the person writes (F/QC/29's analysis report, the review of 13-Oct-2026).
      if (own.asHeading !== undefined && f.type === own.type) paper.asHeading = own.asHeading;
      return Object.keys(paper).length === 0 ? f : { ...f, ...paper };
    };
    const withdrawn = new Set(WITHDRAWN_EXPLANATIONS[edited.documentId] ?? []);
    const instructions = edited.instructions?.filter((line) => !withdrawn.has(line));
    out = {
      ...edited,
      ...(issued.srNoShowsDate ? { srNoShowsDate: issued.srNoShowsDate } : {}),
      ...(issued.secondLine ? { secondLine: issued.secondLine } : {}),
      ...(issued.notesBelow ? { notesBelow: issued.notesBelow } : {}),
      ...(issued.notesAtFoot ? { notesAtFoot: issued.notesAtFoot } : {}),
      ...(issued.headerColumns ? { headerColumns: issued.headerColumns } : {}),
      ...(issued.gridAcross ? { gridAcross: issued.gridAcross } : {}),
      ...(issued.srNoFullStop ? { srNoFullStop: issued.srNoFullStop } : {}),
      ...(issued.headingsAsPrinted ? { headingsAsPrinted: issued.headingsAsPrinted } : {}),
      // The one answer across the paper's columns (F/QC/25); a column the edit took off and it is drawn as every grid is (answerAcrossOf).
      ...(issued.answerAcross ? { answerAcross: issued.answerAcross } : {}),
      // From the review of 13-Oct-2026: the Sr. No.'s own heading, a number the paper does not print, its lines printed
      // with its number, its boxes above its paragraph, its blank lines, its photograph, its approval stamped on
      // Verify, its small tables (each drawn only where the edited grid still has what it needs: paperLayout.ts).
      ...(issued.srNoLabel !== undefined ? { srNoLabel: issued.srNoLabel } : {}),
      ...(issued.numberNotPrinted ? { numberNotPrinted: issued.numberNotPrinted } : {}),
      ...(issued.printedWithNumber ? { printedWithNumber: issued.printedWithNumber } : {}),
      ...(issued.boxesAboveInstructions ? { boxesAboveInstructions: issued.boxesAboveInstructions } : {}),
      ...(issued.gapBetweenRuns ? { gapBetweenRuns: issued.gapBetweenRuns } : {}),
      ...(issued.photoBelowGrid ? { photoBelowGrid: issued.photoBelowGrid } : {}),
      ...(issued.approvedOnVerify ? { approvedOnVerify: issued.approvedOnVerify } : {}),
      ...(issued.panels ? { panels: issued.panels } : {}),
      // Part 6: the lines one cell a heading (F/QC/11's Pass/Fail and Sign.), and the specification each line prints
      // judging its reading (the incoming records) where the edit keeps both columns.
      ...(issued.groupCellLines ? { groupCellLines: issued.groupCellLines } : {}),
      // The header block as the paper's: the title in its letters, the lines under the company's name, its letterhead.
      ...(issued.titleAsPrinted ? { titleAsPrinted: issued.titleAsPrinted } : {}),
      ...(issued.underCompany ? { underCompany: issued.underCompany } : {}),
      ...(issued.specBand && [issued.specBand.spec, ...issued.specBand.readings].every((k) => edited.columns.some((c) => c.key === k)) ? { specBand: issued.specBand } : {}),
      instructions: instructions && instructions.length > 0 ? instructions : undefined,
      // A table the paper prints among the boxes that the edited format never held (F/QC/25's letterhead, part 4)
      // comes with the box it stands above; the format's own tables are kept as they are.
      ...placedTablesFrom(issued, edited),
      headerFields: edited.headerFields.map(box),
      footerFields: edited.footerFields?.map(box),
      columns: edited.columns.map((c) => {
        const own = issuedColumns.get(c.key);
        const paper: Partial<LogColumn> = {};
        if (own?.beneath !== undefined) paper.beneath = own.beneath;
        if (own?.printedLabel !== undefined) paper.printedLabel = own.printedLabel;
        // A group heading in a cell of its own, a cell merged down its lines (the review of 13-Oct-2026).
        if (own?.groupApart !== undefined && c.group === own.group) paper.groupApart = own.groupApart;
        if (own?.merged !== undefined) paper.merged = own.merged;
        // F/QC/12's Deviation % judged by its Acceptable Tolerance box (part 6), where the edit keeps the box.
        if (own?.toleranceFrom !== undefined && keys.has(own.toleranceFrom)) paper.toleranceFrom = own.toleranceFrom;
        return Object.keys(paper).length === 0 ? c : { ...c, ...paper };
      }),
    };
    // F/QC/25's letterhead in the header block, its table brought along where the format never held it.
    out = { ...out, ...letterheadFrom(issued, out) };
    if (edited.instructions === undefined) delete out.instructions;
    if (edited.footerFields === undefined) delete out.footerFields;
  }
  asPaper.set(edited, out);
  return out;
}

// ONE NUMBER PER LINE IN AN EDITED FORMAT TOO (REQUIREMENTS §102). A format the plant
// edited before the issued layouts stopped numbering their lines in their words keeps
// "1. I can freely ..." in its stored lines; it is read without the line's own number, so
// a new record never takes the number again. The same object until the edit changes.
const unnumbered = new WeakMap<LogSheetLayout, LogSheetLayout>();
function printedLinesOnce(layout: LogSheetLayout): LogSheetLayout {
  const known = unnumbered.get(layout);
  if (known) return known;
  let out = layout;
  const mode = layout.rowMode;
  const ownNumbers = layout.ownLineNumbers === true || LOG_SHEET_LAYOUTS[layout.documentId]?.ownLineNumbers === true;
  if (mode.kind === "fixedRows" && !ownNumbers) {
    let changed = false;
    const rows = mode.rows.map((row, i) => {
      let line: typeof row | null = null;
      for (const [key, value] of Object.entries(row)) {
        const once = withoutLineNumber(value, i + 1);
        if (once === value) continue;
        line = line ?? { ...row };
        line[key] = once as string;
      }
      if (line) changed = true;
      return line ?? row;
    });
    if (changed) out = { ...layout, rowMode: { ...mode, rows } };
  }
  unnumbered.set(layout, out);
  return out;
}

export function getIssuedLogSheetLayout(documentId: string): LogSheetLayout | undefined {
  return LOG_SHEET_LAYOUTS[documentId];
}

// The layout ONE RECORD is drawn, checked and edited with (REQUIREMENTS §74).
// A record filled on a revision the format has since replaced names it
// (RecordInstance.formatRevision), and when the current layout lists that
// revision among its supersededRevisions the record keeps the layout it was
// written on — F/MNT/11's 2024 Day/Night lux readings on Rev 00. Every other
// record, which names no revision or names the current one, reads with the
// layout as it stands now, exactly as getLogSheetLayout gives it.
export function getLogSheetLayoutForRecord(
  documentId: string,
  record?: { formatRevision?: string; status?: string; submittedAt?: string; verifiedAt?: string; updatedAt?: string } | null
): LogSheetLayout | undefined {
  // INDEXING: a signed record is judged by the ranges in force when it was submitted (indexing/formulaRuntime.ts).
  const current = getLogSheetLayout(documentId, formulaTimeOf(record));
  const revision = record?.formatRevision;
  if (!revision) return current;
  return current?.supersededRevisions?.[revision]?.layout ?? current;
}
