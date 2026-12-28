import type { DocumentDefinition } from "../../types";
import { RETIRED_DOCUMENT_IDS, SEED_DOCUMENTS } from "../seed/documentDefinitions";
import { isDocumentVisible, noteAccessCatalogue, registerAccessCatalogue } from "../../engine/departmentScope";
import { readJSON, readJSONCached, writeJSON } from "../storageAdapter";
import { formatEdits } from "../formatEdits";
import type { MasterData } from "../../types";
import { readIndexState } from "../../../../indexing/indexState";
import { indexModeOf } from "../../../../indexing/modes";

const KEY = "documents";

// The definitions as they stand now: the issued ones, with the name and the
// revision of any format the plant has changed laid over them
// (data/formatEdits.ts, REQUIREMENTS §62). What is STORED stays the issued
// list — ensureSeeded puts it back on every start-up — so a change is never
// lost to a re-seed and "Restore the issued format" only has to drop the edit.
// READ ONCE PER STORED VALUE (REQUIREMENTS §65). This is asked ninety-eight
// times over a screen — once per line of a report, once per reminder — and each
// was a JSON.parse of the whole 53 KB list. readJSONCached hands back the same
// parsed copy until the stored string changes; the OVERLAID list is remembered
// beside it, against both of the things it is made from, so a change to either
// (a format revised, a re-seed, a colleague's edit arriving) is laid over
// afresh. Nothing here is ever changed in place — upsert and ensureSeeded read
// with readJSON and get a copy of their own.
let overlaid: { issued: DocumentDefinition[]; edits: object; schedules: object; modes: object; value: DocumentDefinition[] } | null = null;

// THE FREQUENCIES THE SUPER ADMIN SET (REQUIREMENTS §143) are Master Data's; read here through the storage adapter
// (not masterRepository, which would be a cycle), cached by the stored string as everything in this file is.
const MASTER_KEY = "master";
function scheduleOverrides(): NonNullable<MasterData["scheduleOverrides"]> {
  return readJSONCached<Partial<MasterData>>(MASTER_KEY, {}).scheduleOverrides ?? EMPTY_OVERRIDES;
}
const EMPTY_OVERRIDES: NonNullable<MasterData["scheduleOverrides"]> = {};

/** Started with New record only, whatever frequency or Indexing mode is set (REQUIREMENTS §450, §458). */
const STARTED_BY_HAND: ReadonlySet<string> = new Set(["hr-induction-operators", "qc-inspection-slitting", "qc-inspection-sb-lamination", "qc-inspection-pouching"]);

function loadAll(): DocumentDefinition[] {
  const issued = readJSONCached<DocumentDefinition[]>(KEY, []);
  const edits = formatEdits();
  const schedules = scheduleOverrides();
  // HOW EACH FORMAT IS KEPT, as the super admin switched it on the Indexing page (indexing/modes.ts, REQUIREMENTS §304).
  const modes = readIndexState().current.formats;
  if (Object.keys(edits).length === 0 && Object.keys(schedules).length === 0 && Object.keys(modes).length === 0) return issued; // (F/HR/06 is as-required as issued)
  if (overlaid && overlaid.issued === issued && overlaid.edits === edits && overlaid.schedules === schedules && overlaid.modes === modes) return overlaid.value;
  const value = issued.map((d) => {
    const e = edits[d.id];
    // The header's company name and format number too, when the plant changed them (REQUIREMENTS §77).
    const edited = e ? { ...d, name: e.name ?? d.name, companyName: e.companyName ?? d.companyName, formatNo: e.formatNo ?? d.formatNo, revisionNo: e.revisionNo, revisionDate: e.revisionDate } : d;
    // The frequency the super admin set (REQUIREMENTS §143), from the day it took effect; a reference document has none.
    const s = schedules[d.id];
    const scheduled = s && !d.isReferenceOnly ? { ...edited, schedule: s.schedule, frequency: s.frequency, scheduleSince: s.since } : edited;
    // Manual start: nothing falls due, a person starts a record when needed. Reference only / SAP: no records made in
    // DCRS (those already filled stay). Manual is the fill's own (engine/assistantPrepare.ts systemFills).
    // F/HR/06 is started by hand with New record, never dated by a schedule (the owner, 18-Dec-2026, REQUIREMENTS §450).
    // F/QC/35, 36 and 37 too: as many sheets as the person starts, no daily dates (the owner, 28-Dec-2026, REQUIREMENTS §458).
    if (STARTED_BY_HAND.has(d.id)) return { ...scheduled, schedule: { type: "as-required" as const }, frequency: "As Required" as const };
    const mode = indexModeOf(d.id, modes);
    if (mode === "Manual start" && !scheduled.isReferenceOnly) return { ...scheduled, schedule: { type: "as-required" as const }, frequency: "As Required" as const };
    if (mode === "Reference only" || mode === "SAP") return { ...scheduled, isReferenceOnly: true };
    return scheduled;
  });
  overlaid = { issued, edits, schedules, modes, value };
  return value;
}

