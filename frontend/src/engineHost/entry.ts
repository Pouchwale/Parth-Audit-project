// DCRS'S OWN ENGINE, RUN ON THE SERVER FOR THE MITRA MOBILE APP (REQUIREMENTS §85).
//
// The owner, 30-Sep-2026: "whatever our AI assistant (Mitra) can do, the same
// can be done from that mobile chatbot". Everything Mitra does is done by the
// browser's engine (frontend/src/engine): a patch checked field by field
// (recordPatch.ts), a record submitted only past validation (validation.ts,
// recordLifecycle.ts), every change in the record's history and a line of the
// activity log (recordHistory.ts). A second copy of those rules on the server
// would drift from the first; so the server runs THIS file — bundled by
// backend/engineHost.ts with esbuild, exactly as scripts/unit-tests.ts bundles
// the unit tests, with frontend/tests/support/browserGlobals.ts injected — in
// a worker thread of its own, where the browser's globals harm nothing else.
// Two modules are put in the place of their browser versions: the activity log
// (./activityCollector.ts keeps the lines for the host to write) and the sync
// with the database (./syncStub.ts: the host itself loads and stores).
//
// ONE REQUEST, ONE PERSON. The host hands `load` the stored company items
// (records, documents, master, hrMasterData, referenceEdits, formatEdits,
// deletions, live-start, access — only those that changed since last time) and
// the person: their email, role and departments. Exactly as the server hands a
// browser its working copy (backend/storageRoutes.ts GET /api/storage), the
// person is given the records and deletions-log lines of the documents they
// see at Read or more by the super admin's access rules (REQUIREMENTS §96,
// engine/accessRules.ts through engine/departmentScope.ts setAccessScope), and
// HR Master Data only with Human Resources; and every change is checked against
// their level before it is made (start, fill, submit, verify, send back at
// Write; correct and delete at Edit), refused with 403 "access-level" in the
// website's own words (engine/accessWords.ts). Then the engine starts the way the app starts
// (data/bootstrap.ts): the issued definitions, master data and historical
// records seeded, this month's registers generated — in memory only. Then
// `run` does one thing: a read, or one change made through the very functions
// the record pages and Mitra's tools call (engine/mitraTools.ts). What that
// change touched — only the record it was made to, never what the start-up
// generated around it — comes back to the host as the new records item, laid
// over every record as stored, to be written with the version it was read at.
//
// NOTHING HERE IS WRITTEN BY ITSELF. The host writes; when somebody else wrote
// in between, it loads again and runs the change again.
import { runInductionRound } from "../engine/inductionRound";
import type {
  ChecklistSignoff,
  ComplaintChecklistData,
  DocumentDefinition,
  HistoryEntry,
  LogColumn,
  LogHeaderField,
  LogSheetData,
  LogSheetLayout,
  MasterData,
  RecordInstance,
  RecordStatus,
} from "../types";
import type { AssistantTarget } from "../store/AssistantContext";
import type { MitraAttachment, MitraTool, MitraToolContext } from "../engine/mitraTypes";
import { announceLoad, NAMESPACE, writtenSinceLoad } from "./syncStub";
import { drainActivity, logActivity, type ActivityEvent } from "./activityCollector";
import { readJSON } from "../data/storageAdapter";
import { settingsRepository } from "../data/repositories/settingsRepository";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../data/repositories/masterRepository";
import { ensureSeeded as ensureHrMasterSeeded, hrMasterRepository } from "../data/repositories/hrMasterRepository";
import { ensureSeeded as ensureRecordsSeeded, recordRepository } from "../data/repositories/recordRepository";
import { getLogSheetLayoutForRecord } from "../data/seed/logSheetLayouts";
import { isRulerVerification } from "../data/seed/qcRulerVerificationLayouts";
import { departmentName, departmentOfDocument } from "../data/seed/departments";
import { formatEditFor } from "../data/formatEdits";
import { complianceStatement } from "../data/repositories/referenceRepository";
import { complianceValidUntil } from "../data/seed/complianceStatements";
import { setFeatures } from "../engine/features";
import { numbersOwnLines } from "../engine/formLineNumbers";
import { departmentScope, documentLevel, isDocumentIdVisible, mayDo, setAccessScope, setDepartmentScope } from "../engine/departmentScope";
import {
  cancelCorrection,
  isCorrectableStatus,
  isEditableStatus,
  rejectRecord,
  reopenForCorrection,
  resumeAfterRejection,
  submitRecord,
  verifyRecord,
} from "../engine/recordLifecycle";
import { historyOf, recordLabel } from "../engine/recordHistory";
import { humanKey, lineValuesWords, normDate } from "../engine/recordPatch";
import { lineRulesFor } from "../engine/recordLines";
import { labelsFor, pageOf as pageKindOf, patchKindOf, recordCalled, targetForRecord, type PageKind } from "../engine/recordTarget";
import { supersededRevisionOf, validateForSubmit, type ValidationResult } from "../engine/validation";
import { entriesWaiting } from "../engine/knownParts";
import { createRecordForDocument, deleteRecordWithTrail, recordCoveringDate, type DeletionEntry } from "../engine/recordCrud";
import { createDefaultData } from "../engine/recordDefaults";
import { prepareRecordOnOpen, prepareUnattended } from "../engine/assistantPrepare";
import { computeReminders, ensureNearTermRecordsGenerated, routeForRecord } from "../engine/reminders";
import { computeBriefing, type BriefingItem } from "../engine/assistantBriefing";
import { buildAssistantContext, matchDocuments } from "../engine/assistantLocal";
import { findDocuments, keptByLabel, NOT_IN_DCRS_YET } from "../engine/documentFinder";
import { documentsByFormatNumberUnscoped } from "../engine/formatNumbers";
import { documentOpenRoute } from "../engine/documentRoutes";
import { getDocumentInfo } from "../engine/documentInfo";
import { scheduleLabel } from "../engine/frequencyEngine";
import { dayInfo, isCompanyHoliday, nextWeeklyOff, upcomingHolidays, weeklyOffDay, WEEKDAY_LONG, type DayInfo } from "../engine/holidays";
import { buildAccess, levelNeeded, type Access, type AccessAccount, type DocumentAction } from "../engine/accessRules";
import { refusalSentence, type AccessLanguage } from "../engine/accessWords";
import { planNotifications, type PlanPerson, type PlanRecord } from "../engine/notificationPlan";
import { closedDays, periodFor, scorecards, shownScore, type PeriodKey, type PeriodRange, type Person } from "../engine/performance";
import { nextYearPlan, plannedTrainings, TRAINING_CALENDAR_ID } from "../engine/trainingCalendar";
import { hrFeedbackSheetsOnFile } from "../data/hrSuppliedOnFile";
import { qcPapersOnFile } from "../data/qcSuppliedOnFile";
import { ensureRecordIndex, readSearchQuery, searchRecords } from "../engine/recordSearch";
import { recordSearchText, snippetFor } from "../engine/recordText";
import { analyticIntent, buildEvidence, topicOfDocument, type AnalyticIntent } from "../engine/historyDigest";
import { describePerson, searchPeople } from "../engine/hrMaster";
import { hrMasterVisible } from "../engine/hrMasterAssistant";
import {
  allMachines,
  currentEquipmentList,
  describeMachine,
  EQUIPMENT_LIST_DOC_ID,
  EQUIPMENT_LIST_FORMAT_NO,
  EQUIPMENT_LIST_NAME,
  EQUIPMENT_LIST_ROUTE,
  equipmentMasterVisible,
  isPlaceholder,
  machineAsRead,
  machineByNumber,
  machineKey,
  machineNumbersIn,
  numberingGaps,
  outOfStepNote,
  readsOutOfStep,
  searchMachines,
  type Machine,
} from "../engine/equipmentMaster";
import { equipmentChatAnswer } from "../engine/equipmentMasterAssistant";
import { insightCounts, insightsHeadline, type Insight } from "../engine/insights";
import { scopedInsights } from "../engine/scopedInsights";
import { canSampleFill, SAMPLE_FILL_NOTE } from "../engine/sampleFill";
import { ALL_TOOLS, PATCH_SCHEMA, previewPatch } from "../engine/mitraTools";
import { currentPmIndex, isLinkedLine, pmActuals, pmCellText, PM_MONTH_KEYS, scheduleYear, schedulesLinked } from "../engine/pmSchedule";
import { addDays, compareISO, formatDisplayDate, todayISO } from "../utils/date";
import { READINGS_TO_CONFIRM } from "../engine/nominalFill";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");

/**
 * Bumped when the host and this file must change together (backend/engineHost.ts checks it). 2: the reads
 * "equipment" (F/MNT/01) and "insights" (what stands out), for the Mitra mobile app (2-Oct-2026). 3: the access rules
 * item, the morning prepare ("prepare"), the notification plan ("notifications"), the engine's clock (`now` on a
 * message), today by person and the reviewed submit (REQUIREMENTS §96, §97, 8-Oct-2026). 4: the person on `load`
 * (`account`), each request scoped and each change checked by the access levels (REQUIREMENTS §96, 9-Oct-2026). 5: the
 * lines of every record (REQUIREMENTS §113, 14-Oct-2026): the four operations in every patchShape, a change's dry run
 * (`dryRun`), a signed-off record corrected with a reason, each list's rules and line ids in the layout, and paging
 * (`offset`) on the lists.
 */
export const ENGINE_API_VERSION = 5;

// ---------------------------------------------------------------------------
// the engine's clock

// A RUN FOR ANOTHER MOMENT (REQUIREMENTS §97). The morning prepare and the notify job can be run by hand for a day and
// a time of the caller's own (POST /api/jobs/run: a suite's, or a throwaway server's "working-day morning"), and the
// unit tests hold the engine to a fixed moment. So a message may carry `now` (milliseconds): everything the engine
// dates while it answers (today, a record's stamps, its history) is dated at that moment. The worker is the engine's
// alone, so Date is replaced here only, and only once a message has asked for another moment; a message without `now`
// runs on the real clock.
const RealDate = Date;
let clockOffset = 0;

function useClock(now: unknown): void {
  if (typeof now !== "number" || !Number.isFinite(now)) {
    clockOffset = 0;
    return;
  }
  if (globalThis.Date === RealDate) {
    class EngineDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) super(RealDate.now() + clockOffset);
        else super(...(args as ConstructorParameters<DateConstructor>));
      }
      static now(): number {
        return RealDate.now() + clockOffset;
      }
    }
    globalThis.Date = EngineDate as unknown as DateConstructor;
  }
  clockOffset = now - RealDate.now();
}

// ---------------------------------------------------------------------------
// what the host hands in and gets back

/** The company items DCRS's browser holds (backend/index.ts COMPANY_KEYS). */
// "access": the super admin's access rules (engine/accessRules.ts AccessRules, REQUIREMENTS §96), read by today and the notification plan.
export const ITEM_KEYS = ["records", "documents", "master", "hrMasterData", "referenceEdits", "formatEdits", "deletions", "live-start", "access", "indexing", "qcFms"] as const;
export type ItemKey = (typeof ITEM_KEYS)[number];

/** One stored item: its seq and version, and its value when it changed since the last load (absent: as before). */
export interface LoadItem {
  seq: number;
  version: number;
  value?: string;
}

export interface LoadInput {
  /** What decides whether the engine must start again: the items' seqs, the scope, the day. */
  key: string;
  /** The departments the person is kept to, or null for every department (backend/index.ts accountDepartments). */
  departments: string[] | null;
  /**
   * The person, whose access levels scope the request (REQUIREMENTS §96): their email, role and departments. Left out
   * (a host before version 4), the departments alone scope it, as before levels existed.
   */
  account?: { email: string; role: string; departments: string[] } | null;
  /** Null for an item that is not stored at all. */
  items: Partial<Record<ItemKey, LoadItem | null>>;
}

export interface LoadAnswer {
  reloaded: boolean;
  ms: number;
  records: number;
  /** Items whose value the host must send again (it was not held here). */
  missing?: string[];
}

/** One line for the activity log, as the engine wrote it, with "Through <client>" before its detail. */
export interface ActivityLine {
  action: string;
  target: string;
  detail: string;
  documentId: string;
}

/** What a change asks the host to store. */
export interface WritePlan {
  /** The whole records item, every department's, with the change laid over it; written with baseVersion. */
  records?: { value: string; baseVersion: number };
  /** Lines to put at the head of the deletions log (engine/recordCrud.ts). */
  deletionsAdded?: DeletionEntry[];
  /** The day the system went live, when nothing stored had it and the morning prepare set it (written only where none is stored). */
  liveStart?: { value: string };
}

export type Outcome =
  | { ok: true; status: number; body: unknown; write?: WritePlan; activity: ActivityLine[] }
  | { ok: false; status: number; code: string; error: string; extra?: Obj; activity: ActivityLine[]; write?: WritePlan };

/** The worker's one entry point (backend/engineHost.ts). `now`: the moment to answer at (the engine's clock), or the real one. */
export type EngineMessage = { kind: "load"; input: LoadInput; now?: number } | { kind: "run"; op: string; args: Obj; now?: number } | { kind: "ping" };

export async function handle(message: EngineMessage): Promise<unknown> {
  if (message.kind !== "ping") useClock(message.now);
  switch (message.kind) {
    case "ping":
      return { version: ENGINE_API_VERSION };
    case "load":
      return load(message.input);
    case "run":
      return run(message.op, message.args ?? {});
    default:
      throw new Error("unknown message");
  }
}

// ---------------------------------------------------------------------------
// loading a request's items

interface Held {
  seq: number;
  version: number;
  value: string | null;
}

const held = new Map<ItemKey, Held>();
let parsedLines: { key: string; seq: number; list: unknown[] }[] = [];
let viewKey: string | null = null;
/** A change ran since the last load: the engine holds what was not stored, and must start again. */
let dirty = true;
let departments: string[] | null = null;
/** The person the request is scoped to by the access levels; null on the old, department-only path. */
let viewer: AccessAccount | null = null;
/** The records as stored (the person's view of them), by id — what a change is laid over, and what "stored" means. */
let storedIds = new Set<string>();
let storedDeletionIds = new Set<string>();

