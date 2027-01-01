import type { LogColumn, LogSheetLayout } from "../../types";
import { CALENDAR_MONTH_NAMES } from "../../engine/trainingCalendar";
import { JOB_ROLES_LIST } from "./hrJobRoles";
import { HR_COMPETENCE_CRITERIA } from "./hrCompetenceCriteria";

// THE HUMAN RESOURCES FORMATS — sixteen of the company's F/HR/… formats,
// supplied as PDFs on 14-Sep-2026, and the two cleaning records supplied on
// 02-Oct-2026 (REQUIREMENTS §86), reproduced here as log-sheet layouts
// (types/logSheet.ts): the header fields printed above the grid, the grid's
// columns with their types, how rows come about (a fixed printed list, or
// lines added as people are entered), the reference material printed on the
// form, and — for the assistant — what a typical filled line looks like.
//
// Every label is the paper's own wording, spelling included ("Insection",
// "callibration", "Gramms"-style spellings are the company's and are kept).
// Nothing is added to a controlled format; where the paper prints a table the
// system never fills (the mobile-usage designation matrix, the evaluation
// criteria, the induction topics), it is carried as a reference table.
//
// Where the digital form differs from the paper, it says so beside the layout.
// REQUIREMENTS §46.

const FORMAT_DATE = "01.12.2021";

// A roster register (competence, skill matrix, inductions, TNI, mobile
// authorisations) is carried forward whole into its next issue — every
// line of the previous register, not the two or three "typical" lines a
// daily log sheet starts from (engine/autoFill.ts slices to typicalRows).
const ROSTER = 500;

const yesNo = (key: string, label: string, width = 70): LogColumn => ({ key, label, type: "yesno", width });
const text = (key: string, label: string, width?: number, required = false): LogColumn => ({ key, label, type: "text", width, required });
const fixedText = (key: string, label: string, width?: number): LogColumn => ({ key, label, type: "text", fixed: true, width });

/** A fixed-row list where the printed item text sits in the `parameter` column. */
const items = (list: string[]): Record<string, string | number | null>[] => list.map((parameter) => ({ parameter }));

// ---------------------------------------------------------------------------
// F/HR/01 — PERSONAL COMPETENCE RECORDS (STAFF MEMBERS ONLY)

const competence: LogSheetLayout = {
  documentId: "hr-competence",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "PERSONAL COMPETENCE RECORDS (STAFF MEMBERS ONLY) — one line per staff member: the education and experience the position requires against what the person holds, with the justification for any gap.",
    "Dates are written dd-mm-yyyy; a Date of Leaving is filled in only when the person has left.",
  ],
  headerFields: [{ key: "reviewedOn", label: "Reviewed as on", type: "text", width: 160, autoFill: { carryForward: true } }],
  columns: [
    text("name", "Name of person", 180, true),
    text("department", "Department", 150),
    text("designation", "Designation", 160),
    text("eduRequired", "Education — Required", 110),
    text("eduAvailable", "Education — Available", 130),
    text("expRequired", "Experience (in year) — Required", 100),
    text("expAvailable", "Experience (in year) — Available", 100),
    text("gapJustification", "Justification for gaps if any", 110),
    text("dateOfJoining", "Date of Joining", 110),
    text("dateOfLeaving", "Date of Leaving", 110),
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: ROSTER },
  specimenHeader: { reviewedOn: "01.10.2026" },
  specimenRows: [
    { name: "Shail Patel", department: "Top management", designation: "CEO", eduRequired: "Graduate", eduAvailable: "BE", expRequired: "NA", expAvailable: "7 Years", gapJustification: "NA", dateOfJoining: "01.04.2014", dateOfLeaving: "" },
    { name: "Swarup Rajgor", department: "Sales & Marketing", designation: "Director", eduRequired: "Graduate", eduAvailable: "B.A.", expRequired: "5 Years", expAvailable: "5 Years", gapJustification: "NA", dateOfJoining: "04.03.2017", dateOfLeaving: "" },
  ],
  specimenSource: "F-HR-01_Personal Competence record (R-2023).pdf — F/HR/01 (00/01.12.2021), reviewed as on 01.10.2026",
};

// ---------------------------------------------------------------------------
// F/HR/02 — PERSONNEL COMPETENCE CRITERIA: QUALIFICATION & EXPERIENCE (REQUIREMENTS §273)

/** The company's sheet as its lines: a cell's separate requirements one to a line. */
export const competenceCriteriaRows = (): Record<string, string>[] =>
  HR_COMPETENCE_CRITERIA.map(([parameter, qualification, experience, requirements]) => ({ parameter, qualification, experience, requirements: requirements.join("\n") }));

const competenceCriteria: LogSheetLayout = {
  documentId: "hr-competence-criteria",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: ["PERSONNEL COMPETENCE CRITERIA — one line per designation: the qualification, the experience and the specific requirements it needs. Every box can be changed; a new revision starts from these lines."],
  paper: "portrait",
  headerFields: [{ key: "updatedAsOn", label: "Updated as on", type: "text", width: 160, autoFill: { carryForward: true } }],
  columns: [
    fixedText("parameter", "Designation", 170),
    text("qualification", "Qualification", 150),
    text("experience", "Experience", 80),
    { key: "requirements", label: "Specific requirements", type: "text", width: 390, multiline: true },
  ],
  rowMode: { kind: "fixedRows", openLines: true, rows: competenceCriteriaRows() as { parameter: string }[] },
  specimenHeader: { updatedAsOn: "01.09.2026" },
  specimenSource: "F-HR-02_Personnel competence criteria (SS) - D.doc — F/HR/02 (00/01.12.2021), updated as on 01.09.2026",
};

// ---------------------------------------------------------------------------
// F/HR/03 — SKILL MATRIX - OPERATOR

export const SKILL_OPERATIONS: { key: string; label: string }[] = [
  { key: "printing", label: "Printing" },
  { key: "pasting", label: "Pasting" },
  { key: "bundling", label: "Bundling" },
  { key: "sheetCutting", label: "Sheet Cutting" },
  { key: "lamination", label: "Lamination" },
  { key: "punching", label: "Punching" },
  { key: "pouchingMachine", label: "Pouching Machine" },
  { key: "qcMachine", label: "QC Inspection machine" },
  { key: "qcManual", label: "QC inspection - Manual" },
  { key: "slitting", label: "Slitting / Trimming" },
  { key: "sleeveCutting", label: "Shrink Sleeve - Cutting" },
  { key: "sleeveGluing", label: "Shrink Sleeve - Gluing" },
  { key: "offlinePunching", label: "Off-line Punching" },
  { key: "ipqc", label: "IPQC Testing" },
];

const skillMatrix: LogSheetLayout = {
  documentId: "hr-skill-matrix",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "SKILL MATRIX - OPERATOR. One line per operator; the points under each operation are the operator's skill status for it, graded as printed on the form (5 = S, 3 = SS, 1 = US).",
  ],
  headerFields: [{ key: "statusAsOn", label: "Status as on", type: "text", width: 160, autoFill: { carryForward: true } }],
  columns: [
    text("name", "Name", 200, true),
    text("designation", "Designation (Operator)", 190),
    text("dateOfJoining", "Date of Joining", 110),
    // Every operation starts at 5, S - can operate individually (the owner, 3-Nov-2026: "in HR 03 every operator has by
    // default score 5, but make sure it is editable"): a standard on every new line (LogColumn.standard), the box a
    // 5 / 3 / 1 choice the person changes. The matrix on file (status as on 01.09.2026) keeps its own points.
    ...SKILL_OPERATIONS.map(({ key, label }): LogColumn => ({ key, label, type: "select", options: ["5", "3", "1"], width: 78, standard: "5" })),
    text("remarks", "Remarks / Status of Skill up-gradation or change", 170),
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: ROSTER },
  referenceTables: [
    {
      title: "Points / Grade / Skill Status",
      columns: ["Points", "Grade", "Skill Status"],
      rows: [
        ["5", "S", "Can operate individually"],
        ["3", "SS", "Can operate under supervision"],
        ["1", "US", "Can not operate"],
      ],
    },
  ],
  specimenHeader: { statusAsOn: "01.09.2026" },
  specimenRows: [
    { name: "Karan Kalusinh Bariya", designation: "Printing", dateOfJoining: "5/13/2008", printing: "5", remarks: "" },
    { name: "Gita Jayntibhai Nayi", designation: "QC", dateOfJoining: "6/6/2014", qcManual: "5", remarks: "" },
  ],
  specimenSource: "F-HR-03_Operator skill matr3ix-2023.pdf — F/HR/03 (00/01.12.2021), status as on 01.09.2026",
};

// ---------------------------------------------------------------------------
// F/HR/04 — PRE – EMPLOYMENT MEDICAL HEALTH DECLARATION

