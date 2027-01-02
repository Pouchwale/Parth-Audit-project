// QC FMS — THE QA TASK LIST, SET BY ITSELF (REQUIREMENTS §498, 2-Jan-2027).
//
// "So you need to automatically set the whatever the responsibility given in pdf so name present in pdf that much only
// names i want there no more or less" (the owner, 2-Jan-2027, with Kapila Barad's "QA Task List" PDF and her message:
// "This is the overall work allocation. Detailed responsibilities attached (QA Task list) separately under each
// person's name").
//
// The PDF names five people — 1. Meet, 2. Arun, 3. Roshni, 4. Harsh, 5. Kapila — and under each the area and the
// responsibility, word for word below. It gives no frequency or time, so each line carries the one it is set with:
// the word in the line where it has one ("Daily cleaning record", "Monthly HARA Verification"), otherwise the work's
// own rhythm (RM, PDQC and inspection work daily; shade cards and the fly catcher weekly; calibrations, reviews and
// master lists monthly; audits, MRM and traceability every 6 months; the schedule, risk assessments, mock withdrawal
// and SOCs yearly). Every one is due by 18:00. Kapila changes any of them on the page (Stop, Delete, Give a task).
//
// HOW IT IS SET (applyQaTaskList): when Kapila Barad or the super admin has DCRS open, the people in the PDF are found
// among the accounts by name, and
//   - the first time, the team becomes exactly the PDF's people that have an account — nobody else stays on it;
//   - each person found gets every line of their list as a task, once; a person with no account yet (Arunkumar
//     Shrimali, whose account the owner is making) gets theirs the first time their account is there;
//   - nothing is set twice: the item remembers whose list is in (`preset`). After that the team and the tasks are
//     Kapila's to change as before (engine/qcFms.ts).
// Daily and weekly tasks start the day after they are set; monthly ones fall on the 20th, 6-monthly ones on 20 June
// and 20 December, yearly ones on 20 December — the first of those days still ahead. Weekly ones fall on Saturday.
import type { FmsFrequency, FmsMember, FmsTask, QcFms } from "./qcFms";

export const QA_TASK_LIST_ID = "qa-task-list-2027-01";
export const QA_TASK_LIST_TIME = "18:00";
export const QA_TASK_LIST_WEEKDAY = 6; // Saturday

export interface QaTaskListPerson {
  key: string;
  /** As the PDF heads the list. */
  pdfName: string;
  /** The person's full name (the allocation message). */
  fullName: string;
  /** First names an account may carry. */
  first: string[];
  surname: string;
}

export const QA_TASK_LIST_PEOPLE: QaTaskListPerson[] = [
  { key: "meet", pdfName: "Meet", fullName: "Meet Patel", first: ["meet"], surname: "patel" },
  { key: "arun", pdfName: "Arun", fullName: "Arunkumar Shrimali", first: ["arun", "arunkumar"], surname: "shrimali" },
  { key: "roshni", pdfName: "Roshni", fullName: "Roshni Senma", first: ["roshni"], surname: "senma" },
  { key: "harsh", pdfName: "Harsh", fullName: "Harsh Parmar", first: ["harsh"], surname: "parmar" },
  { key: "kapila", pdfName: "Kapila", fullName: "Kapila Barad", first: ["kapila"], surname: "barad" },
];

type Line = [area: string, responsibility: string, frequency: FmsFrequency];
const D: FmsFrequency = "daily";
const W: FmsFrequency = "weekly";
const M: FmsFrequency = "monthly";
const H: FmsFrequency = "six-monthly";
const Y: FmsFrequency = "yearly";