function parsedList(key: ItemKey): unknown[] {
  const h = held.get(key);
  if (!h || h.value === null) return [];
  const kept = parsedLines.find((p) => p.key === key && p.seq === h.seq);
  if (kept) return kept.list;
  let list: unknown[] = [];
  try {
    const parsed: unknown = JSON.parse(h.value);
    list = Array.isArray(parsed) ? parsed : [];
  } catch {
    list = [];
  }
  parsedLines = [...parsedLines.filter((p) => p.key !== key), { key, seq: h.seq, list }];
  return list;
}

/** The stored definitions' format numbers — what the server scopes lines by (backend/index.ts documentFormatNos). */
function storedFormatNos(): Map<string, string> {
  const byId = new Map<string, string>();
  for (const d of parsedList("documents")) {
    if (isObj(d) && typeof d.id === "string" && typeof d.formatNo === "string") byId.set(d.id, d.formatNo);
  }
  return byId;
}

/** Whether a line of the records or the deletions log is the person's to hold (backend/accessLevels.ts AccessView.holds): a document at Read or more. */
function lineVisibility(): (line: unknown) => boolean {
  if (viewer) {
    return (line) => {
      const id = isObj(line) ? line.documentId : undefined;
      return typeof id !== "string" || !id || documentLevel(id) !== "none";
    };
  }
  const scope = departments;
  if (!scope) return () => true;
  const formatNos = storedFormatNos();
  return (line) => {
    const id = isObj(line) ? line.documentId : undefined;
    if (typeof id !== "string" || !id) return true;
    const code = departmentOfDocument(id, formatNos.get(id));
    return code === null || scope.includes(code);
  };
}

/** HR Master Data is held with Human Resources: a person who sees that module (backend/accessLevels.ts holdsHrMaster), or the department as before. */
const mayHoldHrMaster = (): boolean => {
  if (viewer) {
    const seen = departmentScope();
    return seen === null || seen.includes("HR");
  }
  return !departments || departments.includes("HR");
};

export function load(input: LoadInput): LoadAnswer {
  const started = Date.now();
  const missing: string[] = [];
  for (const key of ITEM_KEYS) {
    const given = input.items[key];
    if (given === null || given === undefined) {
      held.delete(key);
      continue;
    }
    if (typeof given.value === "string") held.set(key, { seq: given.seq, version: given.version, value: given.value });
    else if (held.get(key)?.seq !== given.seq) missing.push(key);
  }
  if (missing.length > 0) return { reloaded: false, ms: 0, records: 0, missing };
  if (input.key === viewKey && !dirty) return { reloaded: false, ms: Date.now() - started, records: storedIds.size };

  departments = input.departments && input.departments.length > 0 ? input.departments.map((c) => c.trim().toUpperCase()).filter(Boolean) : null;
  const who = input.account;
  viewer = who && typeof who.email === "string" ? { email: who.email.trim().toLowerCase(), role: who.role || "staff", departments: Array.isArray(who.departments) ? who.departments : [] } : null;

  // THE WORKING COPY, as the server would hand it to this person's browser. By the access levels: the catalogue the
  // rules read is the one the app's start-up makes (the issued definitions and the stored extras), so it is laid
  // first, the person and the rules set on it, and only then the records and the deletions log kept to what the
  // person sees. By departments (a host before version 4): as before.
  localStorage.clear();
  for (const key of ITEM_KEYS) {
    const value = held.get(key)?.value ?? null;
    if (value === null) continue;
    if (!viewer && (key === "records" || key === "deletions") && departments) continue;
    localStorage.setItem(NAMESPACE + key, value);
  }
  if (viewer) {
    ensureDocumentsSeeded();
    setAccessScope(viewer, readJSON<unknown>("access", null));
  } else setDepartmentScope(departments);
  const visible = lineVisibility();
  for (const key of ["records", "deletions"] as const) {
    const h = held.get(key);
    if (!h || h.value === null) continue;
    const all = parsedList(key);
    const mine = all.filter(visible);
    if (mine.length !== all.length) localStorage.setItem(NAMESPACE + key, JSON.stringify(mine));
    else localStorage.setItem(NAMESPACE + key, h.value);
  }
  if (!mayHoldHrMaster()) localStorage.removeItem(NAMESPACE + "hrMasterData");
  announceLoad();
  // The product has no Demo Mode (engine/features.ts): every record here is a Live one.
  setFeatures({ demoMode: false, signup: false, assistant: false });

  storedIds = new Set(recordRepository.getAll().map((r) => r.id));
  storedDeletionIds = new Set(readJSON<DeletionEntry[]>("deletions", []).map((d) => d.id));

  // THE APP'S START-UP (data/bootstrap.ts), in memory: the issued definitions, the
  // master data's seeded rows, HR Master Data (Human Resources only, as the server
  // allows), the historical records, and this month's registers — so "what is due
  // today" is what a browser opened now would say. None of it is stored from
  // here: a record only the start-up made is stored when a change is made to it.
  ensureDocumentsSeeded();
  ensureMasterSeeded();
  if (mayHoldHrMaster()) ensureHrMasterSeeded();
  ensureRecordsSeeded();
  ensureNearTermRecordsGenerated(false);
  drainActivity();

  viewKey = input.key;
  dirty = false;
  return { reloaded: true, ms: Date.now() - started, records: storedIds.size };
}

// ---------------------------------------------------------------------------
// running one request

/** The person the request is made for, and the server it came through. */
interface Who {
  userId: string;
  userName: string;
  client: string;
  /** The account's email and role, for its access level (engine/accessRules.ts). */
  email: string;
  role: string;
  /** The language a refusal is said in (the phone's X-Language): English, Hindi or Gujarati. */
  lang: AccessLanguage;
}

const CHANGE_OPS = new Set(["open", "change", "action", "photo", "sampleFill", "prepare"]);

export async function run(op: string, args: Obj): Promise<Outcome> {
  if (viewKey === null) throw new Error("nothing is loaded");
  const lang = str(args.lang);
  const who: Who = {
    userId: str(args.userId),
    userName: str(args.userName) || "User",
    client: str(args.client) || "DCRS API",
    email: str(args.email),
    role: str(args.role) || "staff",
    lang: lang === "hi" || lang === "gu" ? lang : "en",
  };
  // THIS REQUEST'S PERSON. The super admin's load is shared with the server's own jobs (both see everything): the
  // levels asked below are this person's own.
  if (viewer && who.email && who.email.toLowerCase() !== viewer.email) {
    viewer = { email: who.email.toLowerCase(), role: who.role, departments: Array.isArray(args.departments) ? (args.departments as unknown[]).map((d) => str(d)).filter(Boolean) : [] };
    setAccessScope(viewer);
  }
  // A DRY RUN (§113) is a read: the change is worked out and nothing is written, so nothing is laid over the records.
  const changes = CHANGE_OPS.has(op) && !(op === "change" && args.dryRun === true);
  if (changes) {
    dirty = true;
    touched = new Set();
    removed = new Set();
    drainActivity();
  }
  try {
    const outcome = await runOp(op, args, who);
    if (!changes) return outcome;
    const activity = drainActivity().map((line) => throughLine(line, who.client));
    const write = writePlan(who.client, op === "prepare");
    return { ...outcome, activity: [...outcome.activity, ...activity], ...(write ? { write } : {}) };
  } finally {
    if (changes) {
      touched = new Set();
      removed = new Set();
    }
  }
}

function runOp(op: string, args: Obj, who: Who): Outcome | Promise<Outcome> {
  switch (op) {
    case "documents":
      return documentsOp(args);
    case "document":
      return documentOp(args);
    case "today":
      return todayOp(who);
    case "records":
      return recordsOp(args);
    case "search":
      return searchOp(args, who);
    case "record":
      return recordOp(args);
    case "recordBrief":
      return recordBriefOp(args);
    case "figures":
      return figuresOp(args);
    case "people":
      return peopleOp(args);
    case "equipment":
      return equipmentOp(args);
    case "insights":
      return insightsOp(args);
    case "open":
      return openOp(args, who);
    case "change":
      return changeOp(args, who);
    case "action":
      return actionOp(args, who);
    case "photo":
      return photoOp(args, who);
    case "sampleFill":
      return sampleFillOp(args, who);
    case "prepare":
      return prepareOp();
    case "scores":
      return scoresOp(args);
    case "notifications":
      return notificationsOp(args);
    default:
      return refuse(400, "bad-request", `There is no such thing to do as "${op}".`);
  }
}

const done = (body: unknown, status = 200): Outcome => ({ ok: true, status, body, activity: [] });
const refuse = (status: number, code: string, error: string, extra?: Obj): Outcome => ({ ok: false, status, code, error, ...(extra ? { extra } : {}), activity: [] });

/** How a document is called in a sentence: its format number and name, or its name while the number is to be confirmed. */
function calledBy(documentId: string): string {
  const doc = documentRepository.getByIdUnscoped(documentId);
  if (!doc) return documentId;
  return doc.formatNo && !doc.formatNo.toUpperCase().startsWith("TO BE") ? `${doc.formatNo} ${doc.name}` : doc.name;
}

/**
 * THE PERSON'S LEVEL ON THE DOCUMENT, ASKED BEFORE A CHANGE (REQUIREMENTS §96): null when the step is allowed, else the
 * refusal — 403 "access-level", the website's own sentence in the person's language (engine/accessWords.ts), and the
 * level they have and the one the step needs. On the old, department-only path there are no levels to ask.
 */
function levelRefusal(documentId: string, action: DocumentAction, who: Who, recordId?: string): Outcome | null {
  if (!viewer || mayDo(documentId, action)) return null;
  const level = documentLevel(documentId);
  const needed = levelNeeded(action);
  return refuse(403, "access-level", refusalSentence(who.lang, calledBy(documentId), level, needed, action), {
    level,
    needed,
    action,
    documentId,
    ...(recordId ? { recordId } : {}),
  });
}

/** A document the person does not see at all, in the website's words, with the module it is kept in. */
function notOpenWords(documentId: string, lang: AccessLanguage = "en"): string {
  const code = departmentOfDocument(documentId, documentRepository.getByIdUnscoped(documentId)?.formatNo);
  return refusalSentence(lang, `${calledBy(documentId)}${code ? ` (${departmentName(code)})` : ""}`, "none", "read", "view");
}

// ---------------------------------------------------------------------------
// what was changed, and how it is stored

let touched = new Set<string>();
let removed = new Set<string>();

/** "Through Mitra mobile app: …" — the words DCRS's audit trail gives a change made through another app (backend/findingsCore.ts throughNote). */
const through = (client: string, words: string): string => `Through ${client}: ${words}`;
const saidThrough = (client: string, words: string | undefined): boolean => !!words && words.startsWith(`Through ${client}`);

/** What each history entry says when the engine gave it no note of its own — the activity log's words (engine/recordHistory.ts). */
const ENTRY_WORDS: Record<string, string> = {
  prepared: "prepared",
  edited: "edited",
  "assistant-edit": "edited through Mitra",
  imported: "changed from an uploaded file",
  submitted: "submitted for verification",
  verified: "verified",
  rejected: "sent back",
  resumed: "resumed",
  reopened: "reopened for correction",
  "correction-cancelled": "correction cancelled",
};

function throughLine(line: ActivityEvent, client: string): ActivityLine {
  const detail = line.detail ?? "";
  const words = line.action.replace(/^Record /, "");
  return {
    action: line.action,
    target: line.target ?? "",
    detail: saidThrough(client, detail) ? detail : through(client, detail || words.charAt(0).toLowerCase() + words.slice(1)),
    documentId: line.documentId ?? "",
  };
}

/** The change as the host stores it: the touched records laid over EVERY record as stored, and the new deletions-log lines. */
function writePlan(client: string, withLiveStart = false): WritePlan | undefined {
  const upserts = new Map<string, RecordInstance>();
  for (const id of touched) {
    const r = recordRepository.getById(id);
    if (r) upserts.set(id, r);
  }
  const gone = new Set([...removed].filter((id) => storedIds.has(id) && !upserts.has(id)));
  const plan: WritePlan = {};
  if (upserts.size > 0 || gone.size > 0) {
    const next: unknown[] = [];
    for (const line of parsedList("records")) {
      const id = isObj(line) && typeof line.id === "string" ? line.id : null;
      if (id && gone.has(id)) continue;
      const mine = id ? upserts.get(id) : undefined;
      next.push(mine ?? line);
      if (id) upserts.delete(id);
    }
    for (const r of upserts.values()) next.push(r);
    plan.records = { value: JSON.stringify(next), baseVersion: held.get("records")?.version ?? 0 };
  }
  const added = readJSON<DeletionEntry[]>("deletions", []).filter((d) => !storedDeletionIds.has(d.id));
  if (added.length > 0) plan.deletionsAdded = added.map((d) => (saidThrough(client, d.reason) ? d : { ...d, reason: through(client, d.reason || "no reason given") }));
  // The go-live day the record generator set, when none was stored: without it the next day's run would take that day
  // as the go-live, and the records made today would read as leftovers from before it.
  if (withLiveStart && !held.has("live-start")) {
    const value = localStorage.getItem(NAMESPACE + "live-start");
    if (value) plan.liveStart = { value };
  }
  return plan.records || plan.deletionsAdded || plan.liveStart ? plan : undefined;
}

// SAID ONCE, AND KEPT APART. Two edits by one person within a quarter of an hour
// are folded into one history entry (engine/recordHistory.ts appendHistory) —
// right for a person typing, whose autosave would otherwise bury the history;
// wrong for changes made through another app, each of which must keep its own
// "Through …" note, as a CAPA finding closed through the API does
// (backend/findingsCore.ts). So a change through the app is saved with a mark
// at the end of the history that nothing can fold into, and the mark is taken
// out again at once: the entry, and its line in the activity log, are the
// engine's own.
const MARK_ID = "hist-engine-host-mark";

function savedApart(base: RecordInstance, save: (record: RecordInstance) => RecordInstance): RecordInstance {
  const mark: HistoryEntry = { id: MARK_ID, at: base.updatedAt ?? "", by: "", action: "prepared" };
  const saved = save({ ...base, history: [...(base.history ?? []), mark] });
  return recordRepository.upsert({ ...saved, history: (saved.history ?? []).filter((h) => h.id !== MARK_ID) });
}

