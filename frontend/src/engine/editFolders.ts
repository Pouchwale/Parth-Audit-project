import type { DocumentDefinition } from "../types";

// MY DOCUMENTS, FOLDER BY MODULE (REQUIREMENTS §489): the documents a person holds at Edit — the same ones their score
// is drawn from (§487) — one folder per module, modules and documents in order. Pure, so it is tested without a screen;
// components/common/MyEditFolders.tsx draws it on the dashboard.

export interface EditFolder {
  module: string;
  documents: DocumentDefinition[];
}

/**
 * The documents at Edit, by module; a module with none at Edit has no folder. `moduleOf` names the module as Users &
 * Access does (Quality Control, Human Resources, ...): a document's own `module` is a finer group ("Lamination — Quality
 * Control", "Quality — Compliance"), which would split one module into several folders.
 */
export function editFolders(
  docs: readonly DocumentDefinition[],
  levelOf: (d: DocumentDefinition) => string,
  moduleOf: (d: DocumentDefinition) => string = (d) => d.module
): EditFolder[] {
  const byModule = new Map<string, DocumentDefinition[]>();
  for (const d of docs) {
    if (levelOf(d) !== "edit") continue;
    const key = moduleOf(d) || "Other";
    const list = byModule.get(key);
    if (list) list.push(d);
    else byModule.set(key, [d]);
  }
  return Array.from(byModule, ([module, documents]) => ({
    module,
    documents: documents.sort((a, b) => a.formatNo.localeCompare(b.formatNo, undefined, { numeric: true }) || a.name.localeCompare(b.name)),
  })).sort((a, b) => a.module.localeCompare(b.module));
}

// WHERE EACH DOCUMENT STANDS THIS MONTH (REQUIREMENTS §489): read from the person's own scorecard line for it, so the
// folders never say anything the score does not. "today": a record must be handed in today; "missed": a record fell due
// and was never handed in; "done": everything due was handed in; "later": something falls due later this month;
// "none": nothing falls due this month.
export type DocStatus = "today" | "missed" | "done" | "later" | "none";

export interface DocLine {
  due: number;
  onTime: number;
  late: number;
  overdue: number;
  pending: number;
  openToday: number;
}

export function docStatus(line: DocLine | undefined): DocStatus {
  if (!line) return "none";
  if (line.openToday > 0) return "today";
  if (line.overdue > 0) return "missed";
  if (line.due > 0) return "done";
  if (line.pending > 0) return "later";
  return "none";
}

/** Order inside an open folder: what needs the person now comes first. */
export const STATUS_ORDER: Record<DocStatus, number> = { today: 0, missed: 1, later: 2, done: 3, none: 4 };

export interface FolderProgress {
  /** Records due so far this month (today's open ones included), and how many of them were handed in. */
  due: number;
  done: number;
  /** Documents with a record to hand in today; documents with one missed. */
  today: number;
  missed: number;
}

export function folderProgress(documents: readonly DocumentDefinition[], lineOf: (d: DocumentDefinition) => DocLine | undefined): FolderProgress {
  const p: FolderProgress = { due: 0, done: 0, today: 0, missed: 0 };
  for (const d of documents) {
    const line = lineOf(d);
    if (!line) continue;
    // A record still open today counts in the ring from the morning, so the ring fills as the day's work goes in.
    p.due += line.due + line.openToday;
    p.done += line.onTime + line.late;
    if (line.openToday > 0) p.today += 1;
    if (line.overdue > 0) p.missed += 1;
  }
  return p;
}