// The access rules read the catalogue through this (engine/departmentScope.ts imports no repository).
registerAccessCatalogue(() => loadAll());

/** The list, with the access rules told which list it is (a renumbered format is worked out again). */
function loadNoted(): DocumentDefinition[] {
  const all = loadAll();
  noteAccessCatalogue(all);
  return all;
}

function saveAll(docs: DocumentDefinition[]): void {
  writeJSON(KEY, docs);
}

// Document definitions are configuration, not user data (nothing in the UI
// edits them), so the seed list is always authoritative: every boot
// re-syncs it by id. That's what lets a browser that already used the app
// pick up newly digitized formats (e.g. the lamination QC/production log
// sheets added from "Audit documents.zip") and schedule changes (Training
// moving from As Required to Yearly) without anyone clearing localStorage.
// Any definition that isn't in the seed is kept untouched — unless it has
// been explicitly retired (RETIRED_DOCUMENT_IDS), in which case it is
// dropped so a withdrawn document doesn't keep generating records.
export function ensureSeeded(): void {
  const existing = readJSON<DocumentDefinition[]>(KEY, []);
  const seedIds = new Set(SEED_DOCUMENTS.map((d) => d.id));
  const retired = new Set(RETIRED_DOCUMENT_IDS);
  const extras = existing.filter((d) => !seedIds.has(d.id) && !retired.has(d.id));
  const next = [...SEED_DOCUMENTS, ...extras];
  if (JSON.stringify(next) !== JSON.stringify(existing)) saveAll(next);
}

// THE DEPARTMENT FILTER LIVES HERE, so every screen that asks this repository
// for documents is answered for the logged-in user's own department(s) without
// having to remember to filter (engine/departmentScope.ts, REQUIREMENTS §40).
//
// The *Unscoped variants exist for the handful of callers that must work on
// the plant's whole catalogue whoever happens to be logged in: the record
// generator, the demo generator, the boot migrations and this file's own
// ensureSeeded. Scoping those would mean another department's records were
// never created — and since localStorage is the only store, that obligation
// would vanish for everyone, not just for the person looking.
export const documentRepository = {
  getAll(): DocumentDefinition[] {
    return loadNoted().filter(isDocumentVisible);
  },
  getById(id: string): DocumentDefinition | undefined {
    const doc = loadNoted().find((d) => d.id === id);
    return doc && isDocumentVisible(doc) ? doc : undefined;
  },
  getRecordable(): DocumentDefinition[] {
    return loadNoted().filter((d) => !d.isReferenceOnly && isDocumentVisible(d));
  },

  /** Every definition, whatever the viewer's department — for generators and migrations. */
  getAllUnscoped(): DocumentDefinition[] {
    return loadAll();
  },
  /** One definition, whatever the viewer's department. */
  getByIdUnscoped(id: string): DocumentDefinition | undefined {
    return loadAll().find((d) => d.id === id);
  },
  /** Every record-holding definition, whatever the viewer's department. */
  getRecordableUnscoped(): DocumentDefinition[] {
    return loadAll().filter((d) => !d.isReferenceOnly);
  },

  upsert(doc: DocumentDefinition): void {
    const all = readJSON<DocumentDefinition[]>(KEY, []);
    const idx = all.findIndex((d) => d.id === doc.id);
    if (idx >= 0) all[idx] = doc;
    else all.push(doc);
    saveAll(all);
  },
  resetToSeed(): void {
    saveAll(SEED_DOCUMENTS);
  },
};