/** Every entry a step added to a record's history says which app it came through, as the change's own note or its action. */
function markThrough(recordId: string, before: RecordInstance, client: string): HistoryEntry[] {
  const now = recordRepository.getById(recordId);
  if (!now) return [];
  const had = new Set((before.history ?? []).map((h) => h.id));
  const fresh = (now.history ?? []).filter((h) => !had.has(h.id));
  if (fresh.length === 0) return [];
  if (fresh.every((h) => saidThrough(client, h.note))) return fresh;
  const history = (now.history ?? []).map((h) => (had.has(h.id) || saidThrough(client, h.note) ? h : { ...h, note: through(client, h.note || ENTRY_WORDS[h.action] || h.action) }));
  const updated = recordRepository.upsert({ ...now, history });
  return (updated.history ?? []).filter((h) => !had.has(h.id));
}

// ---------------------------------------------------------------------------
// documents

const REFERENCE_KINDS = new Set(["chemical-master", "licence", "compliance-statement"]);
const isReference = (doc: DocumentDefinition): boolean => !!doc.isReferenceOnly || REFERENCE_KINDS.has(doc.kind);

function departmentOf(doc: Pick<DocumentDefinition, "id" | "formatNo">): { code: string; name: string } | null {
  const code = departmentOfDocument(doc.id, doc.formatNo);
  return code ? { code, name: departmentName(code) } : null;
}

function brief(doc: DocumentDefinition): Obj {
  return {
    id: doc.id,
    formatNo: doc.formatNo,
    name: doc.name,
    module: doc.module,
    section: doc.section ?? null,
    kind: doc.kind,
    schedule: { frequency: doc.frequency, rule: isReference(doc) ? "Reference only — no due dates" : scheduleLabel(doc) },
    department: departmentOf(doc),
    revisionNo: doc.revisionNo,
    referenceOnly: isReference(doc),
    route: documentOpenRoute(doc),
  };
}

/**
 * A REFERENCE DOCUMENT AS ISSUED, TO READ (REQUIREMENTS §111): F/QC-09 and F/QC-38, the Statements of Compliance,
 * hold no records — they are read, as their page in DCRS shows them (corrected where somebody corrected a word). The
 * phone is given their words, so that asked to open one Mitra shows it rather than saying it cannot. The other
 * reference documents (the Chemical Master, the licence) say where they are read.
 */
function issuedOf(doc: DocumentDefinition): Obj | null {
  if (!isReference(doc)) return null;
  const route = documentOpenRoute(doc);
  const statement = doc.kind === "compliance-statement" ? complianceStatement(doc.id) : undefined;
  if (!statement) return { title: doc.name, text: null, route, note: `${calledBy(doc.id)} is kept as issued; it is read on its own page in DCRS.` };
  const validUntil = complianceValidUntil(statement);
  const lines = [
    statement.headerTitle,
    ...statement.sections.flatMap((section) => [`${section.label.replace(/:\s*$/, "")}:`, ...section.lines.map((l) => `  ${l}`)]),
    "",
    ...statement.declarations,
    "",
    `${statement.signedBy}, ${statement.signedTitle}`,
    `Date of publication: ${formatDisplayDate(statement.signedOn)}${validUntil ? `, valid until ${formatDisplayDate(validUntil)}` : ""}`,
    statement.footerRef,
  ];
  return {
    title: statement.headerTitle,
    formatRef: statement.footerRef,
    sections: statement.sections.map((section) => ({ label: section.label, lines: section.lines })),
    declarations: statement.declarations,
    signedBy: statement.signedBy,
    signedTitle: statement.signedTitle,
    publishedOn: statement.signedOn,
    validUntil: validUntil || null,
    text: lines.join("\n"),
    route,
  };
}

/** Where a page of a list starts (REQUIREMENTS §113, the phone with many documents): 0 unless the caller asked further on. */
const offsetOf = (value: unknown): number => Math.max(0, Math.floor(Number(value) || 0));

/** One page of a list: the items from `offset`, at most `limit`, and whether more follow. */
function paged<T>(all: T[], offset: number, limit: number): { items: T[]; page: { total: number; offset: number; limit: number; more: boolean } } {
  const items = all.slice(offset, offset + limit);
  return { items, page: { total: all.length, offset, limit, more: offset + items.length < all.length } };
}

function documentsOp(args: Obj): Outcome {
  const q = str(args.q);
  const limit = Math.max(1, Math.min(200, Number(args.limit) || 50));
  const offset = offsetOf(args.offset);
  if (!q) {
    // THE DEVELOPER KIT (REQUIREMENTS §499): one department's documents when asked by department.
    const code = str(args.department).trim().toUpperCase();
    const every = documentRepository.getAll();
    const all = paged(code ? every.filter((d) => departmentOf(d)?.code === code) : every, offset, limit);
    return done({ query: "", documents: all.items.map(brief), ...all.page, kept: [], notInDcrs: [] });
  }
  const found = findDocuments(q);
  const yours: DocumentDefinition[] = [];
  const add = (d: DocumentDefinition | undefined) => {
    if (d && !yours.some((x) => x.id === d.id)) yours.push(d);
  };
  for (const f of found) if (f.kind === "yours") add(f.doc);
  // The words people use for a document (engine/assistantLocal.ts DOC_KEYWORDS), as Mitra's find_documents reads them.
  for (const id of matchDocuments(q.toLowerCase())) add(documentRepository.getById(id));
  const kept = found.flatMap((f) =>
    f.kind === "kept" ? [{ id: f.doc.id, formatNo: f.doc.formatNo, name: f.doc.name, module: f.doc.module, department: f.department, note: keptByLabel(f.department) }] : []
  );
  const notInDcrs = found.flatMap((f) => (f.kind === "master" ? [{ formatNo: f.format.formatNo, name: f.format.name, department: f.format.departmentName, note: NOT_IN_DCRS_YET }] : []));
  const mine = paged(yours, offset, limit);
  return done({ query: q, documents: mine.items.map(brief), ...mine.page, kept, notInDcrs });
}

/** A document the person may open, named by its id, its format number or its words — or the refusal. */
function documentNamed(said: string): { doc: DocumentDefinition } | { refusal: Outcome } {
  const s = said.trim();
  if (!s) return { refusal: refuse(400, "bad-request", "Say which document: its id or its format number (GET /api/v1/documents?q=… finds it).") };
  // An id or a format number is that document, or another department's — never a
  // guess at a different one. Words name a document only when exactly one of the
  // person's answers them: by the Search rule (engine/documentFinder.ts, every
  // word), else by the words people use for it (DOC_KEYWORDS, as Mitra reads them).
  const exact = documentRepository.getByIdUnscoped(s);
  const byNumber = exact ? [] : documentsByFormatNumberUnscoped(s);
  // A NUMBER TWO PAPERS CARRY names one of them only when it is written as that paper prints it (REQUIREMENTS §111):
  // "F-QC-30" is the viscosity record, "F/QC/30" the minutes of meetings; "F QC 30" could be either, and the person is
  // asked which — never handed the first in the catalogue. Mitra's find_documents reads a number the same way.
  const visibleByNumber = byNumber.filter((d) => isDocumentIdVisible(d.id, d.formatNo));
  if (visibleByNumber.length > 1) {
    const asPrinted = visibleByNumber.filter((d) => d.formatNo.trim().toLowerCase() === s.toLowerCase());
    if (asPrinted.length !== 1) {
      return {
        refusal: refuse(400, "ambiguous", `${visibleByNumber.length} documents carry the number "${s.slice(0, 40)}" — say which one, by its id or its number exactly as its paper prints it.`, {
          candidates: visibleByNumber.slice(0, 12).map((d) => ({ id: d.id, formatNo: d.formatNo, name: d.name })),
        }),
      };
    }
    return { doc: asPrinted[0] };
  }
  let doc = exact ? (isDocumentIdVisible(exact.id, exact.formatNo) ? exact : undefined) : visibleByNumber[0];
  let other = exact ?? byNumber[0];
  if (!doc && !other) {
    const found = findDocuments(s);
    const yours = found.flatMap((f) => (f.kind === "yours" ? [f.doc] : []));
    const aliases = matchDocuments(s.toLowerCase())
      .map((id) => documentRepository.getById(id))
      .filter((d): d is DocumentDefinition => !!d);
    doc = yours.length === 1 ? yours[0] : aliases.length === 1 ? aliases[0] : undefined;
    if (!doc && (yours.length > 1 || aliases.length > 1)) {
      const several = yours.length > 1 ? yours : aliases;
      return {
        refusal: refuse(400, "ambiguous", `Several documents answer "${s.slice(0, 80)}" — say which one, by its id or its format number.`, {
          candidates: several.slice(0, 12).map((d) => ({ id: d.id, formatNo: d.formatNo, name: d.name })),
        }),
      };
    }
    const kept = found.flatMap((f) => (f.kind === "kept" ? [f.doc] : []));
    if (!doc && kept.length === 1) other = kept[0];
  }
  if (doc) return { doc };
  if (other) {
    return {
      refusal: refuse(403, "not-your-department", notOpenWords(other.id), {
        document: { id: other.id, formatNo: other.formatNo, name: other.name },
      }),
    };
  }
  const listed = findDocuments(s).find((f) => f.kind === "master");
  if (listed && listed.kind === "master") {
    return { refusal: refuse(404, "not-in-dcrs", `${listed.format.formatNo} ${listed.format.name} is on the Master List of Formats (F/SYS/02), but it is not in DCRS yet.`) };
  }
  return { refusal: refuse(404, "not-found", `No document matches "${s.slice(0, 80)}". Find it with GET /api/v1/documents?q=… first.`) };
}

const fieldOf = (f: LogHeaderField | LogColumn): Obj => {
  const c = f as LogColumn;
  // A box the paper prints its value in (REQUIREMENTS §111) is printed, with that value: the phone asks nothing for it.
  const printedBox = typeof (f as LogHeaderField).printed === "string" ? (f as LogHeaderField).printed : undefined;
  return {
    key: f.key,
    label: f.label,
    type: f.type,
    ...(f.options?.length ? { options: f.options } : {}),
    ...(f.required ? { required: true } : {}),
    ...(c.unit ? { unit: c.unit } : {}),
    ...(c.group ? { group: c.group } : {}),
    ...(c.fixed || printedBox !== undefined ? { printed: true } : {}),
    ...(printedBox !== undefined ? { value: printedBox } : {}),
    ...(f.computed ? { computed: true } : {}),
    // Drawn on the entry's second line, under this column (F/QC/12's Deviation %, §111): the same line's key.
    ...(c.beneath ? { beneath: c.beneath } : {}),
    ...(c.linkedFrom ? { readFrom: c.linkedFrom } : {}),
    ...(typeof c.min === "number" ? { min: c.min } : {}),
    ...(typeof c.max === "number" ? { max: c.max } : {}),
    // The paper's own words (§111): the heading it prints ("" for none) and the lines it prints above a box's group.
    ...(f.printedLabel !== undefined ? { printedLabel: f.printedLabel } : {}),
    ...((f as LogHeaderField).printedAbove?.length ? { printedAbove: (f as LogHeaderField).printedAbove } : {}),
    // The table of boxes the paper prints from this box on (a certificate's LABEL STOCK): its headings.
    ...((f as LogHeaderField).boxTable ? { boxTable: (f as LogHeaderField).boxTable } : {}),
    // The paper's own marks (§111, part 4): the words it prints for each choice across the line (the record still
    // holds the option), the words under the box, the sentence the value is written inside.
    ...((f as LogHeaderField).choicesAcross?.length ? { choicesAcross: (f as LogHeaderField).choicesAcross } : {}),
    ...((f as LogHeaderField).printedBelow ? { printedBelow: (f as LogHeaderField).printedBelow } : {}),
    ...((f as LogHeaderField).inSentence ? { inSentence: (f as LogHeaderField).inSentence } : {}),
    // Printed on the grid's top line (F/QC/25's OID :- and Job Code:): still a box above the lines a patch names.
    ...((f as LogHeaderField).inGridHead ? { inGridHead: true } : {}),
    // From the review of 13-Oct-2026 (§111): a box drawn as the paper's heading, still written by the person; a cell
    // the paper merges down its lines, written once on the run's first line ("by": the column whose words make a run;
    // none: every line); a group heading over this column alone.
    ...((f as LogHeaderField).asHeading ? { asHeading: true } : {}),
    ...(c.merged ? { merged: c.merged.by ? { by: c.merged.by } : {} } : {}),
    ...(c.groupApart ? { groupApart: true } : {}),
  };
};

function typeOfValue(key: string, value: unknown): string {
  if (typeof value === "boolean") return "yesno";
  if (typeof value === "number") return "number";
  if (Array.isArray(value)) return "list";
  if (isObj(value)) return "group";
  if (/date/i.test(key)) return "date";
  if (/^time|Time/.test(key)) return "time";
  return value === null ? "number or blank" : "text";
}

/**
 * THE LISTS OF THE FORM, AND WHAT EACH ALLOWS (REQUIREMENTS §113): one entry per list from the engine's own registry
 * (engine/recordLines.ts) — whether lines may be added and removed (and why not, in words), how many it keeps, the key
 * that names a line on the paper, the boxes of a new line — and, with a record, each line as it stands: its place
 * (`row`), its `id` where its lines carry one, its printed name and its words. So the phone aims a change by id,
 * never by a position that moved.
 */
function listsOf(doc: DocumentDefinition, record?: RecordInstance): Obj[] {
  const data = record && isObj(record.data) ? record.data : undefined;
  return lineRulesFor(doc.kind, doc.id, record).map((rule) => {
    const list = data && Array.isArray(data[rule.key]) ? (data[rule.key] as unknown[]) : undefined;
    const lines = list?.map((line, i) => {
      const named = rule.nameKey && isObj(line) ? line[rule.nameKey] : undefined;
      return {
        row: i + 1,
        ...(isObj(line) && typeof line.id === "string" ? { id: line.id } : {}),
        ...(rule.nameKey && named !== undefined && named !== null && named !== "" ? { [rule.nameKey]: named } : {}),
        words: lineValuesWords(doc.kind, doc.id, rule.key, line, record),
      };
    });
    return {
      key: rule.key,
      label: humanKey(rule.key),
      noun: rule.noun,
      canAdd: rule.canAdd,
      canRemove: rule.canRemove,
      ...(rule.whyFixed ? { whyFixed: rule.whyFixed } : {}),
      minLines: rule.minLines,
      maxAddAtOnce: rule.maxAddAtOnce,
      ...(rule.nameKey ? { nameKey: rule.nameKey } : {}),
      ...(rule.numberKey ? { numberKey: rule.numberKey } : {}),
      ...(rule.scalar ? { scalar: true } : {}),
      ...(rule.within ? { within: rule.within } : {}),
      // The boxes of one line: a plain line of words is set as {"text": "…"}.
      item: isObj(rule.blank) ? Object.keys(rule.blank) : ["text"],
      writable: rule.writable,
      ...(lines ? { count: lines.length, lines } : {}),
    };
  });
}