const PRE_EMPLOYMENT_QUESTIONS = [
  "01. Have you suffered from any of the following – Typhoid fever, paratyphoid fever? If yes, please give details:",
  "02. Have you suffered recently or repeatedly from infections of the hands, fingers, ears, mouth, throat? If yes, please give details",
  "03. Have you sought medical advice for any of the following in the last 12 months – Persistent Diarrhea, Vomiting or Enteritis? If yes, please give details:",
  "04. Have you ever had food poisoning or gastroenteritis? If yes, please give details:",
  "05. Do you suffer from any skin complaint, e.g. Eczema, Psoriasis, Acne? If yes, please give details:",
  "06. Have you ever had any of the following? — Chest trouble e.g. Bronchitis, T.B. Asthma, Shortness of breath",
  "06. — Diabetes",
  "06. — Back/ neck trouble (slipped disc, sciatica)",
  "06. — Hepatitis/ jaundice",
  "06. — Recurring migraines/headaches epilepsy",
  "06. — Heart trouble",
  "06. — Rupture/hernia",
  "06. — Kidney or bladder trouble",
  "06. — High blood pressure",
  "06. — Tetanus immunization",
  "06. — Painful joints e.g. shoulders, elbows, wrists, hands, knees",
  "06. — COVID19 infection",
  "07. Do you suffer from any foot condition preventing the wearing of protective footwear? If yes, please give details:",
  "08. Do you have any problems standing, climbing stairs, working at heights, lifting or carrying? If yes, please give details:",
  "09. Have you been referred to a specialist within the last 5 years, or been admitted into hospital? If yes, please give details:",
  "10. Is there a family history of Diabetes, heart, lung or any hereditary disease etc? If yes, please give details:",
];

const preEmployment: LogSheetLayout = {
  documentId: "hr-pre-employment-health",
  // One portrait page, as the paper is (23-Oct-2026): printed at DCRS's own 10 pt it ran to two for its last question,
  // so it keeps the density a declared paper prints at (about 9 pt), as it did on one page before.
  paper: "portrait",
  // The paper numbers its questions 01 to 10, question 06 over twelve lines (REQUIREMENTS §102).
  ownLineNumbers: true,
  instructions: [
    "Only to be completed by applicants prior to employment.",
    "MEDICAL INFORMATION SUPPLIED WILL BE TREATED AS PRIVATE AND CONFIDENTIAL AND WILL NOT BE DISCLOSED TO THIRD PARTIES.",
    "I declare that I have had no other disorder, mental or physical, not already mentioned. I understand that if any of the information is incorrect or there is any other omission that I may become liable to dismissal.",
  ],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "Question 06 is a set of tick boxes on the paper; each condition is one line here, ticked Yes where it applies.",
  ],
  headerFields: [
    // The sample fill names the person who handles the form (the HR & Admin
    // manager, via documentRoleKeywords) rather than inventing an applicant.
    { key: "name", label: "Name", type: "text", required: true, autoFill: { sign: true } },
    { key: "deptDesignation", label: "Department & Designation", type: "text", autoFill: { carryForward: true } },
    { key: "sex", label: "Sex", type: "select", options: ["Male", "Female"], autoFill: { carryForward: true } },
    { key: "dateOfBirth", label: "Date of Birth", type: "date" },
  ],
  columns: [fixedText("parameter", "Question", 420), yesNo("answer", "YES / NO", 90), text("details", "Details (if yes)", 220)],
  // EVERY ANSWER STARTS AT "No" (the owner, 2-Nov-2026): the declaration's usual answer to all of it, so the applicant
  // changes only the question that applies to them and writes its details. The one format that starts an answer
  // decided (REQUIREMENTS §98 keeps the others blank): it is the person's own declaration about themselves, not an
  // observation of the plant.
  rowMode: { kind: "fixedRows", openLines: true, rows: items(PRE_EMPLOYMENT_QUESTIONS).map((row) => ({ ...row, answer: "No" })) },
  footerFields: [
    { key: "signature", label: "Signature", type: "text" },
    { key: "signDate", label: "Date", type: "date" },
  ],
  specimenHeader: { name: "", deptDesignation: "HR & Admin – Manager", sex: "Male", dateOfBirth: "" },
  specimenRows: PRE_EMPLOYMENT_QUESTIONS.map(() => ({ answer: "No", details: "" })),
  specimenSource: "F-HR-04_Pre Employment Health declaration.pdf — F/HR/04 (00/01.12.2021), blank format",
};

// ---------------------------------------------------------------------------
// F/HR/05 — INDUCTION TRAINING RECORD (NEW EMPLOYEE – STAFF CATEGORY: SUPERVISOR & ABOVE)

const inductionStaff: LogSheetLayout = {
  documentId: "hr-induction-staff",
  instructions: [
    "Induction programme;",
  ],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "One record per new employee in the staff category (Supervisor & above). The two blank lines under topic 5 are the form's own, for a further topic.",
  ],
  headerFields: [
    { key: "name", label: "Name", type: "text", required: true, autoFill: { sign: true } },
    { key: "deptProcess", label: "Department / Process", type: "text", autoFill: { carryForward: true } },
    { key: "designation", label: "Designation", type: "text", autoFill: { carryForward: true } },
    { key: "dateOfJoining", label: "Date of Joining", type: "date", autoFill: { carryForward: true } },
  ],
  columns: [
    fixedText("parameter", "Training Topics", 300),
    fixedText("responsibility", "Responsibility", 150),
    // Every topic is planned for the day the new employee joins (the owner, 2-Nov-2026, REQUIREMENTS §159): the
    // Planned Date follows the Date of Joining box, however that box is filled.
    { key: "plannedDate", label: "Planned Date", type: "date", width: 130, autoFill: { fromHeader: "dateOfJoining", workingDay: true, printedLinesOnly: true } },
    text("actualDate", "Actual date & Initial sign", 170),
  ],
  // THE TOPICS ARE OPEN (REQUIREMENTS §158, the owner 2-Nov-2026): a topic is added or taken off this record on the
  // sheet itself, as on every HR form that prints its lines; the format keeps its printed five for the next one.
  rowMode: {
    kind: "fixedRows",
    openLines: true,
    rows: [
      // The Sr. No. column numbers the topics, as on the form; topic 2's
      // points are the form's own lines. The last two lines are blank on the
      // paper — their topic and responsibility are written in when used.
      { parameter: "Briefing on Company profile – Plant, Products, Production process etc.", responsibility: "Manager - QC" },
      { parameter: "Good Manufacturing Practice\n- Pest Control\n- Waste Management\n- Personal hygiene", responsibility: "Manager - QC" },
      { parameter: "Quality & Product safety related all policies", responsibility: "PSTL" },
      { parameter: "Basic HARA Principal awareness (Self-study) & CCP monitoring – if HACCP team members", responsibility: "PSTL" },
      { parameter: "Fire safety precautions", responsibility: "Manager – HR & admin" },
      { parameter: "", responsibility: "" },
      { parameter: "", responsibility: "" },
    ],
  },
  footerFields: [
    { key: "hrManagerSign", label: "Manager – HR and Admin", type: "text" },
    { key: "employeeSign", label: "Employee Sign", type: "text" },
  ],
  // The Manager – HR & Admin (F/HR/01: HR & Admin, Manager, joined 05.07.2024) is
  // who the sample fill names, so the specimen header is his line.
  specimenHeader: { name: "", deptProcess: "HR & Admin", designation: "Manager", dateOfJoining: "2024-07-05" },
  specimenSource: "F-HR-05_Induction Training  programme-Staff.pdf — F/HR/05 (00/01.12.2021), blank format",
};

// ---------------------------------------------------------------------------
// F/HR/06 — INDUCTION TRAINING RECORD (operators / workers)

export const INDUCTION_TOPICS: string[][] = [
  ["Brief about Organization", "Head – HR& Admin"],
  ["Brief about functional responsibility (Product / Manufacturing process / CCP if applicable)", "Department - HOD"],
  ["GMP Practices, Product safety Incident scenario, Site security & Usage of PPEs", "Head – HR & Admin"],
  ["Quality & Product safety policy including PRP Policies", "Head – HR & Admin"],
  ["Fire safety precautions", "Head – HR & Admin"],
  ["COVID19 Protocol & Precautions", "Head – HR & Admin"],
];

const inductionOperators: LogSheetLayout = {
  documentId: "hr-induction-operators",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "INDUCTION TRAINING RECORD — the register of operators and workers inducted, one line per person, against the training topics printed on the form.",
  ],
  headerFields: [],
  columns: [
    text("name", "Name of the Operator / EMP", 190, true),
    text("joining", "Joining department & designation", 190),
    text("dateOfJoiningInduction", "Date of Joining & Induction Training", 150),
    text("signHod", "Sign – Department HOD", 130),
    text("signHeadHr", "Sign – Head HR & Admin", 130),
    text("signOperator", "Sign Operator / Worker / manager", 150),
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: ROSTER },
  referenceTables: [{ title: "Training Topics / Responsibility", columns: ["Training Topics", "Responsibility"], rows: INDUCTION_TOPICS }],
  specimenRows: [
    { name: "Azaz Bharach", joining: "POUCH-Manager", dateOfJoiningInduction: "01/06/2025", signHod: "", signHeadHr: "", signOperator: "" },
    { name: "Azad Popatlal Patel", joining: "OPERATOR- POUCH", dateOfJoiningInduction: "01/07/2025", signHod: "", signHeadHr: "", signOperator: "" },
  ],
  specimenSource: "F-HR-06_Induction Training  programme -Operators.pdf — F/HR/06 (00/01.12.2021), 28 inductions Jun-2025 to Jan-2026",
};

// ---------------------------------------------------------------------------
// F/HR/07 — JOB RESPONSIBILITY & AUTHORITY

