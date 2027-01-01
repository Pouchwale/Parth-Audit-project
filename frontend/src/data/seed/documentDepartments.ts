// WHICH DEPARTMENT OWNS WHICH DOCUMENT — with no imports at all, so the same
// file is read by the browser (data/seed/departments.ts re-exports it) and by
// the server, which keeps a department's records to that department's
// accounts when it hands out the stored data (backend/index.ts, REQUIREMENTS
// §40 and §55). One list, so the two can never disagree.

/**
 * The ten departments on the company's master list, as the app names them —
 * kept here, with no imports, so the server names them the same way (an
 * escalation reads "Human Resources (…)", never "HR (…)", REQUIREMENTS §75).
 * data/seed/departments.ts hands this very list on as DEPARTMENTS.
 */
export const PLANT_DEPARTMENTS: readonly { readonly id: string; readonly code: string; readonly name: string; readonly formatPrefix: string }[] = [
  { id: "dept-sys", code: "SYS", name: "System / Management", formatPrefix: "F-SYS" },
  { id: "dept-mkt", code: "MKT", name: "Marketing", formatPrefix: "F-MKT" },
  { id: "dept-pur", code: "PUR", name: "Purchase", formatPrefix: "F-PUR" },
  { id: "dept-str", code: "STR", name: "Store", formatPrefix: "F-STR" },
  { id: "dept-qc", code: "QC", name: "Quality Control", formatPrefix: "F-QC" },
  { id: "dept-qa", code: "QA", name: "Quality Assurance", formatPrefix: "F-QA" },
  { id: "dept-prd", code: "PRD", name: "Production", formatPrefix: "F-PRD" },
  { id: "dept-mnt", code: "MNT", name: "Maintenance", formatPrefix: "F-MNT" },
  { id: "dept-hr", code: "HR", name: "Human Resources", formatPrefix: "F-HR" },
  { id: "dept-disp", code: "DISP", name: "Dispatch", formatPrefix: "F-DISP" },
];

/** The codes of the ten departments on the company's master list. */
export const DEPARTMENT_CODE_LIST: readonly string[] = PLANT_DEPARTMENTS.map((d) => d.code);