/** What the form is made of, in the keys a patch names: a log sheet's boxes and columns, F/HR/17's check points, any other form's fields — and its lists (listsOf). */
function layoutOf(doc: DocumentDefinition, record?: RecordInstance): Obj {
  const lists = listsOf(doc, record);
  if (doc.kind === "log-sheet") {
    const l: LogSheetLayout | undefined = getLogSheetLayoutForRecord(doc.id, record);
    if (l) {
      const mode = l.rowMode;
      const rows = record && isObj(record.data) && Array.isArray((record.data as Obj).rows) ? ((record.data as Obj).rows as unknown[]).length : undefined;
      return {
        kind: "log-sheet",
        // The form numbers its own lines: no "Row N" of the reader's beside them (REQUIREMENTS §102).
        ...(numbersOwnLines(l) ? { ownLineNumbers: true } : {}),
        // The paper's own shape (REQUIREMENTS §111): the day in its Sr. No., an entry's second line, its text below the grid.
        ...(l.srNoShowsDate ? { srNoShowsDate: true } : {}),
        // "1.", "2." where the paper prints its numbers with a full stop (§111, part 4).
        ...(l.srNoFullStop ? { srNoFullStop: true } : {}),
        ...(l.secondLine ? { secondLine: l.secondLine } : {}),
        ...(l.notesBelow?.length ? { notesBelow: l.notesBelow } : {}),
        ...(l.notesAtFoot?.length ? { notesAtFoot: l.notesAtFoot } : {}),
        // The grid printed across (a certificate's PRINTING): the lines are still the rows a patch names.
        ...(l.gridAcross ? { gridAcross: true } : {}),
        // One answer across the paper's columns (F/QC/25, §111 part 4): which column each printed line is written in.
        ...(l.answerAcross ? { answerAcross: l.answerAcross } : {}),
        // The paper's small tables (F-QC-14, the review of 13-Oct-2026): the lines are still the rows a patch names.
        ...(l.panels ? { panels: { lines: l.panels.lines, perRow: l.panels.perRow } } : {}),
        // The lines printed with the format number (F/QC/20's issue and review dates): printed, nothing to write.
        ...(l.printedWithNumber?.length ? { printedWithNumber: l.printedWithNumber } : {}),
        // Part 6: F/QC/11's Pass/Fail and Sign. one cell a plate, and F/QC/18's line continuing DRYING TEST (no number of
        // its own) — the lines are still the rows a patch names, each by its index.
        ...(l.groupCellLines?.length ? { groupCellLines: l.groupCellLines } : {}),
        ...(l.continuationLines?.length ? { continuationLines: l.continuationLines } : {}),
        header: l.headerFields.map(fieldOf),
        footer: (l.footerFields ?? []).map(fieldOf),
        columns: l.columns.map(fieldOf),
        rows: {
          mode: mode.kind,
          ...(mode.kind === "timeSlots" ? { slotKey: mode.slotKey, slots: mode.slots } : {}),
          ...(mode.kind === "fixedRows" ? { fixed: mode.rows.length } : {}),
          ...(rows !== undefined ? { count: rows } : {}),
        },
        lists,
      };
    }
  }
  const master: MasterData = masterRepository.get();
  if (doc.kind === "daily-pest-monitoring") {
    return {
      kind: doc.kind,
      checkpoints: master.checkpoints.map((c) => ({ number: Number(c.no), question: c.text, answer: c.responseType, ...(c.notePrompt ? { noteAsks: c.notePrompt } : {}), ...(c.flagWhen ? { findingWhen: c.flagWhen } : {}) })),
      fields: [
        { key: "checker", label: "Checker", type: "text" },
        { key: "timeOfChecking", label: "Time of checking", type: "time" },
        { key: "isHoliday", label: "Holiday", type: "yesno" },
      ],
      lists,
    };
  }
  const data = record?.data ?? createDefaultData(doc, todayISO(), master);
  if (!isObj(data)) return { kind: doc.kind, fields: [], lists };
  const fields: Obj[] = [];
  for (const [key, value] of Object.entries(data)) {
    const type = typeOfValue(key, value);
    const field: Obj = { key, label: humanKey(key), type };
    if (Array.isArray(value)) {
      const first = value.find(isObj);
      if (first) field.items = Object.keys(first).filter((k) => k !== "id");
      field.count = value.length;
    } else if (isObj(value)) field.parts = Object.keys(value);
    fields.push(field);
  }
  return { kind: doc.kind, fields, lists };
}

/** A whole list is never replaced through a patch (REQUIREMENTS §113): the sentence every patchShape ends with. */
export const WHOLE_LIST_KEPT = "A whole list is never replaced: a list sent whole sets the lines it names (by id, else by the paper's name, else by place) and keeps every other line; a line without an id is added where the list allows it.";

/** The four operations on a record's lines, in the very words Mitra's edit_open_record is given (engine/mitraTools.ts PATCH_SCHEMA). */
function patchOperations(): string {
  const ops = PATCH_SCHEMA.properties;
  return `${PATCH_SCHEMA.description} itemEdits — ${ops.itemEdits.description}. addItems — ${ops.addItems.description}. removeItems — ${ops.removeItems.description}. clearItems — ${ops.clearItems.description}.`;
}

/**
 * How a change to this kind of form is written (engine/recordPatch.ts applyAssistantPatch, Mitra's edit_open_record):
 * the form's own boxes, then the four operations on its lines verbatim, then that a whole list is never replaced.
 * `layout.lists` says which lists take which operations.
 */
function patchShape(doc: DocumentDefinition): string {
  const own = (() => {
    switch (doc.kind) {
      case "log-sheet":
        return 'A box: {"header": {"<box key>": value}}. The lines are "rows", matched by {"id": "row-…"}, {"row": 2} or {"<slot key>": "10:00"}. Printed and computed columns cannot be written.';
      case "daily-pest-monitoring":
        return 'Check points by number: {"checkpoints": {"1": "Yes", "4": 100, "8": {"value": "Yes", "note": "near the store"}, "3": null}} (null clears one), "checker": "Name", "timeOfChecking": "09:30". The lists are "rodentCatches" (trapBoxNo, location, count) and "summaryActions".';
      case "gap-inspection":
        return 'A field: {"inspectionDate": "YYYY-MM-DD"}. The list is "findings", matched by {"sNo": 1}; a new finding takes only what was said (findingOfInspection, …) and its number is given.';
      case "training-record":
        return 'A field: {"topic": "…"}. The lists are "attendees" (employeeName, department) and "topics" (a line of words, set as {"text": "…"}).';
      case "complaint-checklist":
        return 'A field: {"customerName": "…"}. One activity: {"itemEdits": [{"collection": "sections", "match": {"key": "A"}, …}]} — the checklist is answered one activity at a time, A1 to E32; its lines are printed.';
      default:
        return 'A field: {"<field key>": value}. The lists are the ones layout.lists names, each line matched by {"id": …}, {"row": n} or its name key.';
    }
  })();
  return `${own} ${patchOperations()} ${WHOLE_LIST_KEPT}`;
}

function documentOp(args: Obj): Outcome {
  const named = documentNamed(str(args.id));
  if ("refusal" in named) return named.refusal;
  const doc = named.doc;
  const master = masterRepository.get();
  const info = getDocumentInfo(doc, master);
  const today = todayISO();
  // The latest up to today: the calendar keeps the coming weeks' blank sheets too, which are not "latest".
  const records = isReference(doc)
    ? []
    : recordRepository.query({ documentId: doc.id, isDemo: false, toDate: today }).sort((a, b) => compareISO(b.dueDate, a.dueDate));
  const edit = formatEditFor(doc.id);
  return done({
    ...brief(doc),
    description: doc.description,
    revisionDate: doc.revisionDate,
    companyName: doc.companyName ?? null,
    sourceFile: doc.sourceFile,
    formatChangedInDcrs: !!edit,
    what: info.what,
    who: { label: info.whoLabel, people: info.who.map((e) => ({ name: e.name, role: e.role })) },
    when: info.when,
    how: info.how,
    layout: isReference(doc) ? null : layoutOf(doc),
    patchShape: isReference(doc) ? null : patchShape(doc),
    // A reference document's own words, to read (§111): nothing to fill, everything to show.
    issued: issuedOf(doc),
    records: {
      count: records.length,
      latest: records.slice(0, 5).map((r) => ({ recordId: storedIds.has(r.id) ? r.id : null, dueDate: r.dueDate, status: r.status, started: storedIds.has(r.id) })),
    },
  });
}

// ---------------------------------------------------------------------------
// today

function dayJson(d: DayInfo): Obj {
  return { date: d.date, weekday: d.weekday, kind: d.kind, closed: d.isHoliday, ...(d.name ? { name: d.name } : {}), label: d.label };
}

/** The access rules as stored (engine/accessRules.ts), over every document: what each account may do, and what it answers for. */
function accessNow(): Access {
  const docs = documentRepository.getAllUnscoped().map((d) => ({ id: d.id, formatNo: d.formatNo, department: departmentOfDocument(d.id, d.formatNo), reference: isReference(d) }));
  return buildAccess(docs, readJSON<unknown>("access", null));
}

// TODAY BY PERSON (REQUIREMENTS §96, §97). A person is given what they answer for and the records they may verify;
// an account nobody has described yet (it answers for nothing) keeps what it had: every document it may fill. The
// super admin is given everything, counted by module. Each item says its module, and whether this person may submit or
// verify it now, so the phone shows only the buttons the level allows.
function todayOp(who: Who): Outcome {
  const master = masterRepository.get();
  const today = todayISO();
  const docs = new Map(documentRepository.getRecordable().map((d) => [d.id, d] as const));
  const access = accessNow();
  const account: AccessAccount = { email: who.email, role: who.role, departments: departments ?? [] };
  const boss = access.isBoss(account);
  const answers = new Set(boss ? [] : access.answersFor(account));
  const mine = (documentId: string): boolean => boss || answers.has(documentId) || (answers.size === 0 && access.may(account, documentId, "fill"));
  const mayVerify = (documentId: string): boolean => access.may(account, documentId, "verify");
  const item = (x: { documentId: string; recordId: string; dueDate: string; route: string }, extra: Obj = {}): Obj => {
    const doc = docs.get(x.documentId);
    const stored = storedIds.has(x.recordId);
    const status = recordRepository.getById(x.recordId)?.status ?? null;
    return {
      documentId: x.documentId,
      formatNo: doc?.formatNo ?? "",
      document: doc?.name ?? x.documentId,
      module: departmentOfDocument(x.documentId, doc?.formatNo) ?? null,
      dueDate: x.dueDate,
      status,
      // A register the calendar has not stored yet: POST /api/v1/records {documentId, date} starts it.
      recordId: stored ? x.recordId : null,
      started: stored,
      ...(stored ? { route: x.route } : {}),
      canSubmit: (status === null || isEditableStatus(status)) && access.may(account, x.documentId, "submit"),
      canVerify: status !== null && VERIFIABLE.includes(status) && mayVerify(x.documentId),
      ...extra,
    };
  };
  const reminders = computeReminders(false).filter((r) => mine(r.documentId));
  const briefing = computeBriefing(who.userName);
  const brief = (b: BriefingItem): Obj => item(b, b.errors.length ? { problems: b.errors.slice(0, 5) } : {});
  const lists = {
    overdue: reminders.filter((r) => r.urgency === "overdue").map((r) => item(r)),
    due: reminders.filter((r) => r.urgency === "due").map((r) => item(r)),
    upcoming: reminders.filter((r) => r.urgency === "upcoming").map((r) => item(r)),
    readyToSubmit: briefing.ready.filter((b) => mine(b.documentId)).map(brief),
    needsInput: briefing.needsInput.filter((b) => mine(b.documentId)).map(brief),
    awaitingVerification: briefing.awaitingVerification.filter((b) => boss || mayVerify(b.documentId)).map(brief),
  };
  let byModule: Obj[] | undefined;
  if (boss) {
    const counts = new Map<string, Record<string, number>>();
    for (const [list, entries] of Object.entries(lists)) {
      for (const e of entries) {
        const module = typeof e.module === "string" ? e.module : "";
        let c = counts.get(module);
        if (!c) counts.set(module, (c = { overdue: 0, due: 0, upcoming: 0, readyToSubmit: 0, needsInput: 0, awaitingVerification: 0 }));
        c[list] += 1;
      }
    }
    byModule = [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([module, c]) => ({ module: module || null, ...c }));
  }
  return done({
    date: today,
    day: dayJson(dayInfo(today, master)),
    tomorrow: dayJson(dayInfo(addDays(today, 1), master)),
    weeklyOff: { day: WEEKDAY_LONG[weeklyOffDay(master)], next: nextWeeklyOff(addDays(today, 1), master) },
    nextHolidays: upcomingHolidays(today, master, 8, 150).map(dayJson),
    ...lists,
    ...(byModule ? { byModule } : {}),
    facts: buildAssistantContext(false, who.userName),
  });
}

// ---------------------------------------------------------------------------
// the server's own jobs (REQUIREMENTS §97): run as the system, over every department

const systemOnly = (): Outcome => refuse(403, "system-only", "This is the server's own job, run over every department.");
/** The server's own caller (backend/notificationJobs.ts SYSTEM_CALLER, as the super admin): every document, every department. */
const asTheSystem = (): boolean => (viewer ? viewer.role === "admin" : !departments);

/** F/HR/09's lines for its reminders: a new year's sheet nobody has opened yet is told of as it will be planned when it is (§289). */
function calendarLinesForNotice(r: RecordInstance, closed: (d: string) => boolean): Obj[] | undefined {
  const rows = (r.data as { rows?: Obj[] } | undefined)?.rows;
  const planned = (list: Obj[] | undefined) => (list ?? []).some((row) => Array.from({ length: 12 }, (_, i) => String(row[`m${i}Plan`] ?? "").trim()).some(Boolean));
  if (planned(rows)) return rows;
  const last = recordRepository
    .queryUnscoped({ documentId: TRAINING_CALENDAR_ID, isDemo: false })
    .filter((x) => x.dueDate < r.dueDate && planned((x.data as { rows?: Obj[] } | undefined)?.rows))
    .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1))[0];
  if (!last) return rows;
  return nextYearPlan((last.data as { rows: Obj[] }).rows, r.dueDate, closed).map((line, i) => ({ id: rows?.[i]?.id ?? `line-${i}`, ...line }));
}