const jobResponsibility: LogSheetLayout = {
  documentId: "hr-job-responsibility",
  instructions: [
    "Acknowledgement: I Acknowledge Receipt of This Job Description and I Understand My Position Responsibility and Authorities.",
  ],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "JOB RESPONSIBILITY & AUTHORITY — one record per position. Each line of the grid is one responsibility or authority, in the order printed.",
  ],
  headerFields: [
    // Choosing a role fills the whole sheet (engine/jobRoles.ts, §307).
    { key: "position", label: "Position", type: "text", required: true, list: JOB_ROLES_LIST, autoFill: { carryForward: true } },
    { key: "reportsTo", label: "Reports to", type: "text", required: true, autoFill: { carryForward: true } },
  ],
  columns: [text("responsibility", "Responsibility / Authority", 700, true)],
  rowMode: { kind: "free", minRows: 1, typicalRows: 20 },
  footerFields: [
    { key: "delegationAuthorities", label: "Delegation of Duties During Absence — Authorities", type: "text", autoFill: { carryForward: true } },
    { key: "delegationResponsibilities", label: "Delegation of Duties During Absence — Responsibilities", type: "text", autoFill: { carryForward: true } },
    { key: "minQualification", label: "Minimum Qualification and Experience Requirements", type: "text", autoFill: { default: "As Per Employees Competence Chart" } },
    { key: "employeeSignature", label: "Signature of Employee", type: "text" },
    { key: "signDate", label: "Date", type: "date" },
  ],
  specimenHeader: { position: "Executive-Lab", reportsTo: "Manager-QA", delegationAuthorities: "Manager QA", delegationResponsibilities: "Quality Supervisior", minQualification: "As Per Employees Competence Chart" },
  specimenRows: [
    { responsibility: "Responsible for carrying out inspection & testing of (RM, PM & Finish products) as per Quality Plan" },
    { responsibility: "Responsible for identification & calibration of inspection, measuring & testing equipment's." },
    { responsibility: "Retention of lot samples for all lots dispatched as per defined period" },
    { responsibility: "Preparation of Shade card" },
  ],
  specimenSource: "F-HR-07_Job responsibility & authorities (two PDFs, nine position sheets) — F/HR/07 (00/01.12.2021)",
};

// ---------------------------------------------------------------------------
// F/HR/08 — EMPLOYEE WISE TRAINING NEED IDENTIFICATION RECORD

export const TRAINING_TOPICS: { key: string; label: string }[] = [
  { key: "t01", label: "BRCGS - Packaging (Issue 07) Awareness" },
  { key: "t02", label: "Product safety Incidents" },
  { key: "t03", label: "Site Security" },
  { key: "t04", label: "HARA Principles" },
  { key: "t05", label: "GMP Principles" },
  { key: "t06", label: "Awareness on process monitoring & process control" },
  { key: "t07", label: "Allergen Policy & Whistle Blower Policy awareness" },
  { key: "t08", label: "Product safety Culture" },
  { key: "t09", label: "Handling & Storage of materials" },
  { key: "t10", label: "Housekeeping & Handling of cleaning chemicals" },
  { key: "t11", label: "Pest control monitoring" },
  { key: "t12", label: "CCP monitoring" },
  { key: "t13", label: "Quality & Product safety Policy + PRP Policies including Laundry Policy" },
  { key: "t14", label: "TACCP" },
  { key: "t15", label: "VACCP" },
  { key: "t16", label: "Print Packaging" },
  { key: "t17", label: "Testing method & callibration of intruments" },
];

const trainingNeeds: LogSheetLayout = {
  documentId: "hr-training-needs",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "EMPLOYEE WISE TRAINING NEED IDENTIFICATION RECORD — one line per employee; mark X under each training the person needs.",
  ],
  headerFields: [{ key: "period", label: "Period", type: "text", autoFill: { default: "01-04-2026 ~ 31-03-2027" }, width: 220 }],
  columns: [text("name", "Employee Name", 200, true), text("designation", "Designation", 190), ...TRAINING_TOPICS.map(({ key, label }): LogColumn => ({ key, label, type: "select", options: ["X"], width: 90 }))],
  rowMode: { kind: "free", minRows: 1, typicalRows: ROSTER },
  specimenHeader: { period: "01.04.2026 ~ 31.03.2027" },
  specimenRows: [
    { name: "Shail Patel", designation: "CEO" },
    { name: "Vinay Bhojak", designation: "Manager - HR" },
  ],
  specimenSource: "F-HR-08_Employee wise Training need identification Record(2024-25).pdf — F/HR/08 (00/01.12.2021), period 01.04.2026 ~ 31.03.2027, 154 employees",
};

// ---------------------------------------------------------------------------
// F/HR/09 — Training Plan Calender

// The calendar's twelve months, April to March, named without a year: the sheet's own period box names the years
// (the 2026-27 calendar on file, the 2027-28 one drawn from it each March, REQUIREMENTS §164).
export const CALENDAR_MONTHS: readonly string[] = CALENDAR_MONTH_NAMES;

const calendarColumns: LogColumn[] = [
  fixedText("parameter", "Topics", 230),
  fixedText("source", "Source of Training", 150),
  fixedText("method", "Method of Training", 110),
  fixedText("duration", "Training duration", 90),
  fixedText("evaluation", "Method of Evaluation", 140),
];
for (let i = 0; i < CALENDAR_MONTHS.length; i++) {
  // Plan: X, as the paper prints it (§272); the day picked for the training is kept on the line (engine/trainingCalendar.ts).
  calendarColumns.push(text(`m${i}Plan`, `${CALENDAR_MONTHS[i]} — Plan`, 80));
  calendarColumns.push(text(`m${i}Actual`, `${CALENDAR_MONTHS[i]} — Actual`, 95));
}

export interface CalendarTopic {
  topic: string;
  source: string;
  method: string;
  duration: string;
  evaluation: string;
  /** month index (Apr-26 = 0) -> actual date as written, or "" for a planned month not yet held */
  plan: Record<number, string>;
}

// Transcribed from the two pages of the calendar; a month is Planned where the
// paper prints X and Actual is the date written under it, as written.
export const CALENDAR_TOPICS: CalendarTopic[] = [
  { topic: "BRCGS - Packaging (Issue 07)Awareness", source: "External (Shashank Sheth)", method: "Class room", duration: "16 hours", evaluation: "Written Test", plan: { 3: "7/22/2026", 10: "2/4/2027" } },
  { topic: "Product safety Incidents", source: "External (Shashank Sheth)", method: "Class room", duration: "2 hour", evaluation: "Discussion", plan: { 1: "5/25/2026", 9: "1/8/2027" } },
  { topic: "Site Security", source: "External (Shashank Sheth)", method: "Class room", duration: "1 hour", evaluation: "Discussion", plan: { 3: "7/21/2026", 9: "1/8/2027" } },
  { topic: "HARA Principles", source: "External (Shashank Sheth)", method: "Class room", duration: "16 hours", evaluation: "Written Test", plan: { 5: "9/18/2026" } },
  { topic: "GMP Principles", source: "Kapila Barad(PSTL)", method: "Class room", duration: "1 hour", evaluation: "Written Test", plan: { 0: "4/9/2026", 5: "9/19/2026", 10: "2/5/2027" } },
  { topic: "Housekeeping & Handling of cleaning chemicals", source: "Kapila Barad(PSTL & In charge - Housekeeping)", method: "On the Job", duration: "2 hours", evaluation: "On the Job observation", plan: { 5: "9/19/2026" } },
  { topic: "Awareness on process monitoring & process control parameters for Flexo printing", source: "Ajay Vaghela (Flexo Manager)", method: "On the Job", duration: "3 hours", evaluation: "On the Job observation", plan: { 3: "7/24/2026", 9: "1/27/2027" } },
  { topic: "Pest control monitoring", source: "External (Rohit Patel)", method: "On the Job + Class room", duration: "2 hours", evaluation: "On the Job observation", plan: { 6: "10/3/2026", 9: "1/10/2027" } },
  { topic: "CCP monitoring", source: "Ajay Vaghela (Flexo Manager)", method: "On the Job", duration: "1 hour", evaluation: "On the Job observation", plan: { 1: "5/25/2026", 4: "", 7: "11/30/2026", 9: "1/10/2027" } },
  { topic: "Quality & Product safety Policy + PRP Policies", source: "Kapila Barad(PSTL)", method: "Class room", duration: "TO BE CONFIRMED", evaluation: "Discussion", plan: { 3: "7/21/2026", 9: "1/10/2027" } },
  { topic: "Awareness of Laundry policy (Laundry procedure)", source: "Kapila Barad(PSTL)", method: "Class room", duration: "1 hour", evaluation: "Discussion", plan: { 3: "7/21/2026", 9: "1/10/2027" } },
  { topic: "TACCP Awareness", source: "External (Shashank Sheth)", method: "Class room", duration: "4 hours", evaluation: "Discussion", plan: { 3: "7/18/2026", 9: "1/12/2027" } },
  { topic: "VACCP Awareness", source: "External (Shashank Sheth)", method: "Class room", duration: "4 hours", evaluation: "Discussion", plan: { 3: "7/18/2026", 9: "1/12/2027" } },
  { topic: "Product Safety Culture", source: "External (Shashank Sheth)", method: "Class room", duration: "2 hours", evaluation: "Discussion", plan: { 0: "4/18/2026", 9: "1/12/2027" } },
  { topic: "Handling & Storage of materials", source: "External (Shashank Sheth)", method: "On the Job", duration: "2 hours", evaluation: "On the Job observation", plan: { 4: "8/19/2026" } },
  { topic: "Allergen Policy & Whistle Blower Policy awareness", source: "External (Shashank Sheth)", method: "On the Job", duration: "2 hours", evaluation: "On the Job observation", plan: { 4: "8/19/2026", 9: "1/12/2027" } },
  { topic: "Print Packaging", source: "Ajay Vaghela (Flexo Manager)", method: "On the Job", duration: "2 hours", evaluation: "Discussion", plan: { 10: "2/5/2027" } },
  { topic: "Print Packaging", source: "Vishnu Jadhav (Pouching Head)", method: "On the Job", duration: "2 hours", evaluation: "Discussion", plan: { 10: "2/5/2027" } },
  { topic: "Testing Method & callibration of Instruments", source: "Kapila Barad(PSTL)", method: "On the Job", duration: "2 hours", evaluation: "Discussion", plan: { 10: "2/13/2027" } },
];

