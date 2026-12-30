import { documentRepository } from "../data/repositories/documentRepository";
import { hrMasterRepository } from "../data/repositories/hrMasterRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { DOCUMENT_LIST_REVISION_KEYS, FORMAT_LIST_REVISION_KEYS } from "../data/seed/sysDocumentControlLayouts";
import type { LogSheetData, LogSheetRow } from "../types";
import { machineKey, type Machine } from "./equipmentMaster";

// F/SYS/03 FILLED FROM WHAT IS PICKED (REQUIREMENTS §479, the owner, 30-Dec-2026: "if i select the current document title
// then the other details like Description of change, Reason ..., Product safety team leader's comments ... should be filled
// automatically"). The words are those of the six requests he supplied (M-87 to M-90, FLEXO/PRO/MKT/03, FLEXO/PRO/PRD/01),
// with the document, the machine and the dates of THIS request in their places.
//
// They are DRAFT words: a person reads and corrects them before anybody signs. What is a decision or a signature (the
// signs, approved Yes / No, the date of implementation) is never filled.

export const DOCUMENT_CHANGE_ID = "sys-document-change";
export const CONTROLLED_DOCUMENTS_LIST = "controlled-documents";

type Header = Record<string, string>;
const held = (h: Header | undefined, key: string): string => String(h?.[key] ?? "").trim();

// ---------------------------------------------------------------------------------------------------------------------
// the documents to pick from

export interface ControlledDocument {
  no: string;
  title: string;
  /** "00", "01" ... or "" where the list gives none. */
  revisionNo: string;
  /** YYYY-MM-DD, or "". */
  revisionDate: string;
}

/** A document's number as compared: "F-MNT-01" and "F/MNT/01" are one, and so are FLX/PRO and FLEXO/PRO. */
export const documentKey = (no: string): string =>
  no
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^FLEXOPRO/, "FLXPRO");