// THE MORNING PREPARE (backend/notificationJobs.ts "morning-prepare"). What a browser does when it opens the app
// (data/bootstrap.ts, engine/assistantPrepare.ts), done on the server whether or not anybody opens it: the near-term
// sheets of every Live document made (at the load, engine/reminders.ts ensureNearTermRecordsGenerated), and every
// blank sheet due by today prepared by the ONE rule the browser runs (prepareDueRecords: the known parts only, never a
// reading; a sheet a person has started is never touched). Stored as a browser stores them: every Live record the
// start-up made that is not stored yet, and each one prepared. Run again, it finds them stored and prepares nothing.
function prepareOp(): Outcome {
  if (!asTheSystem()) return systemOnly();
  const today = todayISO();
  // F/HR/05 for Supervisor and above, on the day the owner assigned (§303): the new forms are stored by the loop below.
  runInductionRound(today);
  // Only F/QC/12 is filled with nobody at the screen; every other record when a person opens it (REQUIREMENTS §289).
  const prepared = prepareUnattended(today);
  const preparedIds = new Set(prepared.map((r) => r.id));
  let made = 0;
  for (const r of recordRepository.getAll()) {
    if (r.isDemo !== false || storedIds.has(r.id)) continue;
    touched.add(r.id);
    if (!preparedIds.has(r.id)) made += 1;
  }
  for (const r of prepared) touched.add(r.id);
  // The 38 filled F/HR/12 sheets the owner supplied (REQUIREMENTS §273), stored whether or not anybody opens the app.
  for (const r of hrFeedbackSheetsOnFile()) touched.add(r.id);
  // ...and Quality Control's filled papers (REQUIREMENTS §465).
  for (const r of qcPapersOnFile()) touched.add(r.id);
  const byModule = new Map<string, number>();
  for (const r of prepared) {
    const code = departmentOfDocument(r.documentId, documentRepository.getByIdUnscoped(r.documentId)?.formatNo) ?? "";
    byModule.set(code, (byModule.get(code) ?? 0) + 1);
  }
  return done({
    date: today,
    prepared: prepared.length,
    sheetsMade: made,
    modules: [...byModule.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([module, count]) => ({ module: module || null, count })),
    records: prepared.map((r) => ({ recordId: r.id, documentId: r.documentId, dueDate: r.dueDate, status: r.status })),
  });
}

// THE SCORES FOR ANOTHER SYSTEM (backend/scoresApi.ts, REQUIREMENTS §488): each person's score for a period, by the same
// call and the same inputs as the dashboard's list (components/common/TeamScoreCard.tsx periodScorecards), so the two
// always agree. Every account is scored, as there, so what two people share is shared as there; the super admins and the
// accounts switched off are then left out. No sign-in address, no document and no record leaves here.
function scoresOp(args: Obj): Outcome {
  if (!asTheSystem()) return systemOnly();
  const access = accessNow();
  const accounts = (Array.isArray(args.accounts) ? args.accounts.filter(isObj) : []).filter((a) => str(a.id));
  const departmentsOf = (a: Obj): string[] => (Array.isArray(a.departments) ? a.departments.map((d) => str(d)).filter(Boolean) : []);
  const people = accounts.map((a) => ({ id: str(a.id), name: str(a.name), email: str(a.email), role: str(a.role) || "staff", departments: departmentsOf(a) })) as Person[];
  const byId = new Map(accounts.map((a) => [str(a.id), a] as const));
  const today = todayISO();
  const asked: PeriodKey | PeriodRange = str(args.from) && str(args.to) ? { from: str(args.from), to: str(args.to) } : (str(args.period) as PeriodKey);
  const period = periodFor(asked, today);
  const cards = scorecards(recordRepository.query({ isDemo: false, fromDate: period.from, toDate: period.to }), documentRepository.getAll(), people, asked, today, {
    isClosedDay: closedDays(masterRepository.get()),
    countedFrom: settingsRepository.get().liveStartDate,
  });
  const scores = cards.byPerson.flatMap((p) => {
    const account = byId.get(p.person.id);
    const isSuperAdmin = p.person.role === "admin" || access.isBoss({ email: p.person.email ?? "", role: p.person.role, departments: p.person.departments });
    if (!account || account.active === false || isSuperAdmin) return [];
    const counted = p.answers && p.due > 0;
    return [
      {
        gp3No: str(account.gp3No) || null,
        name: p.person.name,
        departments: p.departments.map((code) => ({ code, name: departmentName(code) })),
        score: counted ? p.minus : null,
        scoreText: counted ? shownScore(p) : "—",
        due: p.due,
        done: p.due - p.overdue,
        onTime: p.onTime,
        late: p.late,
        neverDone: p.overdue,
        pending: p.pending,
      },
    ];
  });
  scores.sort((a, b) => Number(a.score === null) - Number(b.score === null) || (a.score ?? 0) - (b.score ?? 0) || a.name.localeCompare(b.name));
  return done({ today, period: { key: period.key, from: period.from, to: period.to }, people: scores });
}

// THE NOTIFICATION PLAN (backend/notificationJobs.ts "notify"): for every active account the server hands in, in one
// load, what it should be told now (engine/notificationPlan.ts), from the plant's records, the documents, the calendar
// and the access rules as stored. Read only: the server keeps the ledger.
/** The dates of a F/QC/12 sheet's lines whose filled readings wait for the person to confirm them, today or earlier. */
function scaleLinesToConfirm(r: RecordInstance, today: string): string[] {
  const rows = (r.data as { rows?: Obj[] } | undefined)?.rows;
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => row[READINGS_TO_CONFIRM] && str(row.date) && compareISO(str(row.date), today) <= 0).map((row) => str(row.date));
}