/** One calendar row, fixed columns plus the Plan / Actual cells of every month. */
export function calendarRow(t: CalendarTopic): Record<string, string | number | null> {
  const row: Record<string, string | number | null> = { parameter: t.topic, source: t.source, method: t.method, duration: t.duration, evaluation: t.evaluation };
  for (let i = 0; i < CALENDAR_MONTHS.length; i++) {
    const planned = i in t.plan;
    row[`m${i}Plan`] = planned ? "X" : "";
    row[`m${i}Actual`] = planned ? t.plan[i] : "";
  }
  return row;
}

const trainingCalendar: LogSheetLayout = {
  documentId: "hr-training-calendar",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "Training Plan Calender (Rev. 00 / 07.03.2022), one sheet a year from April to March. For every topic and month: Plan — X for a planned month; Actual — the date, written by the system on the working day it picked for that training and never before it (change it if the training was held on another day, clear it if it was not held). Each March the coming year is planned from this year's calendar, and the people who answer for it are reminded before each planned day.",
    "The training duration of topic 10 is not legible on the supplied copy and is marked TO BE CONFIRMED.",
  ],
  headerFields: [{ key: "period", label: "Training Plan Calender", type: "text", autoFill: { financialYear: true }, width: 260 }],
  columns: calendarColumns,
  rowMode: {
    kind: "fixedRows",
    openLines: true,
    rows: CALENDAR_TOPICS.map((t) => ({ parameter: t.topic, source: t.source, method: t.method, duration: t.duration, evaluation: t.evaluation })),
  },
  specimenHeader: { period: "01.04.2026 ~ 31.03.2027" },
  specimenRows: CALENDAR_TOPICS.map(calendarRow),
  specimenSource: "F-HR-09_Training Calender(2026-27).pdf — F/HR/09 (00/01.12.2021), two pages, nineteen topics",
};

// ---------------------------------------------------------------------------
// F/HR/10 — TRAINING IMPARTED RECORD (REQUIREMENTS §168): the one record of a training held, which F/HR/11 and
// F/HR/12 take their training and their people from (engine/trainingLinks.ts). The paper was not supplied: DCRS's own
// layout, to be aligned with the paper when it comes.

const trainingImparted: LogSheetLayout = {
  documentId: "hr-training-imparted",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "TRAINING IMPARTED RECORD — one record per training held. The topic box offers the training plan calendar's trainings: the one chosen fills the trainer, the duration and the method. One line per employee who attended, with a signature; F/HR/11 and F/HR/12 then take the training and its people from here.",
  ],
  headerFields: [
    { key: "trainingDate", label: "Date of Training", type: "date", required: true, autoFill: { dueDate: true } },
    // carryForward, as on F/HR/12: the specimen fills the sample, and an As Required record carries nothing from the last one.
    { key: "topic", label: "Topic of the Training", type: "text", required: true, list: "hr-trainings", autoFill: { carryForward: true } },
    { key: "impartedBy", label: "Training Imparted by (Faculty)", type: "text", autoFill: { carryForward: true } },
    { key: "duration", label: "Duration", type: "text", autoFill: { carryForward: true } },
    { key: "method", label: "Method of Training", type: "select", options: ["Class room", "On the Job", "On the Job + Class room"], autoFill: { carryForward: true } },
    { key: "venue", label: "Venue", type: "text", autoFill: { carryForward: true } },
    // The company's own paper, F-HR-10 (REQUIREMENTS §276): its method of evaluation, in its own words, and the evaluation's date.
    { key: "evaluationMethod", label: "Method of Evaluation (Tick one)", type: "text", autoFill: { default: "On the Job observation / Written test / Discussion & Interaction" } },
    { key: "evaluationDate", label: "Evaluation date", type: "date" },
  ],
  columns: [text("name", "Name of the Employee", 200, true), text("department", "Department", 150), text("designation", "Designation", 160), text("signature", "Signature", 140)],
  rowMode: { kind: "free", minRows: 1, typicalRows: 8 },
  footerFields: [
    { key: "trainerSign", label: "Trainer's Signature", type: "text" },
    { key: "hrSign", label: "HR Manager", type: "text", autoFill: { sign: true } },
  ],
  specimenHeader: { trainingDate: "2026-09-19", topic: "GMP Principles", impartedBy: "Kapila Barad(PSTL)", duration: "1 hour", method: "Class room", venue: "Training room" },
  specimenRows: [
    { name: "Roshni Senma", department: "Lab", designation: "Lab Executive", signature: "" },
    { name: "Ajay Vaghela", department: "Production", designation: "Flexo Manager", signature: "" },
  ],
  specimenSource: "F-HR-10 Training Imparted Record — the company's own paper, supplied 21-Nov-2026",
};

// ---------------------------------------------------------------------------
// F/HR/11 — TRAINING EFFECTIVENESS EVALUATION RECORD

const GRADES = ["Excellent", "Very Good", "Good", "Average", "Poor"];
const BENEFIT = ["Yes, very much", "Partly", "No, not at all"];

const trainingEffectiveness: LogSheetLayout = {
  documentId: "hr-training-effectiveness",
  instructions: [
    "TRAINER'S EVALUATION BY TRAINEE",
    "On a scale of 1 to 10 (1 being the worst, 10 being the best), how you would rate this workshop",
  ],
  // Page 2 of the paper, word for word, above the trainer's boxes under the grid (REQUIREMENTS §183).
  notesBelow: [
    "TRAINEE'S EVALUATION BY – TRAINER / REPORTING OFFICER",
    "This evaluation may be done after a specified period of time, when the knowledge / skill acquired by the trainee after this training program could be assessed by his Superior as getting utilized beneficially for his/her day to day activity or specialized work in his/her department / function",
  ],
  headerFields: [
    // Sample fill: the Training Coordinator as trainee, at the external BRCGS
    // awareness session the 2026-27 calendar holds on 22-Jul-2026.
    { key: "traineeName", label: "Trainee's Name", type: "text", required: true, autoFill: { sign: true } },
    { key: "department", label: "Department", type: "text", autoFill: { carryForward: true } },
    { key: "designation", label: "Designation", type: "text", autoFill: { carryForward: true } },
    { key: "trainingDate", label: "Date of Training", type: "date", autoFill: { carryForward: true } },
    // The calendar's trainings are offered here (REQUIREMENTS §165, engine/trainingLinks.ts): the one chosen fills the date and the trainer.
    { key: "trainingTopic", label: "Training Topic", type: "text", autoFill: { carryForward: true }, list: "hr-trainings" },
    { key: "trainerName", label: "Trainer's name", type: "text", autoFill: { carryForward: true } },
  ],
  columns: [
    fixedText("parameter", "Evaluation", 320),
    { key: "rating", label: "Rating (1 to 10)", type: "select", options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], width: 110 },
    { key: "grade", label: "General evaluation of Trainer", type: "select", options: GRADES, width: 150 },
  ],
  rowMode: {
    kind: "fixedRows",
    openLines: true,
    rows: items(["a  Structure", "b  Methodology used", "c  Content", "d  Delivery", "e  Interaction among participants", "Knew the subject", "Maintained your interest", "Encouraged you to talk and ask questions"]),
  },
  footerFields: [
    { key: "evalDate", label: "Date of Evaluation", type: "date" },
    { key: "evalMethod", label: "Method of evaluation (Attached exam sheet for Written test)", type: "select", options: ["Interview", "On the Job observation", "Written test"] },
    { key: "evalOfficer", label: "Evaluation officer name", type: "text" },
    { key: "benefited", label: "Has the trainee been benefited in terms of his knowledge / skill acquired by this training program?", type: "select", options: BENEFIT },
    { key: "utilized", label: "If yes, has the trainee been able to beneficially utilize his/her knowledge / skill acquired on the subject gained in his/her day to day/ specialized work well?", type: "select", options: BENEFIT },
    { key: "furtherTraining", label: "If no, do you feel the trainee needs any further training on any aspect to fully understand the subject / utilize his/her knowledge / skill acquired?", type: "select", options: BENEFIT },
    { key: "furtherTrainingDetail", label: "If yes, then what further training do you identify, please mention below", type: "text" },
    { key: "hodComments", label: "HOD's comments if any", type: "text" },
  ],
  specimenHeader: { traineeName: "", department: "QC", designation: "Manager - QA", trainingDate: "2026-07-22", trainingTopic: "BRCGS - Packaging (Issue 07) Awareness", trainerName: "Shashank Sheth (External)" },
  specimenRows: [
    { rating: "9", grade: "" },
    { rating: "8", grade: "" },
    { rating: "9", grade: "" },
    { rating: "9", grade: "" },
    { rating: "8", grade: "" },
    { rating: "", grade: "Excellent" },
    { rating: "", grade: "Very Good" },
    { rating: "", grade: "Excellent" },
  ],
  specimenSource: "F-HR-11_Trainging Evaluation sheet.pdf — F/HR/11 (00/01.12.2021), blank two-page format",
};

