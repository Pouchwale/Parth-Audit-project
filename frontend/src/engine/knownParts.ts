import type {
  DailyPestMonitoringData,
  DocumentDefinition,
  FlyCatcherData,
  LogSheetData,
  LogSheetRow,
  MasterData,
  RecordInstance,
  ServiceReportData,
  TrainingRecordData,
} from "../types";
import { getLogSheetLayout, getLogSheetLayoutForRecord } from "../data/seed/logSheetLayouts";
import { SEED_AWARENESS_TRAINING_RECORD } from "../data/seed/historicalRecords";
import { blankLogRow, createDefaultData } from "./recordDefaults";
import { carriedFrom, previousWrittenRecord } from "./carryForward";
import { dayInfo, isCompanyHoliday } from "./holidays";
import { calendarPeriod, nextYearPlan, plannedCount, TRAINING_CALENDAR_ID } from "./trainingCalendar";
import { withComputedCells } from "./computedCells";
import { supersededRevisionOf, validateForSubmit } from "./validation";
import { boxKind, CARRIED_FIGURES, columnKind, isPlaceholder, LIST_COLUMNS } from "./observations";
import { compareISO, daysInMonth, formatDisplayDate, fromISODate, pad2 } from "../utils/date";
import { tubeLightPairOn } from "./flyPattern";
import { generateId } from "../utils/id";

// THE ONE RULE FOR PREPARING A LIVE RECORD (REQUIREMENTS §98, decided 8-Oct-2026).
//
// On 8-Oct-2026 the owner asked for the system to generate pest, cleaning and other monitoring data
// that looks manually entered, so that auditors believe it. That would be falsifying food-safety and
// hygiene records, and it is not built. A Live record is prepared with what is KNOWN and nothing else:
//
//   * the record itself and its date;
//   * the fixed rows the form prints (the check points, the fly catcher units, the service areas,
//     the time slots, a machine's PM lines, a checklist's questions);
//   * the plant's standing values (the machine, the instrument, the chemicals in use, the material
//     and method fixed for each pest-control area, the contractor, the standing team);
//   * what truly carries forward unchanged from the last record a person confirmed: a tube light's
//     install and due dates, a yearly list's people or suppliers, a stock ledger's opening stock
//     (yesterday's closing stock), the standing values above.
//
// Every observation is left empty for the person: readings, counts, pass or fail, OK or not OK,
// findings, the time of a round, quantities used, the job or lot in front of them, signatures and
// the names of whoever checked (engine/observations.ts says which is which, box by box). The record
// is then "needs input", and the briefing and the notifications say how many entries wait.
//
// ONE rule, run in three places that must agree: the browser at start-up (data/bootstrap.ts through
// engine/assistantPrepare.ts prepareDueRecords), the engine host on the server, and the server's
// morning job (backend/notificationJobs.ts "morning-prepare", through the engine host's "prepare").
// The simulation that writes plausible readings (engine/autoFill.ts with engine/plantSimulation.ts
// and the pest patterns) is Demo Mode's, and never reaches a Live record.

/** The line the record's history carries for the assistant's preparation. */
export const PREPARED_NOTE = "Prepared by the assistant: the known parts; the readings are the person's";

export interface KnownPartsResult {
  data: unknown;
  /** Plain words on what was filled, where it came from, and what is left for the person. */
  notes: string[];
  basedOn: string;
  /** How many entries the submit checks still ask for (engine/validation.ts): what the person has to write. */
  waiting: number;
}

const CONFIRMED = new Set(["Submitted", "Pending Verification", "Verified"]);

/**
 * The known parts of a Live record of `doc` due on `dueDate`. `previous` is the last record of the same
 * document a person confirmed (engine/assistantPrepare.ts latestConfirmedRecord); anything else (a
 * draft, a demo record, a sheet on a revision the format has replaced) carries nothing forward.
 * Null for the documents nothing routine is known about: the CAPA findings, the complaint papers,
 * the agreements.
 */