function notificationsOp(args: Obj): Outcome {
  if (!asTheSystem()) return systemOnly();
  const access = accessNow();
  const accounts = Array.isArray(args.accounts) ? args.accounts.filter(isObj) : [];
  const people: PlanPerson[] = accounts
    .filter((a) => a.active !== false && str(a.id))
    .map((a) => {
      const account: AccessAccount = { email: str(a.email), role: str(a.role) || "staff", departments: Array.isArray(a.departments) ? a.departments.map((d) => str(d)).filter(Boolean) : [] };
      const boss = access.isBoss(account);
      return { id: str(a.id), name: str(a.name), boss, answersFor: new Set(boss ? [] : access.answersFor(account)), mayVerify: (id: string) => access.may(account, id, "verify") };
    });
  const master = masterRepository.get();
  const today = todayISO();
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const docs = documentRepository.getRecordableUnscoped();
  const byId = new Map(docs.map((d) => [d.id, d] as const));
  const agreementOf = (data: unknown): Pick<PlanRecord, "agreement"> => {
    const header = (data as { header?: Record<string, unknown> } | undefined)?.header ?? {};
    const validUpto = String(header.agreementValidUpto ?? "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(validUpto) ? { agreement: { validUpto, supplier: String(header.supplierName ?? "").trim() } } : {};
  };
  const calibrationDueOf = (documentId: string, data: unknown): Pick<PlanRecord, "calibrationDue"> => {
    const header = (data as { header?: Record<string, unknown> } | undefined)?.header ?? {};
    const scale = documentId === "qc-ruler-verification-300" ? "300 mm" : "600 mm";
    const out: { date: string; what: string }[] = [];
    const ruler = String(header.calibrationDueDate ?? "").trim();
    const master = String(header.masterCalibrationDueDate ?? "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(ruler)) out.push({ date: ruler, what: `the ${scale} measuring scale (ruler)` });
    if (/^\d{4}-\d{2}-\d{2}$/.test(master)) out.push({ date: master, what: `the master measuring scale ${String(header.masterSerialNo ?? "").trim() || "(master)"}`.trim() });
    return out.length ? { calibrationDue: out } : {};
  };
  const records: PlanRecord[] = [];
  for (const r of recordRepository.getAll()) {
    const doc = byId.get(r.documentId);
    if (r.isDemo !== false || !doc) continue;
    // What still stops a submit, asked only of an open record whose day has come: the readings waiting.
    const open = r.status === "In Progress" && compareISO(r.dueDate, today) <= 0;
    records.push({
      id: r.id,
      documentId: r.documentId,
      dueDate: r.dueDate,
      status: r.status,
      stored: storedIds.has(r.id),
      prepared: !!r.prepared,
      problems: open ? entriesWaiting(doc, r).length : 0,
      submittedBy: r.submittedBy ?? null,
      rejectedBy: r.rejectedBy ?? null,
      rejectionReason: r.rejectionReason ?? null,
      rejections: (r.history ?? []).filter((h) => h.action === "rejected").length,
      // F/QC/12: the weeks whose filled readings wait to be confirmed (engine/nominalFill.ts), dated today or before.
      ...(r.documentId === "qc-weight-scale-calibration" ? { toConfirm: scaleLinesToConfirm(r, today) } : {}),
      // F/HR/09: the trainings the calendar plans, each with its day and whether its actual date is written (§164).
      ...(r.documentId === TRAINING_CALENDAR_ID ? { trainings: plannedTrainings(calendarLinesForNotice(r, (d) => isCompanyHoliday(d, master)), r.dueDate, today, (d) => isCompanyHoliday(d, master)) } : {}),
      // F/PUR/01: the service agreement / certificate's valid-upto date and the supplier, for the two months' warning (§192).
      ...(r.documentId === "pur-supplier-registration" ? agreementOf(r.data) : {}),
      // F/QC/17: the ruler's and the master scale's calibration due dates, for the day-before reminder (§249).
      ...(isRulerVerification(r.documentId) ? calibrationDueOf(r.documentId, r.data) : {}),
    });
  }
  const times = isObj(args.summaryTimes) && str(args.summaryTimes.morning) && str(args.summaryTimes.evening) ? { morning: str(args.summaryTimes.morning), evening: str(args.summaryTimes.evening) } : undefined;
  const items = planNotifications({
    today,
    time,
    documents: docs.map((d) => ({ id: d.id, formatNo: d.formatNo, name: d.name, module: departmentOfDocument(d.id, d.formatNo), schedule: d.schedule, reference: isReference(d) })),
    records,
    people,
    isClosedDay: (d) => isCompanyHoliday(d, master),
    countedFrom: settingsRepository.get().liveStartDate,
    ...(times ? { summaryTimes: times } : {}),
  });
  return done({ date: today, time, users: people.map((p) => p.id), items });
}

// ---------------------------------------------------------------------------
// records

const STATUSES: RecordStatus[] = ["Scheduled", "Due", "In Progress", "Submitted", "Pending Verification", "Verified", "Rejected"];
const VERIFIABLE: RecordStatus[] = ["Submitted", "Pending Verification"];

function dateArg(value: unknown, today: string): string | null | undefined {
  const s = str(value);
  if (!s) return undefined;
  return normDate(s, today);
}

function listItem(r: RecordInstance, doc: DocumentDefinition | undefined): Obj {
  const stored = storedIds.has(r.id);
  return {
    recordId: stored ? r.id : null,
    started: stored,
    documentId: r.documentId,
    formatNo: doc?.formatNo ?? "",
    document: doc?.name ?? r.documentId,
    dueDate: r.dueDate,
    status: r.status,
    ...(r.submittedBy ? { submittedBy: r.submittedBy } : {}),
    ...(r.verifiedBy ? { verifiedBy: r.verifiedBy } : {}),
    ...(stored ? { updatedAt: r.updatedAt, route: routeForRecord(doc, r.id) } : {}),
  };
}

/**
 * THE DEVELOPER KIT (REQUIREMENTS §499): a key reads one module whole. Given `department` (a code, QC, HR, ...), only the
 * records of that department's documents, by the same rule the server keeps browsers to (departmentOfDocument); left
 * out, every record the caller may see, as before.
 */
function departmentFilter(args: Obj): (r: { documentId: string }) => boolean {
  const code = str(args.department).trim().toUpperCase();
  if (!code) return () => true;
  return (r) => departmentOfDocument(r.documentId, documentRepository.getByIdUnscoped(r.documentId)?.formatNo) === code;
}

function recordsOp(args: Obj): Outcome {
  const today = todayISO();
  const said = str(args.documentId);
  let doc: DocumentDefinition | undefined;
  if (said) {
    const named = documentNamed(said);
    if ("refusal" in named) return named.refusal;
    doc = named.doc;
  }
  const toGiven = dateArg(args.to, today);
  const fromGiven = dateArg(args.from, today);
  if (toGiven === null || fromGiven === null) return refuse(400, "bad-date", "from and to must be dates written YYYY-MM-DD (or today, yesterday).");
  const to = toGiven ?? today;
  const from = fromGiven ?? addDays(to, -31);
  const [lo, hi] = compareISO(from, to) <= 0 ? [from, to] : [to, from];
  const wanted = str(args.status).toLowerCase().replace(/[\s_-]+/g, " ");
  const status = wanted ? STATUSES.find((s) => s.toLowerCase() === wanted) : undefined;
  if (wanted && !status) return refuse(400, "bad-request", `status must be one of: ${STATUSES.join(", ")}.`);
  const limit = Math.max(1, Math.min(200, Number(args.limit) || 50));
  const records = recordRepository
    .query({ ...(doc ? { documentId: doc.id } : {}), isDemo: false, fromDate: lo, toDate: hi })
    .filter((r) => !status || r.status === status)
    .filter(departmentFilter(args))
    .sort((a, b) => compareISO(b.dueDate, a.dueDate) || (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  const docs = new Map(documentRepository.getAll().map((d) => [d.id, d] as const));
  const page = paged(records, offsetOf(args.offset), limit);
  return done({
    ...(doc ? { document: brief(doc) } : {}),
    from: lo,
    to: hi,
    ...(status ? { status } : {}),
    ...page.page,
    records: page.items.map((r) => listItem(r, docs.get(r.documentId))),
  });
}

/** The longest a search waits for the index to be built, in slices, before answering with what there is. */
const INDEX_BUILD_MS = 30_000;

function searchOp(args: Obj, who: Who): Outcome {
  const q = str(args.q);
  if (!q) return refuse(400, "bad-request", "q is needed: the words to look for.");
  const today = todayISO();
  const limit = Math.max(1, Math.min(100, Number(args.limit) || 20));
  const offset = offsetOf(args.offset);
  const from = dateArg(args.from, today);
  const to = dateArg(args.to, today);
  if (from === null || to === null) return refuse(400, "bad-date", "from and to must be dates written YYYY-MM-DD.");
  let onlyDoc: DocumentDefinition | undefined;
  if (str(args.documentId)) {
    const named = documentNamed(str(args.documentId));
    if ("refusal" in named) return named.refusal;
    onlyDoc = named.doc;
  }
  const inRange = (r: { dueDate: string }): boolean => (!from || compareISO(r.dueDate, from) >= 0) && (!to || compareISO(r.dueDate, to) <= 0);
  const docs = new Map(documentRepository.getAll().map((d) => [d.id, d] as const));
  const reading = readSearchQuery(q);
  const docIds = onlyDoc ? [onlyDoc.id] : (reading.documentIds ?? undefined);
  if (reading.kind === "register" || !reading.words.trim()) {
    // Only a format number was given: that document's latest records (Mitra's search_records does the same).
    const ids = docIds ?? [];
    if (ids.length === 0) return refuse(400, "bad-request", "Name a document, or give words to look for.");
    const records = ids
      .flatMap((id) => recordRepository.query({ documentId: id, isDemo: false }))
      .filter(inRange)
      .filter(departmentFilter(args))
      .sort((a, b) => compareISO(b.dueDate, a.dueDate));
    const page = paged(records, offset, limit);
    return done({ query: q, kind: "register", ...page.page, hits: page.items.map((r) => listItem(r, docs.get(r.documentId))) });
  }
  // The index is built here and now, slice by slice, so nothing is ever answered from half of it.
  const opts = { isDemo: false, account: who.userId };
  const started = Date.now();
  let status = ensureRecordIndex(opts);
  while (!status.ready && Date.now() - started < INDEX_BUILD_MS) status = ensureRecordIndex(opts);
  const res = searchRecords(reading.words, { ...opts, limit: 500, documentIds: docIds });
  const inModule = departmentFilter(args);
  const hits = res.hits.filter(inRange).filter(inModule);
  const page = paged(hits, offset, limit);
  return done({
    query: q,
    kind: "words",
    ...page.page,
    // Asked by department (the Developer kit, §499): the count of that department's hits only, never the whole index's.
    total: from || to || str(args.department) ? hits.length : res.total,
    complete: res.complete,
    hits: page.items.map((h) => ({ ...listItem(recordRepository.getById(h.id) ?? (h as unknown as RecordInstance), docs.get(h.documentId)), snippet: snippetFor(h.cells, res.terms) })),
    ...(res.total === 0 ? { note: "Only what people wrote on records is searched; blank or prepared sheets are listed with GET /api/v1/records." } : {}),
  });
}

/** The record the person asked for, and its document — or the refusal DCRS's own page gives. */
function recordNamed(id: string): { record: RecordInstance; doc: DocumentDefinition } | { refusal: Outcome } {
  const wanted = id.trim();
  const record = wanted ? recordRepository.getById(wanted) : undefined;
  if (!record || !storedIds.has(record.id)) {
    // Not in this person's copy. Another department's, the server says whose (pages/RecordPage.tsx NotYourDepartment); otherwise there is none.
    const elsewhere = parsedList("records").find((r) => isObj(r) && r.id === wanted && r.isDemo === false) as Obj | undefined;
    if (elsewhere && typeof elsewhere.documentId === "string") {
      const docId = elsewhere.documentId;
      const other = documentRepository.getByIdUnscoped(docId);
      return {
        refusal: refuse(403, "not-your-department", notOpenWords(docId)),
      };
    }
    return { refusal: refuse(404, "not-found", `There is no record "${wanted.slice(0, 80)}" in DCRS.`) };
  }
  if (record.isDemo !== false) return { refusal: refuse(404, "not-found", `There is no record "${wanted.slice(0, 80)}" in DCRS.`) };
  const doc = documentRepository.getById(record.documentId);
  if (!doc) {
    const other = documentRepository.getByIdUnscoped(record.documentId);
    if (other && !isDocumentIdVisible(other.id, other.formatNo)) {
      return { refusal: refuse(403, "not-your-department", notOpenWords(other.id)) };
    }
    return { refusal: refuse(404, "not-found", "The document this record was made for is no longer in DCRS.") };
  }
  return { record, doc };
}

/**
 * Which of DCRS's pages this record opens on — and so which page's own commit saves a change to it: the engine's rule
 * (engine/recordTarget.ts pageOf), with the host's wider reading of a reference document (REFERENCE_KINDS: a chemical
 * master, a licence or a statement of compliance has no page to change on, flagged as issued or not).
 */
const pageOf = (doc: DocumentDefinition): PageKind | null => (isReference(doc) ? null : pageKindOf(doc));

const titleOf = recordCalled;

/** What can be done to it now, as the page's action bar offers it (components/records/RecordActionBar.tsx). */
function actionsFor(record: RecordInstance, page: PageKind): string[] {
  const out: string[] = [];
  if (isEditableStatus(record.status)) out.push("submit");
  if (VERIFIABLE.includes(record.status)) out.push("verify", "send_back");
  if (record.status === "Rejected") out.push("resume");
  if (isCorrectableStatus(record.status) && !(page === "record" && supersededRevisionOf(record))) out.push("reopen");
  if (record.correction) out.push("cancel_correction");
  out.push("delete");
  return out;
}

/**
 * WHAT THIS PERSON MAY DO TO IT NOW (REQUIREMENTS §96): the steps its state allows (actionsFor) that their level on
 * the document allows too (ACTION_NEEDS: Write to submit, verify, send back and resume; Edit to reopen, put back and
 * delete). The phone draws only these buttons. On the old, department-only path (nobody held to levels) every step.
 */
function allowedActions(record: RecordInstance, doc: DocumentDefinition, page: PageKind): string[] {
  return actionsFor(record, page).filter((a) => mayDo(doc.id, ACTION_NEEDS[a] ?? "correct"));
}

/** May the person write into it now: open for writing, and Write on the document (Edit while it is under correction). */
const writableNow = (record: RecordInstance, doc: DocumentDefinition): boolean => isEditableStatus(record.status) && mayDo(doc.id, record.correction ? "correct" : "fill");

/** F/MNT/03's Actual dates, read from each machine's F/MNT/02 as the sheet shows them — as Mitra's get_record gives them (engine/mitraTools.ts). */
function linkedActuals(record: RecordInstance): Obj | undefined {
  if (!schedulesLinked(record)) return undefined;
  const layout = getLogSheetLayoutForRecord(record.documentId, record);
  if (!layout?.columns.some((c) => c.linkedFrom)) return undefined;
  const rows = (record.data as LogSheetData | undefined)?.rows ?? [];
  const lines = pmActuals(rows, scheduleYear(record), currentPmIndex(record.isDemo));
  const actuals: string[] = [];
  lines.forEach((line, i) => {
    if (!isLinkedLine(line)) return;
    const months = line.months.map((cell, m) => (cell.length ? `${PM_MONTH_KEYS[m]} ${pmCellText(cell)}` : "")).filter(Boolean);
    if (months.length) actuals.push(`row ${i + 1} ${line.machine}: ${months.join(", ")}`);
  });
  return { note: "Actual dates are read from each machine's F/MNT/02 and are not stored on this sheet; * = that F/MNT/02 is not yet Verified.", actuals };
}

function historyJson(h: HistoryEntry): Obj {
  return {
    at: h.at,
    by: h.by,
    action: h.action,
    ...(h.note ? { note: h.note } : {}),
    ...(h.changes?.length ? { changes: h.changes.map((c) => ({ label: c.label, before: c.before, after: c.after })) } : {}),
    ...(h.moreChanges ? { moreChanges: h.moreChanges } : {}),
    ...(h.fromStatus ? { fromStatus: h.fromStatus } : {}),
  };
}

const HISTORY_SHOWN = 50;

function stripped(data: unknown): unknown {
  if (!isObj(data)) return data;
  const { _layout, _linked, ...rest } = data;
  void _layout;
  void _linked;
  return rest;
}

function recordJson(record: RecordInstance, doc: DocumentDefinition): Obj {
  const page = pageOf(doc) ?? "record";
  const layout = doc.kind === "log-sheet" ? getLogSheetLayoutForRecord(doc.id, record) : undefined;
  const cells = recordSearchText(record, doc, layout).cells;
  const history = historyOf(record);
  const linked = linkedActuals(record);
  // Each button and box at the person's own level (REQUIREMENTS §96), so the phone offers only what DCRS will do.
  const allowed = allowedActions(record, doc, page);
  const writable = writableNow(record, doc);
  return {
    recordId: record.id,
    documentId: doc.id,
    document: { id: doc.id, formatNo: doc.formatNo, name: doc.name, kind: doc.kind, module: doc.module, department: departmentOf(doc) },
    date: record.dueDate,
    status: record.status,
    editable: writable,
    canReopen: allowed.includes("reopen"),
    actions: allowed,
    canSubmit: isEditableStatus(record.status) && mayDo(doc.id, "submit"),
    canVerify: VERIFIABLE.includes(record.status) && mayDo(doc.id, "verify"),
    // What still stops a submit, by DCRS's own checks, while the person may write it; and how many entries wait before
    // it is ready for their OK (engine/knownParts.ts entriesWaiting: a sheet nothing is observed on is never ready).
    problems: writable ? validateForSubmit(doc, record).errors : [],
    waiting: writable ? entriesWaiting(doc, record).length : 0,
    ...(record.submittedBy ? { submittedBy: record.submittedBy, submittedAt: record.submittedAt ?? null } : {}),
    ...(record.verifiedBy ? { verifiedBy: record.verifiedBy, verifiedAt: record.verifiedAt ?? null } : {}),
    ...(record.status === "Rejected" ? { sentBackBy: record.rejectedBy ?? null, sentBackBecause: record.rejectionReason ?? null } : {}),
    correction: record.correction ? { reason: record.correction.reason, by: record.correction.by, at: record.correction.at, fromStatus: record.correction.fromStatus } : null,
    prepared: record.prepared ? { at: record.prepared.at, notes: record.prepared.notes, basedOn: record.prepared.basedOn } : null,
    ...(record.formatRevision ? { formatRevision: record.formatRevision } : {}),
    photos: photoListOf(record.data)?.key ?? null,
    layout: layoutOf(doc, record),
    patchShape: patchShape(doc),
    inWords: cells.map((c) => ({ ...(c.where ? { where: c.where } : {}), label: c.label, value: c.value })),
    data: stripped(record.data),
    ...(linked ? { linked } : {}),
    history: history.slice(-HISTORY_SHOWN).map(historyJson),
    historyTotal: history.length,
    route: routeForRecord(doc, record.id),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function recordOp(args: Obj): Outcome {
  const found = recordNamed(str(args.id));
  if ("refusal" in found) return found.refusal;
  return done(recordJson(found.record, found.doc));
}

/** Just what the PDF route needs: that the person may print it, and what to call the file. */
function recordBriefOp(args: Obj): Outcome {
  const found = recordNamed(str(args.id));
  if ("refusal" in found) return found.refusal;
  const { record, doc } = found;
  return done({ recordId: record.id, documentId: doc.id, kind: doc.kind, formatNo: doc.formatNo, name: doc.name, dueDate: record.dueDate, status: record.status, label: recordLabel(record) });
}

// ---------------------------------------------------------------------------
// history and people

/** How much of an evidence pack one answer carries: more than Mitra's 1,300 (the model's budget), less than the Insights page's. */
const EVIDENCE_CHARS = 4000;

function figuresOp(args: Obj): Outcome {
  const question = str(args.question);
  if (!question) return refuse(400, "bad-request", "question is needed: what is asked about the records' history.");
  const today = todayISO();
  const found = analyticIntent(question, today);
  if (!found) return refuse(400, "not-history", "That is not a question about history. Say what is asked and for which period, for example: which machine broke down most this year.");
  let intent: AnalyticIntent = found;
  const from = dateArg(args.from, today);
  const to = dateArg(args.to, today);
  if (from === null || to === null) return refuse(400, "bad-date", "from and to must be dates written YYYY-MM-DD.");
  if (str(args.documentId)) {
    const named = documentNamed(str(args.documentId));
    if ("refusal" in named) return named.refusal;
    const topic = topicOfDocument(named.doc.id);
    intent = { ...intent, documentIds: [named.doc.id], topics: topic ? [topic] : intent.topics };
  }
  if (from || to) {
    const lo = from ?? intent.from;
    const hi = to && compareISO(to, today) <= 0 ? to : today;
    intent = { ...intent, from: lo, to: hi, label: `${formatDisplayDate(lo)} to ${formatDisplayDate(hi)}`, periodNamed: true };
  }
  if (intent !== found) intent = { ...intent, key: `${intent.general ? "g" : ""}|${intent.topics.join(",")}|${[...intent.documentIds].sort().join(",")}|${intent.from}|${intent.to}|${intent.label}` };
  const pack = buildEvidence(intent, false, EVIDENCE_CHARS);
  return done({
    question,
    period: intent.label,
    from: intent.from,
    to: intent.to,
    topics: intent.topics,
    evidence: pack.text.split("\n").filter(Boolean),
    sections: pack.sections.map((s) => ({ heading: s.heading, facts: s.facts.map((f) => ({ text: f.plain ?? f.text, recordIds: f.recordIds })) })),
    recordIds: pack.recordIds,
  });
}

function peopleOp(args: Obj): Outcome {
  if (!hrMasterVisible()) return refuse(403, "not-your-department", "HR Master Data is kept by Human Resources, and this account is not kept to it.");
  const q = str(args.q);
  // THE DEVELOPER KIT (REQUIREMENTS §499): the whole list for another system, with four fields only (the owner,
  // 2-Jan-2027: name, GP3 No., designation and department; nothing else personal leaves the plant).
  if (!q && args.all === true) {
    const people = hrMasterRepository
      .all()
      .map((p) => ({ gp3No: p.gp3No, name: p.fullName, designation: p.designation, department: p.department }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return done({ total: people.length, people });
  }
  if (!q) return refuse(400, "bad-request", "q is needed: a name or a GP3 No.");
  const { exact, candidates } = searchPeople(q, hrMasterRepository.all(), 5);
  return done({
    query: q,
    people: candidates.map((p) => ({ gp3: p.gp3No, name: p.fullName, department: p.department, designation: p.designation, joiningDate: p.joiningDate || null })),
    ...(exact ? { exact: describePerson(exact) } : {}),
  });
}

// ---------------------------------------------------------------------------
// the equipment list, and what stands out

// THE EQUIPMENT LIST, F/MNT/01 (REQUIREMENTS §74). DCRS's Mitra answers "which
// machine is M-47?", "where is the Delta 330", "machines in QC" from the list's
// current record (engine/equipmentMasterAssistant.ts, in her rules path, and the
// same facts in her live facts). Here is the same: her own words for the
// question, and the machines the words name — by DCRS's own search, which never
// picks a machine by a model name alone, because the list repeats them. The list
// is Maintenance's: anybody else is refused, as Mitra refuses them.

/** The most machines one answer lists. */
const MACHINES_SHOWN_MAX = 100;

/** A line of F/MNT/01 as Mitra reads it: put back in step where the list prints it one column out, and "NA" or "-" as nothing. */
function machineJson(m: Machine): Obj {
  const read = machineAsRead(m);
  const value = (v: string): string | null => (isPlaceholder(v) ? null : v.trim());
  return {
    machineNo: m.machineNo,
    description: value(read.description),
    model: value(read.model),
    manufacturer: value(read.manufacturer),
    location: value(read.location),
    // The list's own "Department" column: a section of the plant (Flexo, Common), not one of DCRS's departments.
    section: value(read.department),
    size: value(read.size),
    month: value(read.month),
    year: value(read.year),
    serialNo: value(read.serialNo),
    countryOfOrigin: value(read.countryOfOrigin),
    summary: describeMachine(m),
    ...(readsOutOfStep(m) ? { note: outOfStepNote(m).trim() } : {}),
  };
}

function equipmentListJson(machines: Machine[]): Obj {
  const record = currentEquipmentList();
  const numbers = machines
    .map((m) => machineKey(m.machineNo))
    .filter(Boolean)
    .map((k) => Number(k.slice(2)))
    .sort((a, b) => a - b);
  const label = (n: number) => `M-${String(n).padStart(2, "0")}`;
  return {
    documentId: EQUIPMENT_LIST_DOC_ID,
    formatNo: EQUIPMENT_LIST_FORMAT_NO,
    name: EQUIPMENT_LIST_NAME,
    recordId: record && storedIds.has(record.id) ? record.id : null,
    date: record?.dueDate ?? null,
    status: record?.status ?? null,
    machines: machines.length,
    numbered: numbers.length ? { first: label(numbers[0]), last: label(numbers[numbers.length - 1]), count: numbers.length } : null,
    gaps: numberingGaps(machines),
    route: EQUIPMENT_LIST_ROUTE,
  };
}

function equipmentOp(args: Obj): Outcome {
  if (!equipmentMasterVisible()) {
    return refuse(
      403,
      "not-your-department",
      notOpenWords(EQUIPMENT_LIST_DOC_ID)
    );
  }
  const q = str(args.q);
  const limit = Math.max(1, Math.min(MACHINES_SHOWN_MAX, Number(args.limit) || 20));
  const machines = allMachines();
  const list = equipmentListJson(machines);
  if (machines.length === 0) {
    return done({ query: q, list, answer: `There is no ${EQUIPMENT_LIST_NAME} (${EQUIPMENT_LIST_FORMAT_NO}) on file yet, so there is no machine to look up.`, exact: null, total: 0, machines: [] });
  }
  if (!q) return done({ query: "", list, answer: null, exact: null, total: machines.length, machines: machines.slice(0, limit).map(machineJson) });
  // Mitra's own answer to the words, as her rules path gives it ("open the equipment list" opens a page, which an app cannot).
  const said = equipmentChatAnswer(q);
  const answer = said && !said.navigate ? said.reply : null;
  const found = searchMachines(q, machines, machines.length);
  // WHICH MACHINES: the ones the words name by number (M-47), or the one a serial only it has names; otherwise, when
  // Mitra has no answer of her own, the ones DCRS's search finds for the words. A question she answers in words
  // ("machines in QC", "how many machines") is hers alone: the search, which wants every word of a question, would
  // list other machines than she names.
  const named = machineNumbersIn(q).flatMap((n) => machineByNumber(n, machines) ?? []);
  const shown = named.length > 0 ? named : answer !== null ? (found.exact ? [found.exact] : []) : found.candidates;
  return done({
    query: q,
    list,
    answer,
    exact: found.exact ? found.exact.machineNo : null,
    total: shown.length,
    machines: shown.slice(0, limit).map(machineJson),
  });
}

// WHAT STANDS OUT (REQUIREMENTS §75). With every message, DCRS's Mitra is given
// one line of what stands out in the records the person can see — the counts by
// severity and the most severe titles (engine/assistantLocal.ts
// buildAssistantContext, engine/insights.ts insightsHeadline) — from the very
// insights the Insights page and the Dashboard's card show (engine/scopedInsights.ts),
// worked out by the insight rules over the person's departments only. Here is
// that line, and the insights behind it, most severe first.

const INSIGHTS_SHOWN = 10;
const INSIGHTS_SHOWN_MAX = 50;
const EVIDENCE_SHOWN = 5;

function insightJson(i: Insight, docs: Map<string, DocumentDefinition>): Obj {
  const doc = i.documentId ? docs.get(i.documentId) : undefined;
  return {
    id: i.id,
    rule: i.rule,
    severity: i.severity,
    module: i.module,
    ...(i.documentId ? { documentId: i.documentId, formatNo: doc?.formatNo ?? "", document: doc?.name ?? i.documentId } : {}),
    title: i.title,
    detail: i.detail,
    ...(i.metric ? { metric: i.metric } : {}),
    evidence: i.evidence.slice(0, EVIDENCE_SHOWN).map((e) => ({
      // A record the calendar has not stored yet has no id to open it by, as in the lists.
      recordId: storedIds.has(e.recordId) ? e.recordId : null,
      documentId: e.documentId,
      dueDate: e.dueDate,
      ...(e.field ? { field: e.field } : {}),
      ...(e.value ? { value: e.value } : {}),
    })),
    evidenceTotal: i.evidenceTotal ?? i.evidence.length,
    ...(i.suggestedCapa ? { suggestedCapa: i.suggestedCapa } : {}),
    ...(i.route ? { route: i.route } : {}),
  };
}

function insightsOp(args: Obj): Outcome {
  const limit = Math.max(1, Math.min(INSIGHTS_SHOWN_MAX, Number(args.limit) || INSIGHTS_SHOWN));
  const insights = scopedInsights(false);
  const docs = new Map(documentRepository.getAll().map((d) => [d.id, d] as const));
  return done({
    date: todayISO(),
    headline: insightsHeadline(insights, 400),
    counts: insightCounts(insights),
    total: insights.length,
    insights: insights.slice(0, limit).map((i) => insightJson(i, docs)),
  });
}

// ---------------------------------------------------------------------------
// the changes

function openOp(args: Obj, who: Who): Outcome {
  const named = documentNamed(str(args.documentId));
  if ("refusal" in named) return named.refusal;
  const doc = named.doc;
  // A reference document has no record to start or open; it is READ as issued, so its words come with the answer
  // (REQUIREMENTS §111) and GET /api/v1/documents/{id} gives them too.
  if (isReference(doc)) {
    return refuse(409, "reference-only", `${calledBy(doc.id)} is kept as issued: there is no record to start, it is read. Its words are in "issued"; show them to the person.`, {
      document: brief(doc),
      issued: issuedOf(doc),
    });
  }
  const today = todayISO();
  const date = dateArg(args.date, today);
  if (date === null) return refuse(400, "bad-date", "date must be a date written YYYY-MM-DD (or today, yesterday, tomorrow).");
  // A record not stored yet is started by opening it: Write's (REQUIREMENTS §96). One stored already is only opened.
  const covering = recordCoveringDate(doc, date ?? today, false);
  if (!covering || !storedIds.has(covering.id)) {
    const refused = levelRefusal(doc.id, "start", who);
    if (refused) return refused;
  }
  const { record: made } = createRecordForDocument(doc, { dateISO: date ?? today, isDemo: false });
  const wasStored = storedIds.has(made.id);
  let record = made;
  // PREPARED, as the app's start-up prepares every blank register due today or
  // earlier before the Dashboard is drawn (engine/assistantPrepare.ts) — so the
  // record opened here is the record a browser opened now would show. Only for a
  // person who may fill it: the server's morning prepare does the rest.
  if ((record.status === "Scheduled" || record.status === "Due") && !record.prepared && compareISO(record.dueDate, today) <= 0 && (!viewer || mayDo(doc.id, "fill"))) {
    record = prepareRecordOnOpen(record.id, today) ?? record;
  }
  if (!wasStored || record !== made) touched.add(record.id);
  // Opening a record is a line of the activity log (pages/RecordPage.tsx).
  logActivity("Record opened", recordLabel(record), record.status, record.documentId);
  return done({ created: !wasStored, record: recordJson(record, doc) }, wasStored ? 200 : 201);
}

/**
 * The record as Mitra's tools see it (store/AssistantContext.tsx AssistantTarget), for one change through the app:
 * the engine's own target (engine/recordTarget.ts targetForRecord — the same commit as the record's page), saved
 * apart so each change through the phone keeps its own history entry, and the record marked as touched. No `reopen`:
 * a signed-off record is reopened by the host itself, with the person's reason, before any tool runs (changeOp).
 */
function targetFor(doc: DocumentDefinition, record: RecordInstance, userName: string, noteFor: (toolNote: string) => string): AssistantTarget {
  const target = targetForRecord(doc, record, userName, { noteFor, bump: () => touched.add(record.id), save: savedApart });
  return { ...target, reopen: undefined };
}

function toolContext(target: AssistantTarget, who: Who, words: string, attachments: MitraAttachment[] = []): MitraToolContext {
  return {
    today: todayISO(),
    isDemo: false,
    language: "en",
    userName: who.userName,
    currentRoute: routeForRecord(documentRepository.getById(target.documentId), target.recordId),
    navigate: () => undefined,
    target,
    bump: () => undefined,
    attachments,
    // A line taken off or a written value cleared is asked about on the phone BEFORE it calls (its confirmation card
    // is worded from the dry run, §113), so the tool's own question is answered yes here; a record that would need
    // reopening is reopened, or refused, before any tool runs.
    confirm: async () => true,
    userWords: words,
  };
}

function tool(name: string): MitraTool {
  const found = ALL_TOOLS.find((t) => t.name === name);
  if (!found) throw new Error(`Mitra has no tool called ${name}`);
  return found;
}

/** A change to a record that is not open for writing: refused, and the person is told to reopen it first — as Mitra asks before changing one. */
function needsReopen(record: RecordInstance, doc: DocumentDefinition, page: PageKind): Outcome {
  const canReopen = allowedActions(record, doc, page).includes("reopen");
  return refuse(
    409,
    "needs-reopen",
    `${titleOf(doc, record)} is ${record.status} and cannot be changed as it stands. ${
      canReopen ? 'Reopen it for correction first, with a reason (action "reopen"); it will then need submitting and verifying again.' : "It cannot be reopened from here."
    }`,
    { status: record.status, canReopen }
  );
}

function changeSummary(record: RecordInstance, doc: DocumentDefinition, entries: HistoryEntry[]): Obj {
  const page = pageOf(doc) ?? "record";
  return {
    recordId: record.id,
    status: record.status,
    editable: writableNow(record, doc),
    actions: allowedActions(record, doc, page),
    history: entries.map(historyJson),
    route: routeForRecord(doc, record.id),
  };
}

const changeWords = (c: { label: string; before: string; after: string }): Obj => ({ label: c.label, before: c.before, after: c.after });

/**
 * The lines a change ADDED, as stored: each by its collection and its id (its place, on a list of plain words) with
 * its words — what an Undo takes off again (engine/mitraTools.ts undoAddedLines). Read off the record after the
 * change, since a line's id is given when it is written: a dry run's new line has none yet.
 */
function linesAdded(doc: DocumentDefinition, record: RecordInstance, before: unknown, after: unknown): Obj[] {
  const out: Obj[] = [];
  if (!isObj(before) || !isObj(after)) return out;
  for (const [collection, list] of Object.entries(after)) {
    if (!Array.isArray(list)) continue;
    const was = Array.isArray(before[collection]) ? (before[collection] as unknown[]) : [];
    const ids = new Set(was.map((l) => (isObj(l) && typeof l.id === "string" ? l.id : null)).filter(Boolean));
    list.forEach((line, i) => {
      if (isObj(line) && typeof line.id === "string") {
        if (!ids.has(line.id)) out.push({ collection, id: line.id, row: i + 1, words: lineValuesWords(doc.kind, doc.id, collection, line, record) });
      } else if (typeof line === "string" && i >= was.length) out.push({ collection, id: i + 1, row: i + 1, words: line });
    });
  }
  return out;
}

/**
 * A CHANGE TO A RECORD'S LINES AND BOXES (REQUIREMENTS §113): Mitra's own edit_open_record over the engine's patch —
 * the four operations (itemEdits, addItems, removeItems, clearItems), a whole list never replaced — run exactly as the
 * website runs it. With `dryRun`, the patch is applied to a copy and diffed (engine/mitraTools.ts previewPatch) and
 * NOTHING is written: the answer names each line it would add (with its words; its id is given when it is written),
 * take off or clear, so the phone's confirmation card says exactly what DCRS will do. The levels (§96): Write on a draft, Edit on a record under
 * correction; a signed-off record is a correction — Edit, and a `reason` the reopen line of its history carries —
 * refused in words without the level (403), and with 409 needs-reopen without the reason.
 */
async function changeOp(args: Obj, who: Who): Promise<Outcome> {
  const found = recordNamed(str(args.id));
  if ("refusal" in found) return found.refusal;
  const { doc } = found;
  let record = found.record;
  const page = pageOf(doc);
  if (!page) return refuse(409, "reference-only", `${doc.name} is kept as issued; it has no record to change.`);
  const refused = levelRefusal(doc.id, record.correction ? "correct" : "fill", who, record.id);
  if (refused) return refused;
  const patch = args.patch;
  if (!isObj(patch) || Object.keys(patch).length === 0) return refuse(400, "bad-patch", "patch is needed: an object of the fields to change (see patchShape in GET /api/v1/records/{id}).");
  const dryRun = args.dryRun === true;
  const reason = str(args.reason);
  let willReopen = false;
  if (!isEditableStatus(record.status)) {
    // A SIGNED-OFF RECORD IS CORRECTED, NOT CHANGED (§96): Edit's step, with a reason, as the website asks before it
    // reopens one for Mitra's change. The dry run says it would reopen; the change itself needs the reason.
    if (!actionsFor(record, page).includes("reopen")) return needsReopen(record, doc, page);
    const edit = levelRefusal(doc.id, "correct", who, record.id);
    if (edit) return edit;
    if (!dryRun && !reason) {
      return refuse(
        409,
        "needs-reopen",
        `${titleOf(doc, record)} is ${record.status}: a change to it is a correction. Send the change again with a reason, or reopen it first (action "reopen"); it will then need submitting and verifying again.`,
        { status: record.status, canReopen: true, reasonNeeded: true }
      );
    }
    willReopen = true;
  }
  const said = str(args.note);
  // THE DRY RUN FIRST, as the website's tool runs it: what the patch would do, in the lines' own words, nothing written.
  const preview = previewPatch(patchKindOf(doc), doc.id, record.data, patch, record, labelsFor(doc, record));
  if (preview.changes.length === 0) return refuse(400, "nothing-changed", "Nothing on the form changed.", { problems: preview.problems.slice(0, 8) });
  if (dryRun) {
    return done({
      dryRun: true,
      recordId: record.id,
      title: titleOf(doc, record),
      status: record.status,
      editable: writableNow(record, doc),
      willReopen,
      ...(willReopen ? { reasonNeeded: !reason } : {}),
      changes: preview.changes.map(changeWords),
      // A line to be added has no id yet: the change that writes it answers with the id.
      added: preview.added.map((l) => ({ collection: l.collection, words: l.words })),
      removed: preview.removed,
      cleared: preview.cleared,
      problems: preview.problems,
      route: routeForRecord(doc, record.id),
    });
  }
  const before = record;
  if (willReopen) {
    reopenForCorrection(record, who.userName, reason);
    touched.add(record.id);
    record = recordRepository.getById(record.id) ?? record;
  }
  const note = through(who.client, said || "changes asked for in the chat");
  const target = targetFor(doc, record, who.userName, () => note);
  // MITRA'S OWN edit_open_record: the patch checked and normalised field by field
  // (engine/recordPatch.ts applyAssistantPatch), what it changes worked out, and
  // the change saved through the page's own commit, the history keeping a
  // removed line's values (engine/recordHistory.ts).
  const result = await tool("edit_open_record").run({ patch }, toolContext(target, who, said || "changes asked for in the chat"));
  const answer = (result.result ?? {}) as Obj;
  if (!result.ok) {
    const problems = Array.isArray(answer.rejected) ? answer.rejected : [];
    return refuse(400, "nothing-changed", `Nothing on the form changed${typeof answer.why === "string" && answer.why !== "nothing on the form changed" ? `: ${answer.why}` : "."}`, { problems });
  }
  const entries = markThrough(record.id, before, who.client);
  const now = recordRepository.getById(record.id) ?? record;
  const entry = entries.filter((h) => h.action === "assistant-edit").at(-1) ?? entries[entries.length - 1];
  return done({
    ...changeSummary(now, doc, entries),
    ...(willReopen ? { reopened: true } : {}),
    changes: (entry?.changes ?? []).map(changeWords),
    ...(entry?.moreChanges ? { moreChanges: entry.moreChanges } : {}),
    // The lines added (by id, as stored), taken off and cleared, in their own words.
    added: linesAdded(doc, now, before.data, now.data),
    removed: preview.removed,
    cleared: preview.cleared,
    problems: Array.isArray(answer.rejected) ? answer.rejected : [],
  });
}

async function sampleFillOp(args: Obj, who: Who): Promise<Outcome> {
  const found = recordNamed(str(args.id));
  if ("refusal" in found) return found.refusal;
  const { record, doc } = found;
  const page = pageOf(doc);
  if (!page || !canSampleFill(doc.kind)) return refuse(409, "no-sample", `${doc.name} is kept as issued — there is no sample data for it.`);
  const refused = levelRefusal(doc.id, record.correction ? "correct" : "fill", who, record.id);
  if (refused) return refused;
  if (!isEditableStatus(record.status)) return needsReopen(record, doc, page);
  const target = targetFor(doc, record, who.userName, (toolNote) => through(who.client, toolNote || SAMPLE_FILL_NOTE));
  // MITRA'S OWN fill_open_record_with_sample_data (engine/sampleFill.ts): realistic, made up, marked so, never submitted.
  const result = await tool("fill_open_record_with_sample_data").run({}, toolContext(target, who, "fill it with sample data"));
  const answer = (result.result ?? {}) as Obj;
  if (!result.ok) return refuse(409, "nothing-changed", typeof answer.why === "string" ? `Nothing changed: ${answer.why}.` : "Nothing changed.");
  const entries = markThrough(record.id, record, who.client);
  const now = recordRepository.getById(record.id) ?? record;
  return done({
    ...changeSummary(now, doc, entries),
    summary: Array.isArray(answer.summary) ? answer.summary : [],
    changed: typeof answer.changed === "number" ? answer.changed : entries[0]?.changes?.length ?? 0,
    madeUp: true,
    note: "Sample values — realistic but made up. The person must check every one before submitting; nothing was submitted.",
  });
}

function photoListOf(data: unknown): { key: "photos" | "scans"; items: unknown[] } | null {
  if (!isObj(data)) return null;
  if (Array.isArray(data.photos)) return { key: "photos", items: data.photos };
  if (Array.isArray(data.scans)) return { key: "scans", items: data.scans };
  return null;
}

async function photoOp(args: Obj, who: Who): Promise<Outcome> {
  const found = recordNamed(str(args.id));
  if ("refusal" in found) return found.refusal;
  const { record, doc } = found;
  const page = pageOf(doc);
  if (!page || !photoListOf(record.data)) return refuse(409, "no-photo-list", `${doc.name} has no photo or scan list.`);
  const refused = levelRefusal(doc.id, record.correction ? "correct" : "fill", who, record.id);
  if (refused) return refused;
  if (!isEditableStatus(record.status)) return needsReopen(record, doc, page);
  const name = str(args.fileName) || "photo.jpg";
  const dataUrl = str(args.dataUrl);
  const size = Number(args.size) || 0;
  const said = str(args.note);
  const note = through(who.client, said || `photo ${name} added`);
  const attachment: MitraAttachment = { id: "app-photo", name, kind: "image", size, status: "ready", text: "", characters: 0, dataUrl };
  const target = targetFor(doc, record, who.userName, () => note);
  // MITRA'S OWN add_photo_to_open_record: the picture goes on the record's photo or scan list as the page keeps it.
  const result = await tool("add_photo_to_open_record").run({ attachmentId: attachment.id }, toolContext(target, who, said || `add ${name}`, [attachment]));
  const answer = (result.result ?? {}) as Obj;
  if (!result.ok) return refuse(409, "not-added", typeof answer.why === "string" ? `The photo was not added: ${answer.why}.` : "The photo was not added.");
  const entries = markThrough(record.id, record, who.client);
  const now = recordRepository.getById(record.id) ?? record;
  return done({ ...changeSummary(now, doc, entries), added: name, list: answer.list ?? photoListOf(now.data)?.key, count: answer.count ?? photoListOf(now.data)?.items.length ?? 0 });
}

/** What approval (Verify) writes in a complaint checklist's Approved By — pages/CapaPage.tsx approvalSignoff, word for word (a page file cannot be bundled here). */
function approvalSignoff(was: ChecklistSignoff, approver: string, today: string): ChecklistSignoff {
  return { name: approver, designation: (was.designation ?? "").trim() || "QA Head", date: today };
}

const ACTION_NAMES: Record<string, string> = {
  submit: "submit",
  verify: "verify",
  approve: "verify",
  send_back: "send_back",
  sendback: "send_back",
  reject: "send_back",
  resume: "resume",
  reopen: "reopen",
  correct: "reopen",
  cancel_correction: "cancel_correction",
  delete: "delete",
};

/** What each action needs (engine/accessRules.ts): resume is the filler's own; reopen and cancel a correction are a correction. */
const ACTION_NEEDS: Record<string, DocumentAction> = {
  submit: "submit",
  verify: "verify",
  send_back: "send_back",
  resume: "fill",
  reopen: "correct",
  cancel_correction: "correct",
  delete: "delete",
};

const invalid = (errors: string[], what: string): Outcome =>
  refuse(409, "invalid", `${what} cannot be done yet: ${errors.join(" ")}`.slice(0, 1200), { problems: errors });

function actionOp(args: Obj, who: Who): Outcome {
  const said = str(args.action).toLowerCase().replace(/[\s-]+/g, "_");
  const action = ACTION_NAMES[said];
  if (!action) return refuse(400, "bad-action", 'action must be one of: submit, verify (approve), send_back, resume, reopen, cancel_correction, delete.');
  const found = recordNamed(str(args.id));
  if ("refusal" in found) return found.refusal;
  const { record: stored, doc } = found;
  const page = pageOf(doc);
  if (!page) return refuse(409, "reference-only", `${doc.name} is kept as issued; it has no record to act on.`);
  const levelRefused = levelRefusal(doc.id, ACTION_NEEDS[action] ?? "correct", who, stored.id);
  if (levelRefused) return levelRefused;
  const reason = str(args.reason);
  const user = who.userName;
  const title = titleOf(doc, stored);
  const wrongStatus = (why: string): Outcome => refuse(409, "wrong-status", `${title} is ${stored.status}: ${why}`, { status: stored.status, actions: allowedActions(stored, doc, page) });
  const finish = (what: string): Outcome => {
    touched.add(stored.id);
    const entries = markThrough(stored.id, stored, who.client);
    const now = recordRepository.getById(stored.id) ?? stored;
    return done({ done: action, did: what, ...changeSummary(now, doc, entries) });
  };
  const today = todayISO();
  const check = (r: ValidationResult, what: string): Outcome | null => (r.valid ? null : invalid(r.errors, what));

  switch (action) {
    case "submit": {
      if (!isEditableStatus(stored.status)) return wrongStatus("only a record being filled in can be submitted.");
      // REVIEWED BEFORE SUBMITTED (REQUIREMENTS §62, §97): a record the assistant prepared is submitted only after the
      // person checked every value and ticked "Reviewed and correct"; the phone then sends reviewed: true.
      if (stored.prepared && args.reviewed !== true) {
        return refuse(409, "needs-review", `The assistant prepared ${title}. Check every value, tick "Reviewed and correct", then submit it.`);
      }
      let base = stored;
      if (page === "complaint") {
        // Submit stamps Prepared By with the person when nobody typed a name (pages/CapaPage.tsx doSubmit) — kept even when the submit is refused.
        const data = stored.data as ComplaintChecklistData;
        const preparedBy = { name: data.preparedBy.name.trim() || user, designation: data.preparedBy.designation, date: data.preparedBy.date ?? today };
        base = recordRepository.upsert({ ...stored, data: { ...data, preparedBy } } as RecordInstance);
        touched.add(stored.id);
      }
      const { result } = submitRecord(doc, base, user);
      const refused = check(result, "Submitting it");
      if (refused) return refused;
      if (args.reviewed === true) {
        // The history says the person reviewed it first: "Through Mitra mobile app: Submitted from the phone after review".
        const now = recordRepository.getById(stored.id);
        const had = new Set((stored.history ?? []).map((h) => h.id));
        if (now) {
          const history = (now.history ?? []).map((h) =>
            had.has(h.id) || h.action !== "submitted" ? h : { ...h, note: h.note ? `Submitted from the phone after review. ${h.note}` : "Submitted from the phone after review" }
          );
          recordRepository.upsert({ ...now, history });
        }
      }
      return finish("Submitted for verification");
    }
    case "verify": {
      if (!VERIFIABLE.includes(stored.status)) return wrongStatus("only a submitted record can be verified.");
      let base = stored;
      if (page === "complaint") {
        // Approval stamps Approved By with the approver and today (pages/CapaPage.tsx doApprove).
        const data = stored.data as ComplaintChecklistData;
        base = recordRepository.upsert({ ...stored, data: { ...data, approvedBy: approvalSignoff(data.approvedBy, user, today) } } as RecordInstance);
        touched.add(stored.id);
      }
      const { result } = verifyRecord(doc, base, user);
      return check(result, "Verifying it") ?? finish(page === "complaint" ? "Approved" : "Verified");
    }
    case "send_back": {
      if (!VERIFIABLE.includes(stored.status)) return wrongStatus("only a submitted record waiting for verification can be sent back.");
      if (!reason) return refuse(400, "needs-reason", "reason is needed: say what must be put right.");
      rejectRecord(stored, user, reason);
      return finish("Sent back");
    }
    case "resume": {
      if (stored.status !== "Rejected") return wrongStatus("only a record that was sent back can be resumed.");
      resumeAfterRejection(stored, user);
      return finish("Resumed");
    }
    case "reopen": {
      if (!actionsFor(stored, page).includes("reopen")) {
        return wrongStatus(isCorrectableStatus(stored.status) ? "it is kept as written on a revision the format has since replaced." : "only a submitted, verified or sent-back record is reopened for correction.");
      }
      if (!reason) return refuse(400, "needs-reason", "reason is needed: say why the record is being corrected.");
      reopenForCorrection(stored, user, reason);
      return finish("Reopened for correction");
    }
    case "cancel_correction": {
      if (!stored.correction) return wrongStatus("it is not open for correction, so there is nothing to put back.");
      if (page === "record" && !isEditableStatus(stored.status)) return wrongStatus("it is not open for writing.");
      cancelCorrection(stored, user, labelsFor(doc, stored));
      return finish("Put back as it was");
    }
    case "delete": {
      if (!reason) return refuse(400, "needs-reason", "reason is needed: say why the record is to be deleted. The deletion is recorded with it.");
      deleteRecordWithTrail(stored, user, reason);
      removed.add(stored.id);
      return done({ done: action, did: "Deleted", recordId: stored.id, deleted: true, status: stored.status });
    }
    default:
      return refuse(400, "bad-action", "Unknown action.");
  }
}

/** For the host's checks: which items the engine wrote since the load (only records and deletions are ever stored from here). */
export function itemsWritten(): string[] {
  return writtenSinceLoad();
}