/** Each person's list, in the PDF's order and words. */
export const QA_TASK_LIST: Record<string, Line[]> = {
  meet: [
    ["RM – Flexo/Pouch", "Vendor COA filing", D],
    ["RM – Flexo/Pouch", "RM sample collection", D],
    ["RM – Flexo/Pouch", "RM testing", D],
    ["RM – Flexo/Pouch", "Vendor documents", D],
    ["In-process", "Scuff test and record maintenance", D],
    ["In-process", "Internal shade card preparation", W],
    ["In-process", "LSD shade card preparation", W],
    ["Analysis", "Label, Sleeve, Carton, Tray/BOX samples", D],
    ["PDQC", "Flexo PDQC", D],
    ["PDQC", "Pouch PDQC – Visual", D],
    ["Records", "Lux measurement record", M],
  ],
  arun: [
    ["RM – Flexo/Pouch", "RM sample collection", D],
    ["RM – Flexo/Pouch", "RM testing", D],
    ["RM – Carton/Corrugation", "RM testing", D],
    ["In-process", "Bond test and record maintenance", D],
    ["In-process", "Internal shade card preparation", W],
    ["PDQC", "Flexo PDQC", D],
    ["PDQC", "Pouch PDQC – Visual", D],
  ],
  roshni: [
    ["RM – Flexo/Pouch", "RM testing", D],
    ["RM – Carton/Corrugation", "RM testing", D],
    ["In-process", "LSD sample verification", D],
    ["In-process", "LSD shade card preparation", W],
    ["In-process", "Internal shade card preparation", W],
    ["PDQC", "Flexo PDQC", D],
    ["Analysis", "Pouch samples", D],
    ["Records", "GSM cutting plate internal calibration", M],
    ["Records", "Weighing balance internal calibration", M],
    ["Records", "Daily cleaning record", D],
    ["Records", "Monthly cleaning record", M],
    ["Records", "Daily pest control monitoring record", D],
    ["Records", "Fly catcher inspection and cleaning record", W],
  ],
  harsh: [
    ["RM – Flexo/Pouch", "RM record in SAP", D],
    ["RM – Flexo/Pouch", "Vendor documents", D],
    ["RM – Corrugation", "Viscosity and solid content", D],
    ["RM – Flexo/Pouch", "LSD shade card preparation", W],
    ["RM – Flexo/Pouch", "List of shade cards maintenance", W],
    ["RM – Carton/Corrugation", "Vendor COA filing", D],
    ["RM – Carton/Corrugation", "RM sample collection", D],
    ["RM – Carton/Corrugation", "RM testing", D],
    ["RM – Carton/Corrugation", "RM record in SAP", D],
    ["RM – Carton/Corrugation", "Vendor documents", D],
    ["PDQC", "Pouch PDQC – Specification", D],
    ["COA", "COA preparation", D],
    ["Records", "FMS sheet and COA updation", D],
    ["Records", "Inspection record for BOPP Film", D],
    ["Records", "Inspection record for Corrugated Box", D],
    ["Records", "Inspection record for Label Stock", D],
    ["Records", "Inspection record for Paper Core", D],
    ["Records", "Inspection record for PVC + PET Film", D],
    ["Records", "COA – Label", D],
    ["Records", "COA – Sleeve", D],
    ["Records", "Test reliability record", M],
    ["Records", "Obsolete artwork and shade card record", M],
    ["Records", "Scale/Ruler internal calibration", M],
    ["Records", "Inspection record for Flexo Ink", D],
    ["Records", "Inspection record – Incoming Lamination Grade Film", D],
    ["Records", "Inspection record – Pouching Process", D],
    ["Records", "FGPO Specification", D],
  ],
  kapila: [
    ["Document Control", "Master List of Documents", M],
    ["Document Control", "Master List of Formats and Records", M],
    ["Management Review", "Management Review Meeting Agenda and Record (jointly with SS Sir)", H],
    ["Internal Audit", "Internal Audit Schedule (jointly with SS Sir)", Y],
    ["Internal Audit", "Internal Audit Plan (jointly with SS Sir)", H],
    ["Internal Audit", "Internal Audit Risk Assessment (jointly with SS Sir)", Y],
    ["Internal Audit", "Internal Audit Findings and Observation Report (jointly with SS Sir)", H],
    ["Internal Audit", "Internal Audit NC Report (jointly with SS Sir)", H],
    ["Corrective Action", "Non-Conformance and Corrective Action Report (jointly with SS Sir)", H],
    ["Product Safety", "Monthly HARA Verification (jointly with SS Sir)", M],
    ["Traceability", "Mock Product Withdrawal Record", Y],
    ["Traceability", "Backward Traceability Record", H],
    ["Traceability", "Forward Traceability Record", H],
    ["Quality Management", "Quality and Product Safety Objectives (jointly with SS Sir and respective team)", M],
    ["Security", "Site Security Risk Assessment Record (jointly with SS Sir)", Y],
    ["Legal Compliance", "List of Applicable Product Safety Legal Requirements – Monthly Review (jointly with SS Sir)", M],
    ["BRCGS", "Monthly Review of BRCGS Participation (jointly with SS Sir)", M],
    ["Documentation work", "Vendor query/ Vendor form/ Document submission", M],
    ["Customer Feedback", "Customer Feedback Analysis (jointly with SS Sir)", H],
    ["Customer Complaints", "Customer Complaint Form (CAPA Report)", M],
    ["Customer Complaints", "Complaint Trend Analysis", M],
    ["Customer Complaints", "Customer Complaint Handling Checklist", M],
    ["Calibration", "Master List of Calibration Instruments", M],
    ["Compliance", "SOC – Label (jointly with SS Sir)", Y],
    ["Compliance", "SOC – Sleeve (jointly with SS Sir)", Y],
    ["Compliance", "SOC – Flexible Packaging Materials (Laminated Pouch and Rolls) (jointly with SS Sir)", Y],
  ],
};

/** A task's title: the PDF's area and responsibility, as its two columns read. */
export const qaTaskTitle = (area: string, responsibility: string) => `${area}: ${responsibility}`;

export interface QaTaskListAccount {
  email?: string | null;
  name: string;
  departments?: string[] | null;
}