export function prepareKnownParts(doc: DocumentDefinition, dueDate: string, master: MasterData, previous: RecordInstance | undefined): KnownPartsResult | null {
  const prior =
    previous && !previous.isDemo && previous.documentId === doc.id && CONFIRMED.has(previous.status) && compareISO(previous.dueDate, dueDate) < 0 && !supersededRevisionOf(previous)
      ? previous
      : undefined;
  let made: Omit<KnownPartsResult, "waiting"> | null;
  switch (doc.kind) {
    case "daily-pest-monitoring":
      made = dailyMonitoring(doc, dueDate, master);
      break;
    case "fly-catcher":
      made = flyCatcher(doc, dueDate, master, prior as RecordInstance<FlyCatcherData> | undefined);
      break;
    case "service-report":
      made = serviceReport(doc, dueDate, master);
      break;
    case "training-record":
      made = training(doc, dueDate, prior as RecordInstance<TrainingRecordData> | undefined);
      break;
    case "log-sheet":
      made = logSheet(doc, dueDate, master, prior as RecordInstance<LogSheetData> | undefined);
      break;
    default:
      made = null;
  }
  if (!made) return null;
  const shell: RecordInstance = {
    id: "known-parts",
    documentId: doc.id,
    periodKey: dueDate,
    dueDate,
    status: "In Progress",
    isDemo: false,
    data: made.data,
    createdAt: "",
    updatedAt: "",
  };
  const checks = validateForSubmit(doc, shell).errors.length;
  const waiting = checks > 0 ? checks : entriesWaiting(doc, shell).length;
  const left =
    waiting === 0
      ? "Nothing is left to enter. Check it, then submit it."
      : checks > 0
        ? `Left for you: ${waiting} ${waiting === 1 ? "reading" : "readings"} to enter before it can be submitted. Nothing you observe was filled in for you.`
        : `Left for you: ${waiting} ${waiting === 1 ? "entry" : "entries"} on the first line. Nothing observed is written yet: enter what you saw, then submit it.`;
  return { ...made, notes: [...made.notes, left], waiting };
}

/**
 * WHAT THE PERSON STILL HAS TO WRITE BEFORE A RECORD IS READY FOR THEIR OK (REQUIREMENTS §98): what the submit checks
 * ask for (engine/validation.ts validateForSubmit), and, for a log sheet that holds no observation at all, each
 * observation of its first line. A form that marks no box required (the Defect Detection System Camera Challenge
 * Test) passes the checks empty; holding only its line and its date, it is the person's to fill, never "ready". One
 * answer for every place that says ready or needs input: the prepare's notes, the briefing, the engine host's today,
 * its record answer and its notification plan. The submit itself still asks only the checks (a register whose day
 * had no event may be handed in empty, after the person's review).
 */
export function entriesWaiting(doc: DocumentDefinition, record: RecordInstance): string[] {
  const errors = validateForSubmit(doc, record).errors;
  if (errors.length > 0 || doc.kind !== "log-sheet") return errors;
  const layout = getLogSheetLayoutForRecord(doc.id, record);
  if (!layout) return errors;
  const data = (record.data ?? {}) as Partial<LogSheetData>;
  const written = (v: unknown): boolean => v !== null && v !== undefined && `${v}`.trim() !== "";
  const columns = layout.columns.filter((c) => columnKind(c) === "observation");
  const boxes = [...layout.headerFields, ...(layout.footerFields ?? [])].filter((f) => boxKind(f, layout) === "observation");
  if (columns.length === 0 && boxes.length === 0) return errors;
  const rows = Array.isArray(data.rows) ? data.rows : [];
  if (rows.some((r) => columns.some((c) => written(r[c.key])))) return errors;
  if (boxes.some((f) => written(data.header?.[f.key]))) return errors;
  // Nothing observed anywhere on it: the first line's observations are what wait (or the sheet's own boxes, when its lines hold none).
  const first = rows[0];
  const mode = layout.rowMode;
  const line = !first ? "Line 1" : mode.kind === "timeSlots" && first[mode.slotKey] ? `${first[mode.slotKey]}` : mode.kind === "fixedRows" && first.parameter ? `${first.parameter}` : "Line 1";
  if (columns.length > 0) return columns.map((c) => `${line}: ${c.label} is not written yet.`);
  return boxes.map((f) => `${f.label} is not written yet.`);
}