// WHICH DEPARTMENT OWNS EACH OF THIS SYSTEM'S DOCUMENTS.
//
// Kept here, in one auditable place, rather than as a field on each of the
// definitions: every line can be checked against the master list in one read.
// Where the document has a format number the department follows from it and
// the reason is that number. The formats this system holds that are still
// "TO BE CONFIRMED" on the master list are assigned to the department that
// owns the process, with the reason stated — to be confirmed with the MR like
// every other TBC in docs/REQUIREMENTS.md.
export const DOCUMENT_DEPARTMENTS: Record<string, string> = {
  // --- Human Resources: the pest control file (F-HR-17 and F-HR-18 on the master list, and what is filed with them)
  "daily-pest-monitoring": "HR", // F/HR/17 on the list
  "fly-catcher": "HR", // F/HR/18 on the list
  "service-report-rodent": "HR", // TBC — the provider's visit reports are filed with F-HR-17/18
  "service-report-general": "HR", // TBC — as above
  "service-report-fly": "HR", // TBC — as above
  "pest-responsibilities": "HR", // TBC — the site/provider responsibilities behind the pest control file
  "training-record": "HR", // TBC — training is HR's (F-HR-05..F-HR-12)
  "chemical-master": "HR", // TBC — the pesticide application chart the pest control file works to
  "gurudev-insecticide-licence": "HR", // TBC — the provider's licence, held in the pest control file

  // --- Human Resources: the department's own formats (F-HR-01 … F-HR-22 on the master list; REQUIREMENTS §46)
  "hr-competence": "HR", // F/HR/01
  "hr-competence-criteria": "HR", // F/HR/02
  "hr-skill-matrix": "HR", // F/HR/03
  "hr-pre-employment-health": "HR", // F/HR/04
  "hr-induction-staff": "HR", // F/HR/05
  "hr-induction-operators": "HR", // F/HR/06
  "hr-job-responsibility": "HR", // F/HR/07
  "hr-training-needs": "HR", // F/HR/08
  "hr-training-calendar": "HR", // F/HR/09
  "hr-training-imparted": "HR", // F/HR/10
  "hr-training-effectiveness": "HR", // F/HR/11
  "hr-training-feedback": "HR", // F/HR/12
  "hr-mobile-authorization": "HR", // F/HR/13
  "hr-visitor-health": "HR", // F/HR/14
  "hr-gmp-checklist": "HR", // F/HR/19
  "hr-psc-survey": "HR", // F/HR/20
  "hr-psc-survey-analysis": "HR", // F/HR/21
  "hr-hygiene-report": "HR", // F/HR/22
  "hr-daily-cleaning": "HR", // F/HR/15 (REQUIREMENTS §86)
  "hr-monthly-cleaning": "HR", // F/HR/16 (REQUIREMENTS §86)

  // --- Purchase: the contract with the service provider
  "service-agreement": "PUR", // TBC — Purchase signs it (Manager, Purchase) and owns F-PUR-06, service provider performance

  // --- Marketing: customer complaints
  "capa-customer-complaint": "MKT", // F/MKT/05 on the list
  "capa-complaint-ack": "MKT", // F-MKT-06 "Complaint Acknowldgement form" on the list (the form itself is headed QA-CAF-00)
  // --- Marketing's own module (REQUIREMENTS §77)
  "mkt-customer-feedback": "MKT", // F/MKT/01
  "mkt-feedback-analysis": "MKT", // F/MKT/02
  "mkt-complaint-trend": "MKT", // F/MKT/04

  // --- Quality Assurance: the internal inspection findings
  "gap-inspection": "QA", // TBC — an internal findings/corrective-action report, QA's to close out

  // --- Quality Control: the lamination and inspection registers
  "qc-viscosity": "QC", // F-QC-30
  "qc-adhesive-mixing": "QC", // F-QC-32
  "qc-temperature": "QC", // F-QC-40.C
  "qc-curing-time": "QC", // F-QC-41 (REQUIREMENTS §410)
  "qc-inspection-pouching": "QC", // F/QC/37
  "qc-inspection-sb-lamination": "QC", // F/QC/36 (REQUIREMENTS §86)
  "qc-inspection-slitting": "QC", // F/QC/35
  "qc-inspection-printed-film": "QC", // F/QC/34
  "qc-inprocess-printing": "QC", // F/QC/13
  "qc-weight-scale-calibration": "QC", // F-QC-12 on the list
  "qc-gsm-plate-calibration": "QC", // F-QC-11 on the list
  // --- Quality Control: the formats supplied on 18-Sep-2026 (REQUIREMENTS §57).
  // Listed here whether or not the format number resolves on its own: the two
  // Gujarati clearance checklists print no number at all, and a number that
  // resolves to nothing would put a document in front of every department.
  "qc-bopp-film": "QC", // F/QC/01
  "qc-incoming-lamination-film": "QC", // F/QC/33 (REQUIREMENTS §86)
  "qc-corrugated-box": "QC", // F/QC/02
  "qc-label-stock": "QC", // F/QC/03
  "qc-paper-core": "QC", // F/QC/04
  "qc-pvc-pet-film": "QC", // F/QC/05
  "qc-offset-ink": "QC", // F/QC/18
  "qc-duplex-board": "QC", // F/QC/19
  "qc-kraft-paper": "QC", // F/QC/20
  "qc-flexo-ink": "QC", // F/QC/21
  "qc-lamination-adhesive-inspection": "QC", // F/QC/21
  "qc-side-pasting-adhesive": "QC", // F/QC/22
  "qc-starch-powder": "QC", // F/QC/23
  "qc-sheet-pasting-powder": "QC", // F/QC/24
  "qc-line-clearance-printing": "QC", // F/QC/15-A
  "qc-line-clearance-punching": "QC", // F/QC/15-B
  "qc-line-clearance-qc-machine": "QC", // F/QC/15-C
  "qc-line-clearance-qc-manual": "QC", // F/QC/15-D
  "qc-line-clearance-slitting": "QC", // F/QC/15-E
  "qc-line-clearance-sleeve-gluing": "QC", // F/QC/15-F
  "qc-line-clearance-sleeve-cutting": "QC", // F/QC/15-G
  "qc-line-clearance-materials": "QC", // TO BE CONFIRMED (Gujarati form)
  "qc-line-clearance-quality": "QC", // TO BE CONFIRMED (Gujarati form)
  "qc-calibration-master-list": "QC", // F/QC/08
  "qc-coa-label": "QC", // F/QC/06
  "qc-coa-sleeve": "QC", // F/QC/07
  "qc-coa-corrugated": "QC", // F/QC/25
  "qc-obsolete-artwork": "QC", // F/QC/16
  "qc-printing-aids-destruction": "QC", // F/QC/20
  "qc-camera-challenge-test": "QC", // F: QA/PRO/FL/CCT/01
  "qc-tolerance-card-nivea": "QC", // F-QC-19
  "qc-test-reliability-label": "QC", // F-QC-14, its Label sheet
  "qc-test-reliability-sleeve": "QC", // F-QC-14, its Sleeve sheet
  "qc-test-reliability-pouch": "QC", // F-QC-14, its Pouch sheet (REQUIREMENTS §465)
  "qc-temperature-humidity": "QC", // F-QC-40.A
  "qc-temperature-sleeve": "QC", // F-QC-40.B
  "qc-portable-items": "QC", // F/QC/42 (REQUIREMENTS §341)
  "qc-ruler-verification": "QC", // F/QC/17, the 600 mm scale
  "qc-ruler-verification-300": "QC", // F/QC/17, the 300 mm scale
  "qc-analysis-report": "QC", // F/QC/29
  "qc-utility-test-report": "QC", // F/QC/29 (on the MOM format)
  "qc-minutes-of-meetings": "QC", // F/QC/30

  "soc-labels": "QC", // F/QC-09
  "soc-flexible-packaging": "QC", // F/QC-38
  "soc-shrink-sleeves": "QC", // F/QC-10

  // --- Production (REQUIREMENTS §91): the two lamination records and the seven papers of 06-Oct-2026. Their
  // numbers give the department already; listed so the activity log, which names a document by its id alone,
  // files their lines under PRD as well.
  "prd-alc-production": "PRD", // F-PRD-18
  "prd-process-parameter": "PRD", // F-PRD-19 (the paper of 06-Oct-2026 confirms the master list's number)
  "prd-slitting-alc": "PRD", // F-PRD-20
  "prd-pouching-line-clearance": "PRD", // F/PRD/21
  "prd-doctoring-alc": "PRD", // F-PRD-26
  "prd-seaming-logbook": "PRD", // F-PRD-06 (REQUIREMENTS §327)
  "prd-cutting-logbook": "PRD", // F-PRD-07
  "prd-rewinding-logbook": "PRD", // F-PRD-27
  "prd-sleeve-slitting-logbook": "PRD", // F-PRD-28
  "prd-ss-adhesive-mixing": "PRD", // F/PRD/30 (REQUIREMENTS §332)
  "prd-ink-formulation": "PRD", // F-PRD-17
  "prd-surgical-blade": "PRD", // F/PRD/11
  "prd-sharp-object-issue": "PRD", // F/PRD/10
  "prd-pouching-blade": "PRD", // F/PRD/22
  "prd-pouching-cutter-issue": "PRD", // F/PRD/23
  "prd-pouch-scissor-issue": "PRD", // F/PRD/10A (REQUIREMENTS §454)
  "prd-pouch-safety-cutter-issue": "PRD", // F/PRD/10B (REQUIREMENTS §454)
  "prd-slitting-blade": "PRD", // F/PRD/24
  "prd-label-sleeve-blade": "PRD", // F/PRD/12

  // --- Purchase, Store and Dispatch (REQUIREMENTS §68, §71, §70). Their format
  // numbers already give the department, but the activity log names a document
  // by its id alone (utils/activityLog.ts), so until §74 every line written on
  // one of these was filed under no department at all — invisible to that
  // department's own accounts.
  "pur-supplier-registration": "PUR", // F/PUR/01
  "pur-supplier-audit-report": "PUR", // F/PUR/02
  "pur-approved-suppliers": "PUR", // F/PUR/03
  "pur-supplier-performance": "PUR", // F/PUR/05
  "pur-service-provider-performance": "PUR", // F/PUR/06
  "str-incoming-material-vehicle": "STR", // F/STR/01
  "str-sharp-metal-objects": "STR", // F/STR/02
  "str-scissor-issuance": "STR", // F/STR/02A (REQUIREMENTS §332)
  "str-tio2-blade-issuance": "STR", // F/STR/02B
  "str-safety-cutter-issuance": "STR", // F/STR/02C
  "disp-safe-transporter-agreement": "DISP", // F/DISP/01
  "disp-container-stuffing": "DISP", // F/DISP/02
  "disp-vehicle-cleaning": "DISP", // F/DISP/04 (REQUIREMENTS §86)

  // --- Maintenance (REQUIREMENTS §74)
  "mnt-equipment-list": "MNT", // F/MNT/01
  "mnt-pm-record": "MNT", // F/MNT/02
  "mnt-yearly-pm-schedule": "MNT", // F/MNT/03
  "mnt-daily-health": "MNT", // F/MNT/04
  "mnt-breakdown-memo": "MNT", // F/MNT/05 — slip (1), REQUIREMENTS §82
  "mnt-breakdown-clearance": "MNT", // F/MNT/05 — slip (2), REQUIREMENTS §82
  "mnt-breakdown-record": "MNT", // F/MNT/06
  "mnt-temporary-engineering": "MNT", // F/MNT/07 (REQUIREMENTS §82)
  "mnt-new-equipment": "MNT", // F/MNT/08
  "mnt-glass-breakage": "MNT", // F/MNT/09
  "mnt-wooden-articles": "MNT", // F/MNT/10 (REQUIREMENTS §82)
  "mnt-lux-level": "MNT", // F/MNT/11

  // --- System / Management (REQUIREMENTS §76). Their numbers give the
  // department already; listed so the activity log, which names a document by
  // its id alone, files their lines under SYS as well.
  "sys-document-list": "SYS", // F/SYS/01
  "sys-format-list": "SYS", // F/SYS/02
  "sys-document-change": "SYS", // F/SYS/03
  "sys-mrm-record": "SYS", // F/SYS/04
  "sys-mrm-agenda": "SYS", // F/SYS/04-A
  "sys-audit-schedule": "SYS", // F/SYS/05
  "sys-audit-plan": "SYS", // F/SYS/06
  "sys-audit-risk": "SYS", // F/SYS/07
  "sys-audit-findings": "SYS", // F/SYS/08
  "sys-audit-nc": "SYS", // F/SYS/10
  "sys-nc-car": "SYS", // F/SYS/11
  "sys-hara-monthly": "SYS", // F/SYS/12
  "sys-mock-recall": "SYS", // F/SYS/13
  "sys-backward-trace": "SYS", // F/SYS/14
  "sys-forward-trace": "SYS", // F/SYS/15
  "sys-objectives": "SYS", // F/SYS/16
  "sys-site-security": "SYS", // F/SYS/17
  "sys-legal-requirements": "SYS", // F/SYS/18 (REQUIREMENTS §490)
  "sys-brcgs-participate": "SYS", // F/SYS/19 (REQUIREMENTS §490)
  "sys-hara-annual": "SYS", // F/SYS/20
};

/**
 * The department code a format number implies — "F-QC-30", "F/QC/37" and
 * "F/QC-09" all read as QC. Null when the number carries no department (a
 * TO BE CONFIRMED, or the provider's Form III licence number).
 */
export function departmentFromFormatNo(formatNo: string | undefined): string | null {
  const m = String(formatNo ?? "").toUpperCase().match(/^F[-/]([A-Z]{2,4})[-/]/);
  return m && DEPARTMENT_CODE_LIST.includes(m[1]) ? m[1] : null;
}

/** The department code that owns this document, or null when none is assigned. */
export function departmentOfDocument(documentId: string, formatNo?: string): string | null {
  // Only the map's OWN entries: an id such as "constructor" or "__proto__"
  // would otherwise read a member of every object's prototype, not a
  // department — and the server now takes this answer from what a browser sends.
  const own = Object.prototype.hasOwnProperty.call(DOCUMENT_DEPARTMENTS, documentId) ? DOCUMENT_DEPARTMENTS[documentId] : undefined;
  return own ?? departmentFromFormatNo(formatNo);
}