/** "01.12.21" or "15.12.2024" as a date box holds it; "" for anything else ("Merged in one sheet"). */
export function listDate(value: string): string {
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(value.trim());
  return m ? `${m[3].length === 2 ? "20" : ""}${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

/** The lines of the newest record of a master list this account can see. */
function currentRows(documentId: string): LogSheetRow[] {
  const records = recordRepository.query({ documentId, isDemo: false });
  const verified = records.filter((r) => r.status === "Verified");
  const pool = [...(verified.length ? verified : records)].sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.updatedAt.localeCompare(a.updatedAt));
  return (pool[0]?.data as LogSheetData | undefined)?.rows ?? [];
}

/** The last revision a line of a master list holds: its number and its date. */
function lastRevision(row: LogSheetRow, keys: string[]): { revisionNo: string; revisionDate: string } {
  for (let i = keys.length - 1; i >= 0; i--) {
    const revisionDate = listDate(String(row[keys[i]] ?? ""));
    if (revisionDate) return { revisionNo: String(i).padStart(2, "0"), revisionDate };
  }
  return { revisionNo: "", revisionDate: "" };
}

/**
 * Every controlled document: the formats DCRS holds, at the revision they are filled on, then the lines of F/SYS/02 and
 * F/SYS/01 DCRS does not hold. A number held twice (F/SYS/01's two SECTION G) is kept twice, each under its own title.
 */
export function controlledDocuments(): ControlledDocument[] {
  const out: ControlledDocument[] = [];
  const formats = new Set<string>();
  for (const d of documentRepository.getAll()) {
    if (!d.formatNo || d.obsoleteSince) continue;
    formats.add(documentKey(d.formatNo));
    out.push({ no: d.formatNo, title: d.name, revisionNo: String(d.revisionNo ?? ""), revisionDate: d.revisionDate ?? "" });
  }
  const add = (rows: LogSheetRow[], noKey: string, revisions: string[]) => {
    for (const row of rows) {
      const no = String(row[noKey] ?? "").trim();
      const title = String(row.description ?? "").replace(/\s+/g, " ").trim();
      if (!no || !title || formats.has(documentKey(no)) || /obsol/i.test(Object.values(row).join(" "))) continue;
      out.push({ no, title, ...lastRevision(row, revisions) });
    }
  };
  add(currentRows("sys-format-list"), "formatNumber", FORMAT_LIST_REVISION_KEYS);
  add(currentRows("sys-document-list"), "documentNumber", DOCUMENT_LIST_REVISION_KEYS);
  return out;
}

/** A document as his requests write it in "Current Document Title": the title, its number in brackets. */
export const documentOption = (d: ControlledDocument): string => `${d.title} (${d.no})`;

/** The document picked: only the whole option names one, so a title being typed fills nothing on the way. */
export function documentPicked(text: string, documents: ControlledDocument[] = controlledDocuments()): ControlledDocument | null {
  const t = text.trim().toLowerCase();
  return t ? (documents.find((d) => documentOption(d).toLowerCase() === t) ?? null) : null;
}

/** "01" → "02"; a revision that is no number has no next one. */
export const nextRevision = (rev: string): string => (/^\d+$/.test(rev.trim()) ? String(Number(rev) + 1).padStart(2, "0") : "");

// ---------------------------------------------------------------------------------------------------------------------
// the Change Request ID

/** The last number his paper requests reached in a year, before they were made here (06/15.11.2026). */
const ON_PAPER: Record<string, number> = { "2026": 6 };

const dotted = (iso: string): string => iso.split("-").reverse().join(".");

/** "07/30.12.2026": the next number of the request's year, and its date, as his requests write it. */
export function nextChangeRequestId(date: string, ids: string[]): string {
  const year = date.slice(0, 4);
  const last = ids.reduce((max, id) => {
    const m = /^\s*(\d+)\s*\/.*(\d{4})\s*$/.exec(id);
    return m && m[2] === year ? Math.max(max, Number(m[1])) : max;
  }, ON_PAPER[year] ?? 0);
  return `${String(last + 1).padStart(2, "0")}/${dotted(date)}`;
}

export const changeRequestIds = (isDemo: boolean): string[] =>
  recordRepository.queryUnscoped({ documentId: DOCUMENT_CHANGE_ID, isDemo }).map((r) => held((r.data as LogSheetData).header as Header, "changeRequestId"));

/** What a request started by hand says already: its number, its date and who approves, as on all six of his. */
export const newRequestHeader = (date: string, isDemo: boolean): Header => ({
  changeRequestId: nextChangeRequestId(date, changeRequestIds(isDemo)),
  dateOfChangeRequest: date,
  approvedByName: "Shail Patel",
  approvedByDesignation: "CEO",
});

// ---------------------------------------------------------------------------------------------------------------------
// the people

/** The people of his six requests, with the designation each is written with there. */
const DESIGNATIONS: Record<string, string> = {
  "kapila barad": "QA Manager",
  "ajay vaghela": "Flexo HOD",
  "vishnu jadav": "HOD- Flexible packaging",
  "bhupendra singh": "Sleeve Div -HOD",
  "shail patel": "CEO",
};

/** A name's designation: as his requests write it, else HR Master Data's, where one person alone has the name. */
export function designationOf(name: string): string {
  const n = name.replace(/\s+/g, " ").trim().toLowerCase();
  if (!n) return "";
  if (DESIGNATIONS[n]) return DESIGNATIONS[n];
  const people = hrMasterRepository.all().filter((p) => [p.fullName, ...(p.aliases ?? [])].some((x) => x.trim().toLowerCase() === n));
  return people.length === 1 ? people[0].designation : "";
}

// ---------------------------------------------------------------------------------------------------------------------
// the types of change and their words

export const CHANGE_KINDS = [
  { id: "pouch-machine", label: "New pouch machine", machine: true },
  { id: "gravure-machine", label: "New gravure printing machine", machine: true },
  { id: "cutting-machine", label: "New sheet cutting machine", machine: true },
  { id: "other-machine", label: "Other new machine", machine: true },
  { id: "customer-audit", label: "Procedure changed after a customer audit", machine: false },
  { id: "system-app", label: "Procedure changed for the Inventory / BOM app", machine: false },
] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number]["id"];

export const isMachineKind = (kind: ChangeKind | ""): boolean => CHANGE_KINDS.some((k) => k.id === kind && k.machine);

/** The machine a request is for. */
export interface ChangeMachine {
  no: string;
  description: string;
  manufacturer: string;
  model: string;
  country: string;
  department: string;
  /** YYYY-MM-DD, or "". */
  installed: string;
}
export const NO_MACHINE: ChangeMachine = { no: "", description: "", manufacturer: "", model: "", country: "", department: "", installed: "" };

/** A line of F/MNT/01 as the request's machine; the list's "NA" and "-" are left out. */
export function machineFromList(m: Machine): Omit<ChangeMachine, "installed"> {
  const said = (v: string) => (/^(na|n\/a|nil|none|-+)$/i.test(v.trim()) ? "" : v.trim());
  return { no: machineKey(m.machineNo) || m.machineNo, description: said(m.description), manufacturer: said(m.manufacturer), model: said(m.model), country: said(m.countryOfOrigin), department: said(m.department) };
}

/** The type of change a machine's description points to. */
export function kindForMachine(description: string): ChangeKind {
  if (/zip|pouch/i.test(description)) return "pouch-machine";
  if (/gravure/i.test(description)) return "gravure-machine";
  if (/sheet cut|sleeve cut/i.test(description)) return "cutting-machine";
  return "other-machine";
}

/** The type of change one document alone stands for: the two procedures his requests revise. */
export function kindForDocument(no: string): ChangeKind | "" {
  const key = documentKey(no);
  return key === "FLXPROMKT03" ? "customer-audit" : key === "FLXPROPRD01" ? "system-app" : "";
}

/** The seven answers: [response, impact] in the order the paper asks them. */
const analysis = (rows: [string, string][]): Header =>
  Object.fromEntries(rows.flatMap(([response, impact], i) => [[`response${i + 1}`, response], [`impact${i + 1}`, impact]]));

const joined = (parts: string[]): string => parts.filter(Boolean).join(", ");

interface MachineWords {
  /** What it is for, after the department: " to increase stand-up zipper pouch capacity". */
  purpose: string;
  /** The documents after the equipment list (line 1), without their numbers. */
  documents: string[];
  close: string;
  reason: string;
  analysis: [string, string][];
  comments: string;
}

const COMPLETE = "Existing documents must reflect the new equipment so that hazard control, maintenance, cleaning and training remain complete and current.";
const INSPECTED = "Machine to be inspected after installation (no loose parts, swarf or debris; guards fitted) and cleared by QA through a documented line clearance.";
const NEW_WI = "to be raised through a separate change request (New Document Introduction).";

const imported = (m: ChangeMachine): boolean => !!m.country && !/india/i.test(m.country);

function machineWords(kind: ChangeKind, m: ChangeMachine): MachineWords {
  const dept = m.department || "Production";
  const reviewed: [string, string] = ["Yes", "Reviewed by Production, Maintenance, QA and PSTL."];
  const capital: [string, string] = ["Yes", "Capital approval obtained for machine purchase and installation."];
  if (kind === "pouch-machine") {
    const zip = /zip/i.test(m.description);
    const pouches = zip ? "stand-up zipper pouch" : "pouch";
    const machine = zip ? "Standy Zipper pouch machine" : "pouch machine";
    return {
      purpose: ` to increase ${pouches} capacity`,
      documents: [
        `Plant Layout – show ${m.no} location in the ${dept} department, material / personnel flow and segregation.`,
        `Process Flow Diagram and Hazard & Risk Analysis – include the new machine at the pouching step; assess physical (foreign body, metal / brittle parts), chemical (lubricants) and quality hazards (seal strength, ${zip ? "zipper fitment, " : ""}pouch dimensions).`,
        `Preventive Maintenance Schedule & Cleaning Schedule – include ${m.no} (sealing jaws, ${zip ? "zipper applicator, " : ""}cutters, guides).`,
        `Glass, Brittle Plastic & Hard Plastic Register – add ${m.no} items (gauges, display covers, panels, guards).`,
        `Training Matrix – operator, maintenance and QC training on ${m.no}.`,
      ],
      close: `Work Instruction / SOP for operation and changeover of the ${machine} to be reviewed for ${m.no}; if not covered, a new WI ${NEW_WI}`,
      reason: `Existing ${pouches} capacity is not sufficient to meet current and projected customer order volumes. ${m.no} will increase output, reduce delivery lead time and reduce dependence on overtime / outsourcing. ${COMPLETE}`,
      analysis: [
        ["Yes", `Required for ${pouches} capacity enhancement to meet customer demand.`],
        ["Yes", `Production (${dept}), Maintenance, QA/QC, Stores, HR (training), EHS.`],
        reviewed,
        ["Yes", `Direct impact on seal strength${zip ? ", zipper fitment" : ""} and pouch dimensions; controlled by trial run, seal strength${zip ? ", zipper" : ""} and dimensional checks before release.`],
        ["Improvement", `Automated machine expected to give consistent sealing${zip ? " and zipper fitment" : ""} with fewer rejections.`],
        ["Simplify", "Higher output with less manual handling; new PM and cleaning tasks added."],
        capital,
      ],
      comments: `Hazard & risk analysis to be reviewed for ${m.no} before production use. ${INSPECTED} Only food-grade lubricants to be used where there is risk of product contact. Trial run samples to be approved for seal strength, ${zip ? "zipper opening / closing, " : ""}dimensions and print registration before release. Operators to be trained and training records kept.`,
    };
  }
  if (kind === "gravure-machine") {
    return {
      purpose: " to add in-house gravure printing (new process, solvent-based inks)",
      documents: [
        `Plant Layout – show ${m.no} location, ink / solvent storage and handling area, cylinder storage, material / personnel flow and segregation.`,
        "Process Flow Diagram and Hazard & Risk Analysis – add gravure printing step; assess physical (doctor blade fragments, metal / brittle parts), chemical (solvent retention, ink set-off / migration, lubricants) and quality hazards (colour, registration, print defects); review CCP / CCM for printing.",
        `Preventive Maintenance Schedule & Cleaning Schedule – include ${m.no} (doctor blades, ink trays, impression rollers, drying hoods).`,
        `Glass, Brittle Plastic & Hard Plastic Register and Doctor Blade / Sharps control register – add ${m.no} items.`,
        "Approved ink & solvent list, MSDS and solvent retention test procedure – update for gravure inks and solvents.",
        `Training Matrix – operator, maintenance and QC training on ${m.no}, including safe handling of flammable solvents.`,
      ],
      close: `New Work Instruction / SOP for gravure printing, cylinder handling and changeover on ${m.no} ${NEW_WI}`,
      reason:
        "The company needs in-house gravure printing capability for pouch jobs to meet customer requirements for print quality on long-run jobs, reduce dependence on outsourced printing and shorten delivery lead time. Existing documents must reflect the new equipment and the new gravure process so that hazard control, maintenance, cleaning and training remain complete and current.",
      analysis: [
        ["Yes", "Required for in-house gravure printing capability and print quality."],
        ["Yes", `Production (${dept} / Printing), Maintenance, QA/QC, Stores, Purchase, HR (training), EHS.`],
        ["Yes", "Reviewed by Production, Maintenance, QA, EHS and PSTL."],
        ["Yes", "Impacts colour, registration and solvent retention; controlled by trial run approval and solvent retention test before release."],
        ["Improvement", "Gravure printing expected to give better print quality and consistency for long runs."],
        ["Complicate", "Adds solvent ink handling, cylinder and doctor blade control; managed through SOP, training and HARA."],
        ["Yes", `Capital approval obtained for machine ${imported(m) ? "import, " : ""}purchase and installation.`],
      ],
      comments:
        "HARA to be reviewed for the gravure printing step (incl. printing CCP / CCM) before production use. Machine to be inspected after installation (no loose parts, swarf or debris; guards fitted) and cleared by QA line clearance. Doctor blades controlled through issue / return and breakage register. Only approved inks / solvents suitable for end use; solvent retention tested and within limit before release. Food-grade lubricants where product contact is possible. Earthing, fire protection and ventilation for flammable solvents verified by EHS. Trial run samples approved for colour, registration and print quality. Operators trained and records kept.",
    };
  }
  if (kind === "cutting-machine") {
    return {
      purpose: " for cutting of shrink sleeves supplied in cut form",
      documents: [
        `Plant Layout – show ${m.no} location in the sleeve manufacturing area, material / personnel flow and segregation.`,
        `Process Flow Diagram and Hazard & Risk Analysis (Shrink Sleeve) – include ${m.no} at the Cutting step (cut form); assess physical (blade fragments, metal / brittle parts), chemical (lubricants) and quality hazards (cut length, squareness, sleeve count, edge quality).`,
        `Preventive Maintenance Schedule & Cleaning Schedule – include ${m.no} (cutting blade, feed rollers, sensors, guards).`,
        `Glass, Brittle Plastic & Hard Plastic Register and Blade / Sharps control register – add ${m.no} items (blades, display cover, panels, guards).`,
        `Training Matrix – operator, maintenance and QC training on ${m.no}, including safe blade change.`,
      ],
      close: `Work Instruction / SOP for sleeve cutting to be reviewed for ${m.no}; if not covered, a new WI ${NEW_WI}`,
      reason: `Shrink sleeves required by customers in cut form need consistent cut length and higher cutting output than the existing arrangement provides. ${m.no} will improve cut accuracy, increase output and reduce manual handling and rejection at the cutting stage. ${COMPLETE}`,
      analysis: [
        ["Yes", "Required for accurate cutting and capacity for cut-form shrink sleeves."],
        ["Yes", `Production (${dept}), Maintenance, QA/QC, Stores, HR (training), EHS.`],
        reviewed,
        ["Yes", "Direct impact on cut length, squareness, edge quality and sleeve count; controlled by trial run and dimensional checks before release."],
        ["Improvement", "Machine cutting expected to give consistent cut length and fewer rejections than the existing method."],
        ["Simplify", "Less manual handling and higher output; new PM, cleaning and blade control tasks added."],
        capital,
      ],
      comments: `Hazard & risk analysis for the Cutting step to be reviewed for ${m.no} before production use. ${INSPECTED} Cutting blades to be controlled through a blade issue / return and breakage register; any broken blade to be fully accounted for before product release. Only food-grade lubricants where there is risk of product contact. Trial run samples to be approved for cut length, squareness, edge quality and count before release. Operators to be trained, including safe blade change, and training records kept.`,
    };
  }
  // Any other machine: only what his four machine requests all say. What it is for and how it touches the product are the
  // requester's to write, so those answers stay blank.
  return {
    purpose: "",
    documents: [
      `Plant Layout – show ${m.no} location, material / personnel flow and segregation.`,
      "Process Flow Diagram and Hazard & Risk Analysis – include the new machine; assess physical, chemical and quality hazards.",
      `Preventive Maintenance Schedule & Cleaning Schedule – include ${m.no}.`,
      `Glass, Brittle Plastic & Hard Plastic Register – add ${m.no} items.`,
      `Training Matrix – operator, maintenance and QC training on ${m.no}.`,
    ],
    close: `Work Instruction / SOP to be reviewed for ${m.no}; if not covered, a new WI ${NEW_WI}`,
    reason: COMPLETE,
    analysis: [["", ""], ["Yes", `Production (${dept}), Maintenance, QA/QC, Stores, HR (training), EHS.`]],
    comments: `Hazard & risk analysis to be reviewed for ${m.no} before production use. ${INSPECTED} Only food-grade lubricants to be used where there is risk of product contact. Operators to be trained and training records kept.`,
  };
}

/** What the machine is, as a request names it: the list's "Standy Zipper" is a machine. */
const machineName = (m: ChangeMachine): string => (!m.description ? "machine" : /machine/i.test(m.description) ? m.description : `${m.description} machine`);

function machineChange(kind: ChangeKind, m: ChangeMachine, equipment: ControlledDocument): Header {
  const w = machineWords(kind, m);
  const name = machineName(m);
  const model = m.model && `Model ${m.model}`;
  const origin = m.country && `Country of origin: ${m.country}`;
  const made = joined([m.manufacturer, model, origin && `${origin}${imported(m) ? ", imported" : ""}`]);
  const line = joined([m.manufacturer, model, name, origin, m.department && `Department: ${m.department}`, m.installed && `installed ${dotted(m.installed)}`]);
  const documents = [`List of Machines & Equipment – add ${m.no} (${line}).`, ...w.documents];
  return {
    currentDocumentTitle: "Master List of Equipment (and linked documents listed under “Description of change”)",
    currentDocumentNo: equipment.no,
    currentRevisionNo: equipment.revisionNo,
    currentDate: equipment.revisionDate,
    documentTitle: `Master List of Equipment (updated for ${m.no} – ${name}) and linked documents`,
    // The list takes a new line, not a new revision: his four machine requests keep F/MNT/01 at 00 of 01.12.2021.
    documentNo: equipment.no,
    revisionNo: equipment.revisionNo,
    effectiveDate: equipment.revisionDate,
    descriptionOfChange: [
      `Installation and commissioning of one new ${name}, Machine No. ${m.no}${made ? ` (${made})` : ""}${m.department ? `, in the ${m.department} department` : ""}${w.purpose}.${m.installed ? ` Installation date: ${dotted(m.installed)}.` : ""} The following documents shall be updated:`,
      ...documents.map((d, i) => `${i + 1}. ${d}`),
      w.close,
    ].join("\n"),
    reasonForChange: w.reason,
    ...analysis(w.analysis),
    pstlComments: w.comments,
    requestSource: "Internal Department",
  };
}

function procedureChange(kind: ChangeKind, h: Header): Header {
  const no = held(h, "currentDocumentNo");
  const title = held(h, "documentTitle") || held(h, "currentDocumentTitle").replace(/\s*\([^()]*\)\s*$/, "");
  const from = held(h, "currentRevisionNo");
  const to = held(h, "revisionNo");
  const revision = `Revision of the ${title} (${no})${from && to ? ` from Rev. ${from} to Rev. ${to}` : ""}`;
  const old = from ? `the obsolete Rev. ${from}` : "the obsolete revision";
  if (kind === "system-app") {
    const flexo = documentKey(no) === "FLXPROPRD01";
    return {
      descriptionOfChange: [
        `${revision} to introduce the Inventory app and the BOM (Bill of Materials) connectivity app. Changes made:`,
        `1. Material requisition, issue and return${flexo ? " for the Flexo department" : ""} to be recorded through the Inventory app in place of manual registers.`,
        "2. Job-wise BOM linked to the job card through the BOM connectivity app, so required substrate, ink, plates and packing materials are issued against the approved BOM.",
        "3. Stock levels, consumption and wastage to be monitored through the app; job-wise material reconciliation updated.",
        "4. Responsibilities defined for app entries (Production / Stores) and approval of BOM (Planning / QA); traceability of lot numbers maintained through the app.",
        "5. Back-up and access control of app data and the manual fallback in case of system failure added; users to be trained and training records kept.",
      ].join("\n"),
      reasonForChange: `System updating: the Inventory app and BOM connectivity app have been introduced to replace manual material registers. The procedure must reflect the new system so that material issue, consumption, reconciliation and traceability are recorded and controlled in the same way${flexo ? " across the Flexo department" : ""}.`,
      ...analysis([
        ["Yes", "Required to align the procedure with the new Inventory and BOM apps."],
        ["Yes", `Production${flexo ? " (Flexo)" : ""}, Stores, Planning, QA/QC, IT.`],
        ["Yes", "Reviewed by Production, Stores, Planning, IT, QA and PSTL."],
        ["No", "No direct impact on the product; improves correct material issue and traceability."],
        ["Improvement", "Correct material issue against BOM and faster traceability."],
        ["Simplify", "Fewer manual registers; real-time stock and consumption data."],
        ["Yes", "Approved by management as part of the system upgrade."],
      ]),
      pstlComments:
        "Traceability of materials from receipt to finished job to be maintained through the app; a traceability test to be carried out after go-live to confirm it. Data back-up and the manual fallback to be in place before go-live. Users to be trained and training records kept. Revised procedure to be issued and the obsolete revision withdrawn.",
      requestSource: "Internal Department",
    };
  }
  if (kindForDocument(no) === "customer-audit") {
    return {
      descriptionOfChange: [
        `${revision} to add root cause analysis (RCA) investigation tools. Changes made:`,
        "1. RCA section added – the tools to be used for complaint investigation: 5-Why analysis, Fishbone (Ishikawa) diagram covering Man, Machine, Method, Process for repeat or major complaints.",
        "2. Criteria added for selecting the RCA tool based on the severity and recurrence of the complaint.",
        "3. Complaint investigation record / CAPA format updated to capture the RCA, correction, corrective action, responsibility, target date and effectiveness verification.",
        "4. Responsibility defined for the cross-functional investigation team (Marketing, Production, QA/QC) and for the final review of the RCA by QA.",
        "5. Training to be given to Marketing, Production and QA/QC personnel on the revised procedure and RCA tools; training records to be kept.",
      ].join("\n"),
      reasonForChange:
        "Customer audit raised a non-conformity: the customer complaint procedure did not define how root cause analysis is carried out, so complaint investigations did not consistently identify the true root cause or prevent recurrence. Adding defined RCA tools to the SOP closes the customer audit NC and makes complaint corrective actions effective.",
      ...analysis([
        ["Yes", "Required to close the customer audit NC and meet BRCGS PM requirements for complaint handling and root cause analysis."],
        ["Yes", "Marketing, Production, QA/QC."],
        ["Yes", "Reviewed by Marketing, Production, QA and PSTL."],
        ["Yes", "Indirect; better RCA prevents repeat complaints and improves product quality."],
        ["Improvement", "Structured RCA gives effective corrective action and fewer repeat complaints."],
        ["Simplify", "Defined tools and formats make investigation consistent and easier to review."],
        ["Yes", "Reviewed and approved as part of the customer audit NC closure."],
      ]),
      pstlComments: `Revised procedure to be issued and ${old} withdrawn from all points of use. Relevant personnel to be trained on the RCA tools before the effective date. Open complaints to be investigated using the revised RCA method. QA to verify the effectiveness of complaint corrective actions and review complaint trends in the management review. Customer audit NC to be closed with the revised SOP and training records as evidence.`,
      requestSource: "Audit Observation",
    };
  }
  // Another procedure after a customer audit: what the audit found and what was changed are the requester's to write.
  return {
    descriptionOfChange: `${revision} to close a customer audit non-conformity. Changes made:\n1. `,
    reasonForChange: "Customer audit raised a non-conformity: ",
    ...analysis([["Yes", "Required to close the customer audit NC."]]),
    pstlComments: `Revised procedure to be issued and ${old} withdrawn from all points of use. Relevant personnel to be trained before the effective date. Customer audit NC to be closed with the revised procedure and training records as evidence.`,
    requestSource: "Audit Observation",
  };
}

/** F/MNT/01 as the documents list it; its issued number and revision where this account does not see the format. */
function equipmentList(documents: ControlledDocument[]): ControlledDocument {
  return documents.find((d) => documentKey(d.no) === "FMNT01") ?? { no: "F/MNT/01", title: "Master List of Equipment", revisionNo: "00", revisionDate: "2021-12-01" };
}

/**
 * The boxes a type of change fills, or null while it cannot be written: a machine without its number, a procedure not
 * picked yet. A box it has nothing to say on is not among them.
 */
export function changeWords(kind: ChangeKind | "", header: Header, machine: ChangeMachine, documents: ControlledDocument[] = controlledDocuments()): Header | null {
  if (!kind) return null;
  const ready = isMachineKind(kind) ? !!machine.no.trim() : !!held(header, "currentDocumentNo");
  if (!ready) return null;
  const words = isMachineKind(kind) ? machineChange(kind, machine, equipmentList(documents)) : procedureChange(kind, header);
  return Object.fromEntries(Object.entries({ requestType: "Existing Document Change", ...words }).filter(([, v]) => v));
}

/**
 * The words put in the boxes. A blank box, or one still holding what the last pick put there (`last`), takes the new words;
 * a box a person has written in keeps theirs and is named in `kept`, to be replaced only when they say so. What the last
 * pick wrote and this one does not say goes with it.
 */
export function withChangeWords(header: Header, words: Header, last: Header = {}): { header: Header; kept: string[] } {
  const next = { ...header };
  const kept: string[] = [];
  for (const [key, value] of Object.entries(last)) if (!(key in words) && held(header, key) === value.trim()) next[key] = "";
  for (const [key, value] of Object.entries(words)) {
    const now = held(header, key);
    if (!now || now === (last[key] ?? "").trim()) next[key] = value;
    else if (now !== value.trim()) kept.push(key);
  }
  return { header: next, kept };
}

/**
 * What picking the current document put in the boxes `words` is about to write, itself included: the system's words, not a
 * person's. The boxes `words` does not write (the document's own number under a procedure's words) stay as they are.
 */
export function wordsOfPicked(header: Header, words: Header, documents: () => ControlledDocument[] = controlledDocuments): Header {
  const title = held(header, "currentDocumentTitle");
  const fill = documentChangeFill(DOCUMENT_CHANGE_ID, "currentDocumentTitle", title, { requestType: held(header, "requestType") }, documents);
  return fill ? Object.fromEntries(Object.entries({ currentDocumentTitle: title, ...fill }).filter(([k]) => k in words)) : {};
}

/**
 * What a box written on F/SYS/03 brings with it: the document picked in Current Document Title its number, revision and
 * dates, and the words of the change where the document stands for one; a name its designation. Null for any other box.
 */
export function documentChangeFill(documentId: string, key: string, value: string, header: Header, documents: () => ControlledDocument[] = controlledDocuments): Header | null {
  if (documentId !== DOCUMENT_CHANGE_ID) return null;
  if (key === "requestedByName" || key === "approvedByName") {
    const designation = designationOf(value);
    return designation ? { [key === "requestedByName" ? "requestedByDesignation" : "approvedByDesignation"]: designation } : null;
  }
  if (key === "requestType") {
    // Not applicable to a new document; a document taken out has no new revision.
    if (value === "New Document Introduction") return { currentDocumentTitle: "", currentDocumentNo: "", currentRevisionNo: "", currentDate: "", revisionNo: "00" };
    if (value === "Existing Document Removal") return { revisionNo: "", effectiveDate: "" };
    return null;
  }
  if (key !== "currentDocumentTitle" || held(header, "requestType") === "New Document Introduction") return null;
  const all = documents();
  const doc = documentPicked(value, all);
  if (!doc) return null;
  const removal = held(header, "requestType") === "Existing Document Removal";
  const picked: Header = {
    currentDocumentNo: doc.no,
    currentRevisionNo: doc.revisionNo,
    currentDate: doc.revisionDate,
    documentTitle: doc.title,
    documentNo: doc.no,
    revisionNo: removal ? "" : nextRevision(doc.revisionNo),
    effectiveDate: "",
  };
  if (removal) return picked;
  const before = changeWords(kindForDocument(held(header, "currentDocumentNo")), header, NO_MACHINE, all) ?? {};
  const words = changeWords(kindForDocument(doc.no), { ...header, ...picked }, NO_MACHINE, all) ?? {};
  const next = withChangeWords({ ...header, ...picked }, words, before).header;
  return Object.fromEntries(Object.entries({ ...next, ...picked }).filter(([k, v]) => v !== header[k]));
}