// ---------------------------------------------------------------------------
// F/HR/12 — TRAINING FEEDBACK & EVALUATION RECORD

const trainingFeedback: LogSheetLayout = {
  documentId: "hr-training-feedback",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "TRAINING FEEDBACK & EVALUATION RECORD — one line per employee who attended: has the employee grasped & adopted knowledge/skill of the topic? (rated 0 to 3), and does the employee need additional training on the subject?",
  ],
  headerFields: [
    { key: "trainingDate", label: "Date of the Training", type: "date", autoFill: { carryForward: true } },
    // The calendar's trainings are offered here (REQUIREMENTS §165, engine/trainingLinks.ts): the one chosen fills the date,
    // who imparted it and its duration, and lists the employees evaluated on F/HR/11 for it.
    { key: "topic", label: "Topic of the Training", type: "text", autoFill: { carryForward: true }, list: "hr-trainings" },
    { key: "impartedBy", label: "Training Imparted by", type: "text", autoFill: { carryForward: true } },
    { key: "duration", label: "Duration of The training", type: "text", autoFill: { carryForward: true } },
  ],
  columns: [
    text("name", "Name of the Employee", 200, true),
    // Every line starts at 3, the paper's best (the owner, 2-Nov-2026: "the score is 3 by default but editable", §165).
    { key: "rating", label: "Has the employee grasped & adopted knowledge/skill of the topic? (Please rate from 0 to 3)", type: "select", options: ["0", "1", "2", "3"], width: 110, standard: "3" },
    yesNo("additionalTraining", "Does the employee need additional training on the subject?", 110),
    text("remarks", "Remarks", 200),
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: 5 },
  referenceTables: [
    {
      title: "Evaluation criteria",
      columns: ["Evaluation criteria", "Rating", "Re-training required"],
      rows: [
        ["Found not useful", "0", "Yes"],
        ["Helped to create some awareness", "1", "Yes"],
        ["Participation improved in day to day working", "2", "No"],
        ["Performance improved to satisfactory level", "3", "No"],
      ],
    },
  ],
  footerFields: [
    { key: "evaluatedBy", label: "Evaluated By", type: "text" },
    { key: "evalDate", label: "Date", type: "date" },
  ],
  // Sample fill: the external BRCGS awareness session of the 2026-27 calendar
  // (22-Jul-2026, Shashank Sheth, 16 hours) with staff from the TNI list.
  specimenHeader: { trainingDate: "2026-07-22", topic: "BRCGS - Packaging (Issue 07) Awareness", impartedBy: "External (Shashank Sheth)", duration: "16 hours" },
  specimenRows: [
    { name: "Kapila Barad", rating: "3", additionalTraining: "No", remarks: "" },
    { name: "Ajay Vaghela", rating: "3", additionalTraining: "No", remarks: "" },
    { name: "Vinay Bhojak", rating: "2", additionalTraining: "No", remarks: "" },
    { name: "Roshni Senma", rating: "3", additionalTraining: "No", remarks: "" },
    { name: "Mukesh Patel", rating: "2", additionalTraining: "No", remarks: "" },
  ],
  specimenSource: "F-HR-12_Training Feedback & Evaluation Record (1).pdf — F/HR/12 (00/01.12.2021), blank format",
};

// ---------------------------------------------------------------------------
// F/HR/13 — Authorization for Mobile usage in Plant area

const MOBILE_DEPARTMENTS = ["CEO", "HR & ADMIN", "FLEXO – PROD.", "STORE", "PURCHASE", "SALES & MKTG.", "DISPATCH", "QC", "MAINT", "PPC/MIS", "Pouch & Laminates"];

const mobileAuthorization: LogSheetLayout = {
  documentId: "hr-mobile-authorization",
  instructions: [
    "Following personnel are authorized to carry & use mobile handset inside the plant area due to nature of the process (Continuous processing) & product & its criticality. However, it's each individual responsibility to ensure the integrity of mobile handset for any breakage or missed out. If any breakage or crack found, Pl follow Glass policy & report immediately to PSTL / Deputy PSTL or Plant head for further action.",
  ],
  headerFields: [],
  columns: [
    text("name", "Employee Name", 200, true),
    text("deptDesignation", "Department & Designation", 220),
    text("signature", "Signature of employee", 140),
    text("dateOfAllowance", "Date of allowance", 120),
    text("authorizedBy", "Authorized by PSTL", 140),
  ],
  rowMode: { kind: "free", minRows: 1, typicalRows: ROSTER },
  referenceTables: [
    {
      title: "List of Department wise & Designation wise Personnel allowed for Mobile usage inside plant",
      columns: ["Designation", ...MOBILE_DEPARTMENTS],
      rows: [
        ["CEO", "X", "", "", "", "", "", "", "", "", "", ""],
        ["DIRECTOR", "", "", "", "", "", "X", "", "", "", "", ""],
        ["MANAGER", "", "X", "X", "X", "X", "X", "X", "X", "X", "X", "X"],
        ["INK INCHARGE", "", "", "X", "", "", "", "", "", "", "", ""],
        ["SUPERVISOR", "", "", "X", "", "", "", "", "", "X", "", ""],
        ["COORDINATOR", "", "", "", "", "", "X", "", "", "", "", ""],
        ["LAB EXECUTIVE", "", "", "", "", "", "", "", "X", "", "", ""],
        ["DESIGNER", "", "", "", "", "", "", "", "", "", "X", ""],
      ],
    },
  ],
  specimenRows: [
    { name: "Shail Patel", deptDesignation: "CEO", signature: "", dateOfAllowance: "01/12/2021", authorizedBy: "" },
    { name: "Virat Rajgor", deptDesignation: "Director - Operation", signature: "", dateOfAllowance: "01/12/2021", authorizedBy: "" },
  ],
  specimenSource: "F-HR-13_Authorization for Mobile inside Plant.pdf — F/HR/13 (00/01.12.2021), 37 authorisations",
};

// ---------------------------------------------------------------------------
// F/HR/14 — Visitor Health Status Declaration Record

const VISITOR_QUESTIONS = [
  "Sickness such as – Diarrhoea, vomiting, Ear, nose or throat, Typhoid, Jaundice, Parasitic infection infections",
  "Any cut or wound or body injury",
  "Do you suffer from Fever, Cold, Cough, throat infections",
  "Do you have difficulty in breathing",
  "Have you travelled in last 15 days to containment area / location",
  "Have you come in contact with the people having COVID19",
  "Have you been infected with COVID19 in past",
  "Have you been staying with the people having COVID19",
  "Body temperature (To be mentioned as actual by Security guard)",
];

const visitorHealth: LogSheetLayout = {
  documentId: "hr-visitor-health",
  instructions: [
    "To be completed by all visitors entering the factory irrespective of the area intend to visit.",
    "IF VISITOR/CONTRACTOR ANSWERS YES TO ANY OF THE QUESTIONS ABOVE, ENTRY TO PROCESSING AREA AS WELL AS WAREHOUSE MAY NOT BE PERMITTED. ENTRY TO PROCESSING AREA IS SUBJECT TO THE VISITOR/CONTRACTOR COMPLYING WITH THE FOLLOWING HYGIENE RULES.",
    "1. Wear company issued PPEs in order of – Hair net (to cover your hair), mask (to cover the facial hair), apron (to avoid contamination from your clothes) & disposable shoe cover (to avoid contamination from your shoes. 2. Wear Snoods for beards and moustaches if objectionable & probability of product contamination. 3. Remove all Jewellery, Mobile phone and watches except plain rings in the pouches given, which should be placed in the visitor's locker or deposit with company representative. 4. Put up company issued gloves / wrist band or masking tape if you have jewellery or any other item that you cannot be remove from the hand. 5. Drinking of water, chewing & smoking is not allowed beyond change room area. 6. Sanitize your hands with antibacterial hand sanitizer prior to entry in processing area.",
    "The information I have given is correct and I have read and understand the above hygiene rules.",
  ],
  headerFields: [
    // Sample fill: the plant's most regular visitor, the pest control technician.
    { key: "name", label: "NAME", type: "text", required: true, autoFill: { carryForward: true } },
    { key: "designation", label: "DESIGNATION", type: "text", autoFill: { carryForward: true } },
    { key: "company", label: "COMPANY / ORGANIZATION", type: "text", autoFill: { carryForward: true } },
    { key: "purpose", label: "PURPOSE OF VISIT", type: "text", autoFill: { carryForward: true } },
  ],
  columns: [fixedText("parameter", "ARE YOU SUFFERING FROM ANY OF THE FOLLOWING CONDITIONS?", 420), yesNo("answer", "YES / NO", 90), text("value", "Reading / detail", 150)],
  rowMode: { kind: "fixedRows", openLines: true, rows: items(VISITOR_QUESTIONS) },
  footerFields: [
    { key: "signed", label: "Signed", type: "text" },
    { key: "signDate", label: "Date", type: "date" },
    { key: "verifiedBy", label: "Verified by (Company representative)", type: "text" },
  ],
  specimenHeader: { name: "Yogesh Rathod", designation: "Technician", company: "Gurudev Pest Control", purpose: "Fortnightly pest control service" },
  specimenRows: VISITOR_QUESTIONS.map((q) => (q.startsWith("Body temperature") ? { answer: "", value: "98.4 °F" } : { answer: "No", value: "" })),
  specimenSource: "F-HR-14_Visitor health declaration record.pdf — F/HR/14 (00/01.12.2021), blank format",
};