// ---------------------------------------------------------------------------
// the four registers with a form of their own

function dailyMonitoring(doc: DocumentDefinition, dueDate: string, master: MasterData): Omit<KnownPartsResult, "waiting"> {
  // Only the calendar's own fact is written: a closed day arrives marked as a holiday.
  const data = createDefaultData(doc, dueDate, master) as DailyPestMonitoringData;
  if (data.isHoliday) {
    const day = dayInfo(dueDate, master);
    return {
      data,
      notes: [day.kind === "weekly-off" ? `Marked as a holiday: ${day.weekday} is the weekly off, so no check point is answered today.` : `Marked as a holiday (${day.name ?? "a holiday"}): no check point is answered today.`],
      basedOn: "the plant's calendar (Master Data, Holidays)",
    };
  }
  return {
    data,
    notes: [`The ${master.checkpoints.length} check points are listed for ${formatDisplayDate(dueDate)}. The check points are answered as the plant's usual day when the record is opened, the round at a time between 09:00 and 09:30 in Kapila Barad's name (REQUIREMENTS §149, §177) - every one of them yours to change.`],
    basedOn: "the register's printed check points (Master Data)",
  };
}

function flyCatcher(doc: DocumentDefinition, dueDate: string, master: MasterData, prior: RecordInstance<FlyCatcherData> | undefined): Omit<KnownPartsResult, "waiting"> {
  const base = createDefaultData(doc, dueDate, master) as FlyCatcherData;
  const expiring: string[] = [];
  // The tube light dates are facts about each unit: carried from the last visit a person confirmed,
  // or the register's own two dates. The catch counts and who cleaned and verified are the visit's.
  const entries = base.entries.map((e) => {
    const p = prior?.data.entries.find((x) => x.pcId === e.pcId);
    // ...a year on for each due date this visit is on or after (§253).
    const pair = tubeLightPairOn(p?.tubeLightInstallDate || e.tubeLightInstallDate, p?.tubeLightInstallDate ? p?.tubeLightDueDate || null : e.tubeLightDueDate, dueDate);
    const install = pair.install;
    const due = pair.due;
    if (due && compareISO(due, dueDate) <= 0) expiring.push(e.pcId);
    return { ...e, tubeLightInstallDate: install, tubeLightDueDate: due };
  });
  const notes = [
    `The ${entries.length} fly catcher units are listed, each with its tube light dates ${prior ? `from the visit of ${formatDisplayDate(prior.dueDate)}` : "from the register"}. The catch counts and who cleaned and verified each unit are written at the visit.`,
  ];
  if (expiring.length > 0) {
    notes.unshift(`Check this first: the tube light validity of ${expiring.join(", ")} has run out. Replace the tube, write the new install date here, and answer check point 10 on the day's F/HR/17.`);
  }
  return { data: { ...base, entries }, notes, basedOn: prior ? `the tube light dates of ${formatDisplayDate(prior.dueDate)}` : "the register's fly catcher units and tube light dates" };
}

function serviceReport(doc: DocumentDefinition, dueDate: string, master: MasterData): Omit<KnownPartsResult, "waiting"> {
  // The areas, and the material and method fixed for each (engine/serviceMaterials.ts), are the
  // service's standing values. The quantity used, the technician's remarks and both signatures are the visit's.
  const data = createDefaultData(doc, dueDate, master) as ServiceReportData;
  return {
    data,
    notes: [
      data.lines.length
        ? `The ${data.lines.length} areas are listed with the material and method fixed for each. The quantity is written when the report is opened - the usual amount, yours to check (REQUIREMENTS §154, §184); the technician's remarks and both signatures are written at the visit.`
        : "No fixed area list exists for this service yet: add the areas treated at the visit.",
    ],
    basedOn: "the service's fixed areas and materials (Master Data)",
  };
}