const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
const canon = (s: string) => s.trim().toLowerCase();

/**
 * The account that is this person: the surname and one of the first names in the account's name. Two or more such
 * accounts: the one in QC, if only one is; else "ambiguous" and nobody is picked.
 */
export function accountFor(person: QaTaskListPerson, people: QaTaskListAccount[]): QaTaskListAccount | "ambiguous" | undefined {
  const hits = people.filter((a) => {
    if (!a.email) return false;
    const w = words(a.name);
    return w.includes(person.surname) && person.first.some((f) => w.includes(f));
  });
  if (hits.length <= 1) return hits[0];
  const qc = hits.filter((a) => (a.departments ?? []).some((d) => /^qc$|quality/i.test(d.trim())));
  return qc.length === 1 ? qc[0] : "ambiguous";
}

// ---- Dates (the plant's own clock) ------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;
const localDay = (t: Date) => iso(t.getFullYear(), t.getMonth(), t.getDate());

/** The first day a line falls due, set on `day`: the earliest of its days that is still ahead. */
export function qaStartDate(frequency: FmsFrequency, day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  switch (frequency) {
    case "monthly":
      return d < 20 ? iso(y, m - 1, 20) : iso(m === 12 ? y + 1 : y, m % 12, 20);
    case "six-monthly":
      return day < `${y}-06-20` ? `${y}-06-20` : day < `${y}-12-20` ? `${y}-12-20` : `${y + 1}-06-20`;
    case "yearly":
      return day < `${y}-12-20` ? `${y}-12-20` : `${y + 1}-12-20`;
    default: {
      const t = new Date(y, m - 1, d + 1);
      return localDay(t);
    }
  }
}

export interface QaTaskListResult {
  next: QcFms;
  changed: boolean;
  /** PDF people with no account yet: their lists go in when their accounts are there. */
  waiting: string[];
  /** PDF people matching two or more accounts: nobody picked. */
  ambiguous: string[];
}

/** Sets the QA Task List into the item (see the top of the file). `people` is the account directory. */
export function applyQaTaskList(fms: QcFms, people: QaTaskListAccount[], now: Date, by: string): QaTaskListResult {
  const found = new Map<string, QaTaskListAccount>();
  const waiting: string[] = [];
  const ambiguous: string[] = [];
  for (const p of QA_TASK_LIST_PEOPLE) {
    const a = accountFor(p, people);
    if (a === "ambiguous") ambiguous.push(p.fullName);
    else if (!a) waiting.push(p.fullName);
    else found.set(p.key, a);
  }
  // No directory (it could not be read) or nobody found: change nothing, so a failed read never empties the team.
  if (found.size === 0) return { next: fms, changed: false, waiting, ambiguous };

  const first = fms.preset?.id !== QA_TASK_LIST_ID;
  const applied = new Set(first ? [] : fms.preset?.applied ?? []);
  let members: FmsMember[] = fms.members;
  let tasks: FmsTask[] = fms.tasks;
  let changed = first;

  if (first) {
    // The PDF's names only: anybody else leaves the team and the tasks still running (their past stays on their score).
    const keep = new Set([...found.values()].map((a) => canon(String(a.email))));
    const gone = new Set(members.filter((m) => !keep.has(m.id)).map((m) => m.id));
    if (gone.size) {
      members = members.filter((m) => !gone.has(m.id));
      tasks = tasks.map((t) => (!t.stoppedOn && t.assignees.some((a) => gone.has(a)) ? { ...t, assignees: t.assignees.filter((a) => !gone.has(a)) } : t));
    }
  }

  const day = localDay(now);
  const have = new Set(tasks.map((t) => t.id));
  for (const p of QA_TASK_LIST_PEOPLE) {
    const a = found.get(p.key);
    if (!a || applied.has(p.key)) continue;
    const id = canon(String(a.email));
    if (!members.some((m) => m.id === id)) members = [...members, { id, name: a.name }];
    const add: FmsTask[] = QA_TASK_LIST[p.key]
      .map(([area, responsibility, frequency], i): FmsTask => ({
        id: `${QA_TASK_LIST_ID}-${p.key}-${i + 1}`,
        title: qaTaskTitle(area, responsibility),
        details: "QA Task List",
        assignees: [id],
        frequency,
        startDate: qaStartDate(frequency, day),
        time: QA_TASK_LIST_TIME,
        ...(frequency === "weekly" ? { weekday: QA_TASK_LIST_WEEKDAY } : {}),
        createdAt: now.toISOString(),
        createdBy: by,
      }))
      .filter((t) => !have.has(t.id));
    tasks = [...tasks, ...add];
    applied.add(p.key);
    changed = true;
  }

  if (!changed) return { next: fms, changed: false, waiting, ambiguous };
  return { next: { ...fms, members, tasks, preset: { id: QA_TASK_LIST_ID, applied: [...applied] } }, changed: true, waiting, ambiguous };
}