// ---------------------------------------------------------------------------
// F/HR/19 — MONTHLY PRP CHECK LIST (GMP INSPECTION RECORD)

export const GMP_LOCATIONS = [
  "Outside Premises", "Raw Material Store", "Ink & Varnish Store", "Packing Area", "Receiving / Dispatch Area", "Plant – Ground floor",
  "QC Laboratory", "Utility", "FG Storage Area", "Plant – First Floor", "Change Rooms", "Lunch Rooms",
];

// [item text, the answer every new record starts with]. Yes on every point (the owner, 2-Nov-2026, twice: "in HR 19
// by default the answer is Yes" - REQUIREMENTS §162, then §165 for the handful asked the other way round, which §162
// had started at No); the team changes the point that failed and writes its action.
export const GMP_ITEMS: [string, "Yes" | "No"][] = [
  ["Whether outside land is free of debris and refuse?", "Yes"],
  ["Whether any source of pollution exists in nearby vicinity affecting the premises and the manufacturing area? (e.g. no objectionable odors, smoke, dust or other contaminants)", "Yes"],
  ["Whether premises roadways are properly graded, compacted and dust proof and drained?", "Yes"],
  ["Whether premises dispatch and receiving areas provide or permit good drainage? (e.g. no seepage, foot-borne filth and no breeding place for pests)", "Yes"],
  ["Whether premise has proper litter storage facilities?", "Yes"],
  ["Whether waste and liter has been removed to ensure prevention of harborage of pests and rodents?", "Yes"],
  ["Whether weeds and grass have been cut within the vicinity of the plant building or structures to ensure prevention of harborage of pests and rodents?", "Yes"],
  ["Whether there is any water logging in the plant as a breeding place for pests and rodents?", "Yes"],
  ["Whether there are some unattended cracks and crevices in any part of the plant building or structures which may harbor pests and rodents?", "Yes"],
  ["Whether the plant building & structures are clean from outside as well as inside? (e.g. absence of dust, debris, refuse or cobwebs, etc.)", "Yes"],
  ["Whether all windows and doors are close fitting in the plant building not allowing any pests and rodents? (e.g. any damages in the doors & windows)", "Yes"],
  ["Whether there is any plaster chipping or paint surface peeling off inside the plant premises?", "Yes"],
  ["Whether any floor or wall tiles or flooring broken allowing harborage of pest, rodents or accumulation of dust or any contaminants?", "Yes"],
  ["Whether joints between walls, floors and ceilings are proper in all areas?", "Yes"],
  ["Whether the plant production and packing areas are well lit and all the lighting fixtures are in working condition? (e.g. no broken lighting fixtures)", "Yes"],
  ["Whether all the lighting fixtures over exposed food or packing materials at all stages of production are covered with shatter proof material (e.g. acrylic glass covers)", "Yes"],
  ["Whether waste containers are clearly identified and are leak proof?", "Yes"],
  ["Whether wash rooms, lunch rooms and change rooms are correctly maintained and ventilated?", "Yes"],
  ["Whether all hand-washing facilities are equipped with potable running water at sufficient temperature (wherever required) and adequately maintained?", "Yes"],
  ["Whether all hand-washing facilities are equipped with liquid soap?", "Yes"],
  ["Whether all hand-washing facilities have sanitary hand drying devices / paper towels / hand-driers?", "Yes"],
  ["Whether hand-wash signage is provided at all hand washing facilities?", "Yes"],
  ["Whether temporary structures are designed, located and constructed to avoid pest harbourage and potential contamination of product?", "Yes"],
  ["Whether facility used to store ingredients, packaging and products is having proper protection from dust, condensation, drains, waste and other source of contamination?", "Yes"],
  ["Whether storage area is arranges to allow segregation of raw materials, work in progress and finish product?", "Yes"],
  ["Whether all materials and products are stored off the floor and with sufficient space between the materials and walls?", "Yes"],
  ["Whether a separate, secure (locked or otherwise access controlled) storage area is provided for cleaning materials, chemicals and other hazardous substances?", "Yes"],
  ["Whether the supply of potable water is sufficient to meet the needs of production process?", "Yes"],
  ["Whether water for cleaning or application where there is risk of indirect product contact (e.g. jacketed vessels, heat exchange, etc.) is meeting the specified quality and microbiological requirement relevant to the application?", "Yes"],
  ["Whether provision is made for the segregation, storage and removal of waste?", "Yes"],
  ["Whether labeled materials, products or printed packaging designated as waste is disfigured or destroyed to ensure that the trade mark is not reused?", "Yes"],
  ["Whether waste removal and destruction are carried out by approved disposal contractor?", "Yes"],
  ["Whether food contact equipment is designed and constructed to facilitate cleaning, disinfection and maintenance?", "Yes"],
  ["Whether food contact surface is suitable for the product and cleaning system?", "Yes"],
  ["Whether equipment can meet established principle of hygienic design, including; 1) Smooth, accessible, cleanable surface, self-draining in wet process area 2) Use of materials compatible with intended products and cleaning or flushing agent 3) Framework not penetrated by holes or nuts and bolts", "Yes"],
  ["Whether cleaning program specify what is to be cleaned, the responsibility, the method of cleaning, the use of dedicated tools, removal or disassembly requirements and methods for verify the effectiveness of cleaning?", "Yes"],
  ["Whether brittle materials, such as glass and hard plastic component in equipment, should be avoided where possible?", "Yes"],
  ["Whether cleaning and sanitizing agents and chemical is clearly identified, food grade, stored separately and used only in accordance with the manufacturer's instruction?", "Yes"],
  ["Whether equipment and tools are of hygienic design and maintained in condition which does not present a potential source of extraneous matter?", "Yes"],
  ["Where outside space is used for storage, stored item is protected from weather or pest damage (e.g. bird dropping)?", "Yes"],
  ["Whether establishment provide adequate number of toilets of appropriate design, each with hand washing, drying and, where required, sanitizing facilities?", "Yes"],
  ["Whether establishments have hygiene facilities that do not open directly on to production, packaging or storage area?", "Yes"],
  ["Whether an adequate changing facility for personnel is available?", "Yes"],
  ["Whether employees' own food is stored and consumed in designated area only?", "Yes"],
  ["Whether work clothing is fit for purpose, clean and in good condition (e.g. free from rips, tears or fraying material).", "Yes"],
  ["Whether work wear is laundered to standards and at intervals suitable for the intended use of the garments?", "Yes"],
  ["Whether hair, beard, and moustaches are protected (e.g. completely enclosed) by restraints unless hazard analysis indicates otherwise", "Yes"],
  ["Whether footwear for use in processing area is separate from personal footwear?", "Yes"],
  ["Whether any person found with illness or injury?", "Yes"],
  ["Whether rework is clearly identified, segregated and/or labeled for traceability?", "Yes"],
  ["Whether waste materials and chemicals (cleaning product, lubricants, and pesticides) are stored separately?", "Yes"],
  ["Whether vehicles, conveyances, and containers are maintained in good state of repair, cleanliness, and condition consistent with requirements given in relevant specification/", "Yes"],
  ["Whether potential sensitive areas within the establishments are identified, mapped and subjected to access control?", "Yes"],
  ["Whether FIFO is followed", "Yes"],
  ["Whether any materials (Ink, Varnish) found with expired shelf life?", "Yes"],
];

const gmpChecklist: LogSheetLayout = {
  documentId: "hr-gmp-checklist",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "MONTHLY PRP CHECK LIST (GMP INSPECTION RECORD) — fifty-five points walked by the HARA team once a month, each answered Yes / No with the action taken if NC.",
    `Location Guide (tick the areas covered): ${GMP_LOCATIONS.join(" · ")}.`,
    "Page 5 of the format is the inspection team's sign-off: Name / Department / Process / Designation / Sign — entered below the grid, one team member per line.",
  ],
  // The inspection team's sign-off stands once, after the last point, as on page 5 of the paper (REQUIREMENTS §183).
  footOnce: true,
  headerFields: [
    { key: "responsibility", label: "Responsibility", type: "text", autoFill: { default: "HARA TEAM" } },
    { key: "inspectionDate", label: "Date", type: "date" },
    // The areas covered are a list of fifteen: written across the row, wrapping, never cut (the owner, 22-Oct-2026).
    { key: "locations", label: "Location Guide — areas covered", type: "paragraph", autoFill: { carryForward: true } },
  ],
  columns: [fixedText("parameter", "Checklist", 520), yesNo("compliance", "Compliance", 90), text("actionIfNc", "Action taken if NC", 220)],
  // The sheet's Sr. No. numbers the fifty-five points; their words do not repeat it (REQUIREMENTS §102).
  // EVERY POINT STARTS AT ITS COMPLIANT ANSWER (the owner, 2-Nov-2026: "in HR 19 by default the answer is Yes, and make
  // sure it is editable"): Yes on every point, except the few asked the other way round ("Whether any person found with
  // illness or injury?"), whose compliant answer is No. The team changes only the point that failed and writes its
  // action. The second format that starts an answer decided (REQUIREMENTS §98, §162; F/HR/04 is the first).
  rowMode: { kind: "fixedRows", openLines: true, rows: GMP_ITEMS.map(([parameter, compliant]) => ({ parameter, compliance: compliant })) },
  footerFields: [{ key: "team", label: "Inspection team — Name / Department / Process / Designation (one per line)", type: "text" }],
  specimenHeader: { responsibility: "HARA TEAM", inspectionDate: "", locations: GMP_LOCATIONS.join(", ") },
  specimenRows: GMP_ITEMS.map(([, compliant]) => ({ compliance: compliant, actionIfNc: "" })),
  specimenSource: "F-HR-19_Monthly GMP Inspection record.pdf — F/HR/19 (00/01.12.2021), five-page blank format",
};