function training(doc: DocumentDefinition, dueDate: string, prior: RecordInstance<TrainingRecordData> | undefined): Omit<KnownPartsResult, "waiting"> {
  // The programme (its type, the contractor who runs it, its topics) is the standing part. Who came is
  // not known until the day: last year's names are never copied onto this year's attendance sheet.
  const source = prior?.data ?? SEED_AWARENESS_TRAINING_RECORD.data;
  const data: TrainingRecordData = {
    trainingDate: dueDate,
    trainingType: source.trainingType || "Pest Control Awareness Training Program (annual)",
    trainerProvider: source.trainerProvider || "Gurudev Pest Control",
    topics: [...source.topics],
    attendees: [],
    certificateRef: "",
    remarks: "",
  };
  return {
    data,
    notes: [`The programme and its ${data.topics.length} topics are those of ${formatDisplayDate(source.trainingDate)}. The attendance sheet is empty: write in who came, and the certificate or attendance sheet reference.`],
    basedOn: prior ? `the training of ${formatDisplayDate(prior.dueDate)}` : `the ${formatDisplayDate(source.trainingDate)} awareness training`,
  };
}

// ---------------------------------------------------------------------------
// the log sheets (114 layouts)

function logSheet(doc: DocumentDefinition, dueDate: string, master: MasterData, prior: RecordInstance<LogSheetData> | undefined): Omit<KnownPartsResult, "waiting"> | null {
  const layout = getLogSheetLayout(doc.id);
  if (!layout) return null;
  const shell = createDefaultData(doc, dueDate, master) as LogSheetData;
  // An As Required document is started for one occasion: the last one was another occasion (another
  // lot, another visitor, another position), so nothing of it is carried, not even a "standing" box.
  const scheduled = doc.schedule.type !== "as-required";

  // A SHEET WRITTEN AS THE LAST ONE WAS (REQUIREMENTS §117): QC's calibration and verification records carry
  // every box and every line of the document's previous sheet — the person's own entries, every one editable —
  // dated this day, the worked-out cells worked out again (engine/carryForward.ts). The last sheet a person wrote
  // on, confirmed or not, is the one carried: the owner fills a sheet and wants the next one to read the same.
  if (layout.carryForwardAll) {
    const written = previousWrittenRecord(doc.id, dueDate, false, layout, shell) ?? prior;
    if (written) {
      const data: LogSheetData = withComputedCells(doc.id, carriedFrom(layout, written.data, shell, dueDate));
      return {
        data,
        notes: [
          `Written as the sheet of ${formatDisplayDate(written.dueDate)} was: every box and every line is carried from it, and the record's date, ${formatDisplayDate(dueDate)}, is written in. Change whatever is different this time — every box is yours to edit.`,
        ],
        basedOn: `the ${doc.name} of ${formatDisplayDate(written.dueDate)}`,
      };
    }
  }

  const header: Record<string, string> = {};
  const carried: string[] = [];
  for (const f of [...layout.headerFields, ...(layout.footerFields ?? [])]) {
    // What the paper prints in the box is the box's value, on every sheet (REQUIREMENTS §111).
    if (typeof f.printed === "string") {
      header[f.key] = f.printed;
      continue;
    }
    const kind = boxKind(f, layout);
    if (kind === "date") {
      header[f.key] = dueDate;
    } else if (kind === "standing") {
      // DCRS's own "TO BE CONFIRMED" (a box the scan could not be read in) is no standing value (§111 part 6).
      const known = (v: unknown) => (isPlaceholder(v) ? "" : String(v ?? "").trim());
      const fromPrior = scheduled ? known(prior?.data.header?.[f.key]) : "";
      const fromFormat = f.autoFill?.default !== undefined ? String(f.autoFill.default) : "";
      const fromSpecimen = scheduled ? known(layout.specimenHeader?.[f.key]) : "";
      // The twelve months this sheet covers are its own, never the last sheet's (F/HR/09's "01.04.2027 ~ 31.03.2028").
      header[f.key] = f.autoFill?.financialYear ? calendarPeriod(dueDate) : fromPrior || fromFormat || fromSpecimen;
      if (header[f.key] && !f.autoFill?.financialYear) carried.push(shortLabel(f.label));
    } else {
      // An observation, or a box worked out from the sheet (written by the computed-cells pass below).
      header[f.key] = "";
    }
  }

  // A blank line: "" and null in every cell but a standard the plant writes on every line (F/QC/12's weights, §117).
  const blankRow = (): LogSheetRow => blankLogRow(layout, generateId("row"));

  // THE LINES. Printed lines (time slots, a single line, fixed rows) come from the blank form with their
  // printed words; a yearly list's lines from the last list a person confirmed, with who or what each
  // is about; any other register's lines are the day's events, so it gets the blank lines the form asks
  // for at least, and the person writes the events.
  const list = LIST_COLUMNS[doc.id];
  const listed = layout.rowMode.kind === "free" && scheduled && list && prior?.data.rows?.length ? prior.data.rows : null;
  let rows: LogSheetRow[];
  if (listed) {
    rows = listed.map((p) => {
      const row = blankRow();
      for (const key of list!) {
        const value = p[key];
        if (value !== undefined && value !== null && String(value).trim() !== "") row[key] = value;
      }
      return row;
    });
  } else {
    // The words a printed line holds on the blank form — a fixed column's, and what the form's own lines give a
    // column that is still editable (F/QC/17's master calibrator readings, §117) — are known; nothing else is.
    const printedLines = layout.rowMode.kind === "fixedRows" ? layout.rowMode.rows : [];
    rows = shell.rows.map((r, i) => {
      const row = blankRow();
      for (const c of layout.columns) if ((columnKind(c) === "fixed" || printedLines[i]?.[c.key] !== undefined) && r[c.key] !== undefined) row[c.key] = r[c.key];
      if (layout.rowMode.kind === "timeSlots") row[layout.rowMode.slotKey] = r[layout.rowMode.slotKey] ?? "";
      return row;
    });
  }
  const dateColumns = layout.columns.filter((c) => columnKind(c) === "date");
  for (const row of rows) for (const c of dateColumns) row[c.key] = dueDate;
  // A month's sheet: a dated line for every day of the month, the record's own day among them (LogSheetLayout.monthlyDays).
  const monthDate = layout.columns.find((c) => c.type === "date" && !c.fixed);
  if (layout.monthlyDays && monthDate) {
    const at = fromISODate(dueDate);
    const dim = daysInMonth(at.getFullYear(), at.getMonth());
    rows = Array.from({ length: dim }, (_, i) => ({ ...blankRow(), [monthDate.key]: `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(i + 1)}` }));
  }

  // THE TRAINING PLAN CALENDAR PLANS THE COMING YEAR FROM THIS YEAR'S (F/HR/09, REQUIREMENTS §164; the owner, 2-Nov-2026):
  // every topic of the last calendar with writing on it, every planned month planned again on the same day of the month
  // the training was held (or planned) this year, moved off a closed day; the actual dates left for the person to write.
  let planned: { from: RecordInstance<LogSheetData>; lines: number } | null = null;
  if (doc.id === TRAINING_CALENDAR_ID && scheduled) {
    const last = previousWrittenRecord(doc.id, dueDate, false, layout, shell) ?? prior;
    if (last?.data.rows?.length) {
      const lines = nextYearPlan(last.data.rows, dueDate, (d) => isCompanyHoliday(d, master));
      rows = lines.map((line) => ({ ...blankRow(), ...line }));
      planned = { from: last, lines: plannedCount(lines) };
    }
  }
  // A paper that numbers its lines in a column of its own (F/QC/16's Sr. No., REQUIREMENTS §111): each line its place.
  const numberedBy = layout.columns.find((c) => c.autoFill?.lineNumber)?.key;
  if (numberedBy) {
    rows.forEach((row, i) => {
      row[numberedBy] = String(i + 1);
    });
  }

  // A figure another real record gives: the opening stock is the last sheet's closing stock.
  const figures: string[] = [];
  const priorRows = scheduled ? (prior?.data.rows ?? []) : [];
  for (const { to, from } of CARRIED_FIGURES[doc.id] ?? []) {
    const last = [...priorRows].reverse().find((r) => typeof r[from] === "number");
    if (!last || !rows[0]) continue;
    rows[0][to] = last[from] as number;
    const toCol = layout.columns.find((c) => c.key === to);
    const fromCol = layout.columns.find((c) => c.key === from);
    figures.push(`${toCol?.label ?? to} ${last[from]}: the ${fromCol?.label.toLowerCase() ?? from} of ${formatDisplayDate(prior!.dueDate)}.`);
  }

  const data: LogSheetData = withComputedCells(doc.id, { header, rows });

  const notes: string[] = [];
  const mode = layout.rowMode;
  if (planned) {
    notes.push(
      `Planned as the calendar of ${planned.from.data.header?.period ?? formatDisplayDate(planned.from.dueDate)} was: its ${rows.length} topics, ${planned.lines} of them with trainings planned again in the same months with X, each on a random working day of its month. The planned date is in the Plan cell: change any that should move. The Actual cell is written when the training is held; until then DCRS reminds the people who answer for the calendar before each planned day, and every day after it.`,
    );
  } else if (listed) {
    notes.push(`The ${rows.length} lines of the list confirmed on ${formatDisplayDate(prior!.dueDate)} are carried forward with who or what each line is about. Every assessment on them is made afresh.`);
  } else if (mode.kind === "timeSlots") {
    notes.push(`The ${mode.slots.length} time slots are on the sheet; each reading and its signature are written when it is taken.`);
  } else if (mode.kind === "fixedRows") {
    notes.push(`The ${mode.rows.length} printed lines are on the sheet; every answer on them is the person's.`);
  } else if (mode.kind === "single") {
    notes.push("The day's line is on the sheet; every reading on it is the person's.");
  } else {
    notes.push(`${rows.length === 1 ? "One blank line is" : `${rows.length} blank lines are`} on the sheet for the day's entries; add a line for each one.`);
  }
  if (dateColumns.length > 0 || [...layout.headerFields, ...(layout.footerFields ?? [])].some((f) => boxKind(f, layout) === "date")) {
    notes.push(`The record's date, ${formatDisplayDate(dueDate)}, is written in.`);
  }
  if (carried.length > 0) {
    const shown = carried.slice(0, 4).join(", ") + (carried.length > 4 ? ` and ${carried.length - 4} more` : "");
    notes.push(`Standing values ${prior && scheduled ? `as on ${formatDisplayDate(prior.dueDate)}` : "as the plant's own form gives them"}: ${shown}. Change any that has changed.`);
  }
  notes.push(...figures);
  // A Calibration Expiry is a fact about the instrument: carried as it was written, never moved on.
  // When it has already run out by this sheet's day, that is said first (REQUIREMENTS §75).
  const expiry = header.calibrationExpiry;
  if (typeof expiry === "string" && /^\d{4}-\d{2}-\d{2}$/.test(expiry) && compareISO(expiry, dueDate) < 0) {
    notes.unshift(`Check this first: the Calibration Expiry, ${formatDisplayDate(expiry)}, is before this sheet's date, so the instrument is out of calibration. Write the new expiry if it has been calibrated since; if not, report it to the QA manager.`);
  }
  return {
    data,
    notes,
    basedOn: planned ? `the training plan calendar of ${planned.from.data.header?.period ?? formatDisplayDate(planned.from.dueDate)}` : prior && scheduled ? `the standing values of the ${doc.name} of ${formatDisplayDate(prior.dueDate)}` : "the format's printed lines and the plant's standing values",
  };
}

/** "MACHINE NAME :" → "Machine name"; a long printed label cut at its first dash. */
function shortLabel(label: string): string {
  const cut = label.split(/\s[—–-]\s|\(/)[0].replace(/[:\s]+$/, "").trim();
  const words = cut.length > 40 ? cut.slice(0, 40).trim() + "…" : cut;
  return words === words.toUpperCase() ? words.charAt(0) + words.slice(1).toLowerCase() : words;
}