// ---------------------------------------------------------------------------
// F/HR/20 — PRODUCT SAFETY CULTURE SURVEY, and F/HR/21 — its analysis

export const PSC_ATTRIBUTES = [
  "I can freely speak up if I see something that may negatively affect Product safety or quality",
  "Product safety and quality is important to the Senior Management of our company",
  "Our Product safety policies and procedures give detailed guidance for how to properly handle our products to ensure a safe and quality product",
  "Everyone in our facility has a responsibility to ensure that we produce safe, quality products",
  "My coworkers are always supportive of each other regarding following Product safety and quality procedures",
  "How well I follow Product safety and quality procedues is part of my annual work performance evaluation",
  "I always have enough time to follow safe Product handling procedures, even during 'rush' hours.",
  "When there is pressure to finish production, managers sometimes tell us to work faster by taking shortcuts with Product safety and quality",
  "Management always determines the root cause of an issue when we have a Product safety or quality problem",
  "Producing safe quality products is important to my coworkers.",
  "Producing safe quality products is important to me",
  "Management regularly reviews monitoring records to ensure our facility is producing safe quality products",
  "Written Product safety and quality procedures are only a way to cover-up in case there is a problem with a product",
  "Management provides adequate training to improve workers' Product safety and quality practices.",
  "Equipment in our facility allows us to produce safe quality products",
];

export const PSC_SCALE = ["7 — Strongly Agree", "6 — Moderately Agree", "5 — Agree", "4 — Neutral", "3 — Disagree", "2 — Moderately Disagree", "1 — Strongly Disagree"];

const pscSurvey: LogSheetLayout = {
  documentId: "hr-psc-survey",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "PRODUCT SAFETY CULTURE SURVEY — one form per employee. For each attribute, the response on the printed scale: 7 Strongly Agree · 6 Moderately Agree · 5 Agree · 4 Neutral · 3 Disagree · 2 Moderately Disagree · 1 Strongly Disagree. The form is also issued in Gujarati.",
  ],
  headerFields: [
    { key: "surveyDate", label: "Date", type: "date" },
    // Sample fill: the PSTL, who runs the survey (documentRoleKeywords).
    { key: "employeeName", label: "Employee name", type: "text", required: true, autoFill: { sign: true } },
    { key: "department", label: "Department", type: "text", autoFill: { carryForward: true } },
    { key: "designation", label: "Designation", type: "text", autoFill: { carryForward: true } },
  ],
  columns: [fixedText("parameter", "Attribute", 520), { key: "response", label: "Response", type: "select", options: PSC_SCALE, width: 200 }],
  // The sheet's Sr. No. numbers the attributes; their words do not repeat it (REQUIREMENTS §102).
  rowMode: { kind: "fixedRows", openLines: true, rows: PSC_ATTRIBUTES.map((parameter) => ({ parameter })) },
  specimenHeader: { surveyDate: "", employeeName: "", department: "QC", designation: "Manager - QA" },
  // The way the January-2026 round answered (F/HR/21): agreement throughout,
  // and Strongly Disagree to attribute 8, the one about taking shortcuts.
  specimenRows: PSC_ATTRIBUTES.map((_, i) => ({ response: i === 7 ? PSC_SCALE[6] : i % 3 === 2 ? PSC_SCALE[1] : PSC_SCALE[0] })),
  specimenSource: "F-HR-20_Product safety culture survey (1).pdf — F/HR/20 (00/01.12.2021), blank format (English and Gujarati)",
};

const num = (key: string, label: string, width = 70): LogColumn => ({ key, label, type: "number", width, decimals: 0 });

const pscAnalysis: LogSheetLayout = {
  documentId: "hr-psc-survey-analysis",
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "PRODUCT SAFETY CULTURE SURVEY — the analysis of one survey round: how many responses each attribute drew at each point of the scale, the actual and ideal weighted responses, and the percentage achieved.",
    "From 2027 the figures are worked out by the assistant from the year's survey forms (F/HR/20): Actual = the answers added up, Ideal = everyone answering 7 (attribute 8: everyone answering 1), Achieved = Actual / Ideal, the overall the average of the fifteen. The January-2026 analysis is as printed.",
  ],
  headerFields: [{ key: "surveyPeriod", label: "Survey", type: "text", width: 220 }],
  columns: [
    fixedText("parameter", "Attribute", 420),
    num("sa7", "Strongly Agree (7)"),
    num("ma6", "Moderately Agree (6)"),
    num("a5", "Agree (5)"),
    num("n4", "Neutral (4)"),
    num("d3", "Disagree (3)"),
    num("md2", "Moderately Disagree (2)"),
    num("sd1", "Strongly Disagree (1)"),
    num("actual", "Actual Responses", 90),
    num("ideal", "Ideal response", 90),
    text("achieved", "Achieved", 90),
  ],
  // The sheet's Sr. No. numbers the attributes; their words do not repeat it (REQUIREMENTS §102).
  rowMode: { kind: "fixedRows", openLines: true, rows: PSC_ATTRIBUTES.map((parameter) => ({ parameter })) },
  footerFields: [{ key: "overallAchieved", label: "Overall achieved", type: "text" }],
  specimenHeader: { surveyPeriod: "JANUARY 2026", overallAchieved: "93.99%" },
  specimenSource: "F-HR-21_Product Safety Culture Survey analysis record.pdf — F/HR/21 (00/01.12.2021), January 2026",
};

// ---------------------------------------------------------------------------
// F/HR/22 — Daily Personal Sanitation & Hygiene Inspection Report

export const HYGIENE_CHECKS: { key: string; label: string }[] = [
  { key: "nails", label: "Finger-nails - short and trimmed" },
  { key: "jewelry", label: "Jewelry, Ring, Wrist Watch are worn on exposed body parts" },
  { key: "ppe", label: "Protective clothing clean & wearing all PPEs" },
  { key: "sickness", label: "Sickness, Injury & wound on exposed body parts" },
  { key: "hair", label: "Hairs short, covered, Moustache trimmed & beared if covered (Male employee)" },
  { key: "footwear", label: "Footwear are clean & company issued" },
  { key: "foodItems", label: "Food items, tobacco, cigarrate, personal medicines found while frisking" },
  { key: "nailPolish", label: "Nail polish, Flase nails, used, Bindi, Kajal applied ? (Female employee)" },
  { key: "scented", label: "Strongly scented - perfume or after shave obsereved ?" },
];

const hygieneReport: LogSheetLayout = {
  documentId: "hr-hygiene-report",
  // The paper's own Date column (1 to 31) numbers the lines (REQUIREMENTS §102).
  ownLineNumbers: true,
  instructions: [],
  // DCRS's own word on keeping the sheet: on the screen only, never on the paper or in a download (REQUIREMENTS §183).
  screenNotes: [
    "Daily Personal Sanitation & Hygiene Inspection Report — one sheet per month, one line per day of the month, each of the nine checks answered Yes / No as found at frisking, with the observation, the corrective action and who checked.",
    "A day's line is filled on the day; the sheet is not pre-filled for days that have not happened.",
  ],
  headerFields: [{ key: "monthYear", label: "Month & Year", type: "text", width: 160 }],
  columns: [fixedText("parameter", "Date", 50), ...HYGIENE_CHECKS.map(({ key, label }) => yesNo(key, label, 84)), text("observation", "Observation", 160), text("correctiveAction", "Corrective Action(s)", 160), text("checkedBy", "Checked by", 120)],
  // One line per day of the month: no line is added or taken off (REQUIREMENTS §207).
  rowMode: { kind: "fixedRows", openLines: false, rows: Array.from({ length: 31 }, (_, i) => ({ parameter: String(i + 1) })) },
  referenceTables: [
    {
      title: "Form-22 Daily Personal Hygiene Report — problems found per month (as supplied with F/HR/20)",
      columns: ["Month", "Problems"],
      rows: [
        ["Jan-25", "1"], ["Feb-25", "2"], ["Mar-25", "1"], ["Apr-25", "4"], ["May-25", "3"], ["Jun-25", "1"], ["Jul-25", "2"],
        ["Aug-25", "1"], ["Sep-25", "2"], ["Oct-25", "4"], ["Nov-25", "5"], ["Dec-25", "1"], ["Jan-26", "2"], ["Feb-26", "1"],
      ],
    },
  ],
  specimenHeader: { monthYear: "" },
  specimenSource: "F-HR-22_Daily Employee Sanitation & Hygiene record.pdf — F / HR / 22 Rev. 00, blank month sheet",
};

// ---------------------------------------------------------------------------
// F/HR/15 — DAILY CLEANING RECORD and F/HR/16 — MONTHLY CLEANING RECORD
// (01 / 15.12.2024), supplied on 02-Oct-2026 as PDFs with their .xls originals
// (REQUIREMENTS §86). Every area, every "what is cleaned" and the NOTE are the
// paper's own words, its spacing and its "Finish Good" included.
//
// Where the digital form differs from the paper, and why:
//   · F/HR/15 prints no heading over its two area columns; F/HR/16 heads the
//     same columns "Area". A column must be named to be designed with Edit
//     format, so F/HR/15's are named Area and Cleaning. The area is kept in the
//     `parameter` column, as every printed line is, so Mitra and the checks name
//     a line by its area ("Canteen"), not by its number.
//   · F/HR/16 prints "Walls & Ceiling + Glass doors" and "Cleaning by" in two
//     cells side by side on each line; here they are the two lines of one
//     Cleaning cell — every word kept, in its order.
//   · A day's or a month's box takes a tick or a name as typed: the paper's
//     boxes are blank squares, and the person writes whatever the plant writes.
//     Nothing is carried from last month's or last year's sheet.

/** The seventeen areas F/HR/15 prints, each with what is cleaned there — verbatim, double spaces included. */
export const DAILY_CLEANING_AREAS: [string, string][] = [
  ["Canteen", "Floor, Hand wash stations - Dry & Wet mopping"],
  ["Change room & Hand wash area - Ground Floor", "Floor,  Hand wash stations - Dry & Wet mopping"],
  ["RM Warehouse - New", "Floor - Dry & Wet mopping"],
  ["Finish Good - Warehouse", "Floor - Dry & Wet mopping"],
  ["Production hall - Packing area", "Floor - Dry & Wet mopping"],
  ["Production hall - Pouching process area", "Floor - Dry & Wet mopping"],
  ["Production hall - Ground Floor - Gallus Printing machine hall", "Floor - Dry & Wet mopping"],
  ["Production hall - Lamination machine area", "Floor - Dry & Wet mopping"],
  ["Production hall - Mono cartoon printing area", "Floor - Dry & Wet mopping"],
  ["Production hall - Single colour printing machine area", "Floor - Dry & Wet mopping"],
  ["Production hall - Printing, Slitting & Doctoring processing area", "Floor - Dry & Wet mopping"],
  ["First floor - Printing machine", "Floor - Dry & Wet mopping"],
  ["First floor - Offline punching & QC Inspection", "Floor - Dry & Wet mopping"],
  ["First floor - Shrink Sleeve production", "Floor - Dry & Wet mopping"],
  ["QC Lab", "Floor,  Toilet - Dry & Wet mopping"],
  ["First floor - Ink Kitchen", "Floor - Dry & Wet mopping"],
  ["Drinking Water area & Toilet area", "Floor,  Toilet - Dry & Wet mopping"],
];

/** The eighteen areas F/HR/16 prints — F/HR/15's, with the QC Lab "New" and the Ink store added. */
export const MONTHLY_CLEANING_AREAS: string[] = [
  "Canteen",
  "Change room & Hand wash area - Ground Floor",
  "RM Warehouse - New",
  "Finish Good - Warehouse",
  "Production hall - Packing area",
  "Production hall - Pouching process area",
  "Production hall - Ground Floor - Gallus Printing machine hall",
  "Production hall - Lamination machine area",
  "Production hall - Mono cartoon printing area",
  "Production hall - Single colour printing machine area",
  "Production hall - Printing, Slitting & Doctoring processing area",
  "First floor - Printing machine",
  "First floor - Offline punching & QC Inspection",
  "First floor - Shrink Sleeve production",
  "QC Lab - New",
  "First floor - Ink Kitchen",
  "Ink store - Ground floor",
  "Drinking Water area & Toilet area",
];

const CLEANING_NOTE =
  "NOTE :  Refer Cleaning Schedule for - Area / location to be cleaned, Method of cleaning, Cleaning chemicals to be used, Equipment to be used etc.)";

/**
 * A day's or a month's box: on an area's line a tick, one click to put it and one to take it off (the owner, 25-Nov-2026, §378);
 * on the signature and date lines a name or a date as written. Never carried forward.
 */
const entry = (key: string, label: string, width: number): LogColumn => ({ key, label, type: "text", width, autoFill: { fresh: true }, tickOnLinesWith: "no" });

/** F/HR/16's month's box: a name as typed, over two lines where it is long (the owner, 1-Jan-2027, §484: "remove tick mark and so user can add names"). */
const nameEntry = (key: string, label: string, width: number): LogColumn => ({ key, label, type: "text", width, multiline: true, autoFill: { fresh: true } });

const dailyCleaning: LogSheetLayout = {
  documentId: "hr-daily-cleaning",
  // A landscape page, as the original is (REQUIREMENTS §117): the print, the PDF, the Word and Excel files follow it.
  paper: "landscape",
  // The paper numbers its areas in a "#" column of its own (REQUIREMENTS §102).
  ownLineNumbers: true,
  // The paper's NOTE, its closing bracket with no opening one included.
  instructions: [CLEANING_NOTE],
  headerFields: [{ key: "monthYear", label: "Month & Year", type: "text", width: 160 }],
  columns: [
    fixedText("no", "#", 34),
    fixedText("parameter", "Area", 220),
    fixedText("cleaning", "Cleaning", 200),
    ...Array.from({ length: 31 }, (_, i) => entry(`d${i + 1}`, String(i + 1), 34)),
  ],
  rowMode: {
    kind: "fixedRows",
    openLines: true,
    rows: [
      ...DAILY_CLEANING_AREAS.map(([area, cleaning], i) => ({ no: String(i + 1), parameter: area, cleaning })),
      // The paper's two signature lines run across the days, under the areas.
      { no: "", parameter: "Cleaning done by", cleaning: "" },
      { no: "", parameter: "Cleaning verified by", cleaning: "" },
    ],
  },
  specimenHeader: { monthYear: "" },
  specimenSource: "F-HR-15_Daily Cleaning record_01_15.12.2024.pdf — F/HR/15 (01/15.12.2024), a blank month sheet",
  originalPages: [{ src: "/source/fhr15-daily-cleaning-record-p1.jpg", caption: "F/HR/15 (01/15.12.2024) — Daily Cleaning Record, the blank format as supplied" }],
};

const monthlyCleaning: LogSheetLayout = {
  documentId: "hr-monthly-cleaning",
  // A landscape page, as the original is (REQUIREMENTS §117).
  paper: "landscape",
  // The paper numbers its areas in a "#" column of its own, under an unnumbered Date line (REQUIREMENTS §102).
  ownLineNumbers: true,
  instructions: [CLEANING_NOTE],
  // "MONTHLY CLEANING RECORD ( YEAR :                ) " — the year is written in the title line.
  headerFields: [{ key: "year", label: "YEAR", type: "text", width: 110 }],
  columns: [
    fixedText("no", "#", 34),
    fixedText("parameter", "Area", 220),
    { key: "cleaning", label: "Cleaning", type: "text", fixed: true, width: 170, multiline: true },
    ...["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => nameEntry(m.toLowerCase(), m, 80)),
  ],
  rowMode: {
    kind: "fixedRows",
    openLines: true,
    rows: [
      // The paper's first line: the date each month's cleaning was done ("Date" and its arrow).
      { no: "", parameter: "Date", cleaning: "" },
      ...MONTHLY_CLEANING_AREAS.map((area, i) => ({ no: String(i + 1), parameter: area, cleaning: "Walls & Ceiling + Glass doors\nCleaning by" })),
      { no: "", parameter: "Cleaning verified by", cleaning: "" },
    ],
  },
  specimenHeader: { year: "" },
  specimenSource: "F-HR-16_Monthly Cleaning record_01_15.12.2024.pdf — F/HR/16 (01/15.12.2024), a blank year sheet",
  originalPages: [{ src: "/source/fhr16-monthly-cleaning-record-p1.jpg", caption: "F/HR/16 (01/15.12.2024) — Monthly Cleaning Record, the blank format as supplied" }],
};

export const HR_LAYOUTS: Record<string, LogSheetLayout> = {
  "hr-competence": competence,
  "hr-skill-matrix": skillMatrix,
  "hr-pre-employment-health": preEmployment,
  "hr-induction-staff": inductionStaff,
  "hr-induction-operators": inductionOperators,
  "hr-job-responsibility": jobResponsibility,
  "hr-competence-criteria": competenceCriteria,
  "hr-training-needs": trainingNeeds,
  "hr-training-calendar": trainingCalendar,
  "hr-training-imparted": trainingImparted,
  "hr-training-effectiveness": trainingEffectiveness,
  "hr-training-feedback": trainingFeedback,
  "hr-mobile-authorization": mobileAuthorization,
  "hr-visitor-health": visitorHealth,
  "hr-gmp-checklist": gmpChecklist,
  "hr-psc-survey": pscSurvey,
  "hr-psc-survey-analysis": pscAnalysis,
  "hr-hygiene-report": hygieneReport,
  "hr-daily-cleaning": dailyCleaning,
  "hr-monthly-cleaning": monthlyCleaning,
};

export const HR_FORMAT_DATE = FORMAT_DATE;
