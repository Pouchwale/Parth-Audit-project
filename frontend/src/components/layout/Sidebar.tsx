import React, { useEffect, useMemo, useState } from "react";
import {
  FiGrid,
  FiBookOpen,
  FiCalendar,
  FiDatabase,
  FiFolder,
  FiBarChart2,
  FiAlertCircle,
  FiAward,
  FiDroplet,
  FiFileText,
  FiPlayCircle,
  FiSearch,
  FiShield,
  FiChevronDown,
  FiChevronsDown,
  FiChevronsUp,
  FiUsers,
  FiCode,
  FiClipboard,
  FiTruck,
  FiTrendingUp,
  FiActivity,
  FiHome,
  FiHardDrive,
  FiLayers,
  FiMessageSquare,
  FiPackage,
  FiCheckSquare,
  FiBriefcase,
  FiTarget,
  FiSmartphone,
  FiList,
  FiStar,
  FiMessageCircle,
  FiHeart,
  FiUserPlus,
  FiUserCheck,
  FiLogIn,
  FiPieChart,
  FiShoppingCart,
  FiArchive,
  FiScissors,
  FiTool,
  FiSun,
  FiAlertTriangle,
  FiCompass,
  FiEdit,
  FiLock,
  FiRotateCcw,
  FiArrowLeftCircle,
  FiArrowRightCircle,
  FiCheckCircle,
  FiServer,
  FiClock,
} from "react-icons/fi";
import type { IconType } from "react-icons";
import { Link, useRouter } from "../../store/router";
import { documentRepository } from "../../data/repositories/documentRepository";
import { recordRepository } from "../../data/repositories/recordRepository";
import { readJSON, writeJSON } from "../../data/storageAdapter";
import { useSidebar } from "../../store/sidebar";
import { useT } from "../../i18n";
import { HR_RECORD_PAGES } from "../../data/seed/hrModule";
import { QC_OVERVIEW_DOCUMENT_IDS } from "../../data/seed/qcModule";
import { assistantInMenu, demoModeAvailable, onMitraSwitch, setMitraSwitchedOn } from "../../engine/features";
import { assistantAccessApi } from "../../api/client";
import { useAuth } from "../../store/AuthContext";
import { mayOpenMasterData, mayOpenSystemPages } from "../../engine/masterDataAccess";
import { currentAddress } from "../../utils/moduleSlug";
import { PURCHASE_DOCUMENT_IDS } from "../../engine/purchaseMaster";
import { frequencyDocsFor } from "../../engine/frequencyPanel";

interface NavItem {
  to: string;
  // Translation key — the label itself lives in src/i18n/strings.ts so the
  // whole navigation changes with the language.
  labelKey: string;
  icon: IconType;
  // Words that are not a translation key: the open document's own number and name.
  label?: string;
}

// A module's body is a list of links, optionally broken up by small
// sub-headings — the Human Resources module uses these for HR's own records
// and for the groups the department thinks of its pest control file in (Daily
// Report / Service Reports / Trend Analysis / Training & Reference).
// A heading with `group` names a whole shelf of the module — the Human
// Resources module has two, HR Records and the pest control file — and the
// plain headings under it name that shelf's groups.
type NavHeading = { headingKey: string; group?: boolean };
type NavEntry = NavItem | NavHeading;
const isHeading = (e: NavEntry): e is NavHeading => "headingKey" in e;

const NAV_MAIN: NavItem[] = [
  { to: "/dashboard", labelKey: "nav.dashboard", icon: FiGrid },
  // The assistant as a screen of its own (ChatGPT-style, text and voice) —
  // the same assistant as the floating widget, see pages/AssistantPage.tsx.
  { to: "/assistant", labelKey: "nav.assistant", icon: FiMessageSquare },
  { to: "/library", labelKey: "nav.documentLibrary", icon: FiBookOpen },
  // Every record filed by module → document → month, for any date span.
  { to: "/files", labelKey: "nav.files", icon: FiHardDrive },
  { to: "/calendar", labelKey: "nav.recordCalendar", icon: FiCalendar },
  { to: "/search", labelKey: "nav.search", icon: FiSearch },
];

// One collapsible section per module — this is the "close it and open it
// like a navbar" grouping. Keys must match DocumentDefinition.module exactly
// (see data/seed/documentDefinitions.ts) — they are identifiers, not display
// text; the visible name comes from t(`module.${module}`). The /library/{slug}
// links use moduleSlug() so they land on Document Library pre-filtered to that
// module, which is how modules without their own dedicated list page (the
// lamination log sheets, the QC inspection records) still get a real
// destination here.
// Purchase sits directly above Quality Control's inspection records because
// that is the order the material moves in, and the order the company's own
// Master List of Formats & Records (F/SYS/02) puts the two departments in
// (F/SYS, F/MKT, F/PUR, F/STR, F/QC …): a supplier is registered, audited and
// approved on the F/PUR formats BEFORE anything it sends can be booked in and
// inspected on the F/QC ones, and the two monitoring registers are what the
// inspections feed back into. Put anywhere else it would separate the supplier
// from its material; put above HR it would move the modules people already use.
const MODULE_ORDER = [
  // System / Management comes first, where the company's own Master List of
  // Formats & Records puts F/SYS: it is the PSTL's system — the master lists,
  // the management review, the internal audit, HARA, traceability — that every
  // other module is controlled and audited through (REQUIREMENTS §76).
  "System / Management",
  // Marketing second, where the master list puts F/MKT — the customer's word on
  // the product comes before everything done to make it (REQUIREMENTS §77).
  "Marketing",
  "Human Resources",
  "CAPA (Corrective & Preventive Action)",
  "Lamination — Quality Control",
  // The Production module (REQUIREMENTS §91): the pouch section's lamination,
  // slitting, pouching and doctoring records and its sharp object and blade
  // records. It was the lamination production module, and keeps its place.
  "Production",
  // Maintenance comes after the production formats, which is where the
  // company's own Master List of Formats & Records puts F/MNT (after F/PRD),
  // and outside the Purchase -> Store -> Dispatch run the material moves
  // through (REQUIREMENTS §74).
  "Maintenance",
  "Purchase",
  // Store sits between Purchase and Dispatch because that is where the
  // material is: bought on the F/PUR formats, taken in and kept on the F/STR
  // ones, then inspected, made and sent out. It is also the order the
  // company's own Master List of Formats & Records puts them in — F/SYS,
  // F/MKT, F/PUR, F/STR, F/QC (REQUIREMENTS §71).
  "Store",
  "Dispatch",
  "Quality Control — Inspection Records",
  "Quality — Compliance",
] as const;

type ModuleName = (typeof MODULE_ORDER)[number];

// A face for each module, so a closed panel of six headers is still scannable
// at a glance rather than six identical rows of text.
const MODULE_ICONS: Record<ModuleName, IconType> = {
  // The system everything else is steered by.
  "System / Management": FiCompass,
  // What the customer says: feedback, and the trend of complaints.
  Marketing: FiTrendingUp,
  "Human Resources": FiUsers,
  "CAPA (Corrective & Preventive Action)": FiAlertCircle,
  "Lamination — Quality Control": FiLayers,
  Production: FiPackage,
  // Buying: the department that places the order and keeps the supplier list.
  Purchase: FiShoppingCart,
  // The machines, and the work that keeps them running.
  Maintenance: FiTool,
  // The room the material is kept in.
  Store: FiArchive,
  Dispatch: FiTruck,
  "Quality Control — Inspection Records": FiCheckSquare,
  "Quality — Compliance": FiShield,
};

const MODULE_LINKS: Record<ModuleName, NavEntry[]> = {
  // System / Management — the PSTL's eighteen F/SYS formats (REQUIREMENTS §76):
  // the collection in the Document Library first, then the six groups the
  // product safety system runs in, each format on its own document page.
  "System / Management": [
    { to: "/library/system-management", labelKey: "nav.sysDocs", icon: FiBookOpen },
    { headingKey: "nav.sysDocumentControl" },
    { to: "/document/sys-document-list", labelKey: "nav.sysDocumentList", icon: FiFileText },
    { to: "/document/sys-format-list", labelKey: "nav.sysFormatList", icon: FiList },
    { to: "/document/sys-document-change", labelKey: "nav.sysDocumentChange", icon: FiEdit },
    { headingKey: "nav.sysManagementReview" },
    { to: "/document/sys-mrm-agenda", labelKey: "nav.sysMrmAgenda", icon: FiCalendar },
    { to: "/document/sys-mrm-record", labelKey: "nav.sysMrmRecord", icon: FiUsers },
    { to: "/document/sys-objectives", labelKey: "nav.sysObjectives", icon: FiTarget },
    { to: "/document/sys-legal-requirements", labelKey: "nav.sysLegalRequirements", icon: FiFileText },
    { to: "/document/sys-brcgs-participate", labelKey: "nav.sysBrcgsParticipate", icon: FiCheckSquare },
    { headingKey: "nav.sysInternalAudit" },
    { to: "/document/sys-audit-schedule", labelKey: "nav.sysAuditSchedule", icon: FiCalendar },
    { to: "/document/sys-audit-plan", labelKey: "nav.sysAuditPlan", icon: FiClipboard },
    { to: "/document/sys-audit-risk", labelKey: "nav.sysAuditRisk", icon: FiBarChart2 },
    { to: "/document/sys-audit-findings", labelKey: "nav.sysAuditFindings", icon: FiCheckSquare },
    { to: "/document/sys-audit-nc", labelKey: "nav.sysAuditNc", icon: FiAlertTriangle },
    { headingKey: "nav.sysCorrectiveAction" },
    { to: "/document/sys-nc-car", labelKey: "nav.sysNcCar", icon: FiAlertCircle },
    { headingKey: "nav.sysHaraSecurity" },
    { to: "/document/sys-hara-monthly", labelKey: "nav.sysHaraMonthly", icon: FiShield },
    { to: "/document/sys-hara-annual", labelKey: "nav.sysHaraAnnual", icon: FiCheckCircle },
    { to: "/document/sys-site-security", labelKey: "nav.sysSiteSecurity", icon: FiLock },
    { headingKey: "nav.sysTraceabilityRecall" },
    { to: "/document/sys-backward-trace", labelKey: "nav.sysBackwardTrace", icon: FiArrowLeftCircle },
    { to: "/document/sys-forward-trace", labelKey: "nav.sysForwardTrace", icon: FiArrowRightCircle },
    { to: "/document/sys-mock-recall", labelKey: "nav.sysMockRecall", icon: FiRotateCcw },
  ],
  // Marketing (REQUIREMENTS §77): the customer's feedback and its yearly
  // analysis, and the trend and Pareto of the customer complaints.
  Marketing: [
    { to: "/library/marketing", labelKey: "nav.mktDocs", icon: FiBookOpen },
    { headingKey: "nav.mktCustomerFeedback" },
    { to: "/document/mkt-customer-feedback", labelKey: "nav.mktFeedbackForm", icon: FiMessageSquare },
    { to: "/document/mkt-feedback-analysis", labelKey: "nav.mktFeedbackAnalysis", icon: FiList },
    { headingKey: "nav.mktCustomerComplaints" },
    { to: "/document/mkt-complaint-trend", labelKey: "nav.mktComplaintTrend", icon: FiTrendingUp },
  ],
  // The Human Resources module holds two things (REQUIREMENTS §46): HR's own
  // eighteen F/HR formats — personnel, training, induction and health, hygiene
  // and GMP, the product safety culture survey — which open in the Document
  // Library filtered to the module, and the pest control file, organised the
  // way that paperwork actually falls (see src/pages/PestControlPages.tsx):
  // the daily report, Gurudev Pest Control's three service reports, the trend
  // analyses drawn from them, and the training / reference material.
  "Human Resources": [
    // HR Records — HR's own eighteen formats, laid out like the pest control file
    // below: an overview, then a page per format under its group (REQUIREMENTS §47).
    { headingKey: "nav.hrRecords", group: true },
    { to: "/hr", labelKey: "nav.hrOverview", icon: FiHome },
    // The employee master sheet the formats below fetch a person from (REQUIREMENTS §53).
    { to: "/hr/master-data", labelKey: "nav.hrMasterData", icon: FiDatabase },
    { headingKey: "nav.hrPersonnel" },
    { to: "/hr/competence", labelKey: "nav.hrCompetence", icon: FiBriefcase },
    { to: "/hr/competence-criteria", labelKey: "nav.hrCompetenceCriteria", icon: FiBriefcase },
    { to: "/hr/skill-matrix", labelKey: "nav.hrSkillMatrix", icon: FiTarget },
    { to: "/hr/job-responsibility", labelKey: "nav.hrJobResponsibility", icon: FiClipboard },
    { to: "/hr/mobile-authorization", labelKey: "nav.hrMobile", icon: FiSmartphone },
    { headingKey: "nav.hrTraining" },
    { to: "/hr/training-needs", labelKey: "nav.hrTrainingNeeds", icon: FiList },
    { to: "/hr/training-calendar", labelKey: "nav.hrTrainingCalendar", icon: FiCalendar },
    { to: "/hr/training-imparted", labelKey: "nav.hrTrainingImparted", icon: FiAward },
    { to: "/hr/training-effectiveness", labelKey: "nav.hrTrainingEffectiveness", icon: FiStar },
    { to: "/hr/training-feedback", labelKey: "nav.hrTrainingFeedback", icon: FiMessageCircle },
    { headingKey: "nav.hrInductionHealth" },
    { to: "/hr/pre-employment-health", labelKey: "nav.hrPreEmployment", icon: FiHeart },
    { to: "/hr/induction-staff", labelKey: "nav.hrInductionStaff", icon: FiUserPlus },
    { to: "/hr/induction-operators", labelKey: "nav.hrInductionOperators", icon: FiUserCheck },
    { to: "/hr/visitor-health", labelKey: "nav.hrVisitor", icon: FiLogIn },
    { headingKey: "nav.hrHygieneGmp" },
    { to: "/hr/daily-cleaning", labelKey: "nav.hrDailyCleaning", icon: FiDroplet },
    { to: "/hr/monthly-cleaning", labelKey: "nav.hrMonthlyCleaning", icon: FiCalendar },
    { to: "/hr/gmp-checklist", labelKey: "nav.hrGmp", icon: FiCheckSquare },
    { to: "/hr/hygiene-report", labelKey: "nav.hrHygiene", icon: FiDroplet },
    { headingKey: "nav.hrSafetyCulture" },
    { to: "/hr/psc-survey", labelKey: "nav.hrPscSurvey", icon: FiMessageSquare },
    { to: "/hr/psc-survey-analysis", labelKey: "nav.hrPscAnalysis", icon: FiPieChart },
    // The pest control file.
    { headingKey: "nav.pestControlGroup", group: true },
    { to: "/pest-control", labelKey: "nav.overview", icon: FiHome },
    { headingKey: "nav.dailyReport" },
    { to: "/pest/daily", labelKey: "nav.dailyPestMonitoring", icon: FiClipboard },
    { headingKey: "nav.serviceReports" },
    { to: "/pest/service/rodent", labelKey: "nav.ratMice", icon: FiTruck },
    { to: "/pest/service/general", labelKey: "nav.antsCockroaches", icon: FiTruck },
    { to: "/pest/service/fly", labelKey: "nav.flyControl", icon: FiTruck },
    // The F/HR/18 register, apart from its trend (REQUIREMENTS §222).
    { headingKey: "nav.inspectionRegister" },
    { to: "/pest/fly-catcher", labelKey: "nav.flyCatcherRegister", icon: FiClipboard },
    { headingKey: "nav.trendAnalysis" },
    { to: "/pest/trend/rodent", labelKey: "nav.rodentTrend", icon: FiTrendingUp },
    { to: "/pest/trend/lizard", labelKey: "nav.lizardTrend", icon: FiTrendingUp },
    { to: "/pest/trend/fly-catcher", labelKey: "nav.flyCatcherInfestation", icon: FiActivity },
    { headingKey: "nav.trainingReference" },
    { to: "/training", labelKey: "nav.trainingRecords", icon: FiAward },
    { to: "/chemical-master", labelKey: "nav.chemicalMaster", icon: FiDroplet },
    { to: "/licence", labelKey: "nav.licence", icon: FiShield },
  ],
  "CAPA (Corrective & Preventive Action)": [
    { to: "/gap/internal", labelKey: "nav.capaInternal", icon: FiAlertCircle },
    { to: "/gap/external", labelKey: "nav.capaExternal", icon: FiUsers },
  ],
  "Lamination — Quality Control": [{ to: "/library/lamination-quality-control", labelKey: "nav.laminationQcDocs", icon: FiBookOpen }],
  // Production (REQUIREMENTS §91): the collection in the Document Library first
  // (/library/production; the module's old address, /library/lamination-production,
  // still opens it: utils/moduleSlug.ts), then its five sections the way the
  // pouch section's floor works, each format on its own document page. F/PRD/21,
  // the pouching line clearance, is started with New per machine as its job
  // changes; the rest are kept every working day.
  Production: [
    { to: "/library/production", labelKey: "nav.productionDocs", icon: FiBookOpen },
    { headingKey: "nav.prdLamination" },
    { to: "/document/prd-alc-production", labelKey: "nav.prdAlcProduction", icon: FiClipboard },
    { to: "/document/prd-process-parameter", labelKey: "nav.prdProcessParameter", icon: FiActivity },
    { headingKey: "nav.prdSlitting" },
    { to: "/document/prd-slitting-alc", labelKey: "nav.prdSlittingAlc", icon: FiClipboard },
    { headingKey: "nav.prdPouching" },
    { to: "/document/prd-pouching-line-clearance", labelKey: "nav.prdPouchingLineClearance", icon: FiCheckSquare },
    { headingKey: "nav.prdDoctoring" },
    { to: "/document/prd-doctoring-alc", labelKey: "nav.prdDoctoringAlc", icon: FiClipboard },
    // The sleeve section's four logbooks, as the owner's Sleeve - LOGBOOK.xlsx (REQUIREMENTS §327).
    { headingKey: "nav.prdSleeve" },
    { to: "/document/prd-seaming-logbook", labelKey: "nav.prdSeamingLogbook", icon: FiClipboard },
    { to: "/document/prd-cutting-logbook", labelKey: "nav.prdCuttingLogbook", icon: FiClipboard },
    { to: "/document/prd-rewinding-logbook", labelKey: "nav.prdRewindingLogbook", icon: FiClipboard },
    { to: "/document/prd-sleeve-slitting-logbook", labelKey: "nav.prdSleeveSlittingLogbook", icon: FiClipboard },
    // The adhesive mixing record and the ink formulas, from the owner's Drive (REQUIREMENTS §332).
    { to: "/document/prd-ss-adhesive-mixing", labelKey: "nav.prdSsAdhesiveMixing", icon: FiClipboard },
    { headingKey: "nav.prdInk" },
    { to: "/document/prd-ink-formulation", labelKey: "nav.prdInkFormulation", icon: FiClipboard },
    { headingKey: "nav.prdSharpObjects" },
    // Its master data first: name, department, shift - what the four sheets fill from (REQUIREMENTS §254).
    { to: "/production/sharp-master", labelKey: "nav.prdSharpMaster", icon: FiDatabase },
    { to: "/document/prd-sharp-object-issue", labelKey: "nav.prdSharpObjectIssue", icon: FiScissors },
    { to: "/document/prd-pouch-scissor-issue", labelKey: "nav.prdPouchScissorIssue", icon: FiScissors },
    { to: "/document/prd-pouch-safety-cutter-issue", labelKey: "nav.prdPouchSafetyCutterIssue", icon: FiScissors },
    { to: "/document/prd-surgical-blade", labelKey: "nav.prdSurgicalBlade", icon: FiTool },
    { to: "/document/prd-label-sleeve-blade", labelKey: "nav.prdLabelSleeveBlade", icon: FiTool },
    { to: "/document/prd-pouching-blade", labelKey: "nav.prdPouchingBlade", icon: FiTool },
    { to: "/document/prd-pouching-cutter-issue", labelKey: "nav.prdPouchingCutterIssue", icon: FiScissors },
    { to: "/document/prd-slitting-blade", labelKey: "nav.prdSlittingBlade", icon: FiTool },
  ],
  // Purchase — the department's five F/PUR formats (REQUIREMENTS §68): the
  // collection in the Document Library first, then the two groups its paperwork
  // actually falls into. Supplier Approval is how a supplier gets onto the
  // approved list at all — it registers itself (F/PUR/01), it is audited on a
  // visit (F/PUR/02), and it is written onto the list (F/PUR/03). Performance
  // Monitoring is how it is marked once it is on the list — the material
  // suppliers half-yearly (F/PUR/05), the service providers (F/PUR/06). Each
  // format opens on its own document page, like an HR format does.
  Purchase: [
    { to: "/library/purchase", labelKey: "nav.purchaseDocs", icon: FiBookOpen },
    // The List of Approved Suppliers with each supplier's rating — Purchase's master sheet, as HR Master Data leads the
    // HR module (REQUIREMENTS §186).
    { to: "/purchase/master-data", labelKey: "nav.purchaseMasterData", icon: FiDatabase },
    // ...and its drive, a folder per supplier and any folder people make (REQUIREMENTS §231).
    { to: "/purchase/drive", labelKey: "nav.purchaseDrive", icon: FiFolder },
    { headingKey: "nav.purSupplierApproval" },
    { to: "/document/pur-supplier-registration", labelKey: "nav.purSupplierRegistration", icon: FiUserPlus },
    { to: "/document/pur-supplier-audit-report", labelKey: "nav.purSupplierAudit", icon: FiClipboard },
    { to: "/document/pur-approved-suppliers", labelKey: "nav.purApprovedSuppliers", icon: FiList },
    { headingKey: "nav.purSupplierMonitoring" },
    { to: "/document/pur-supplier-performance", labelKey: "nav.purRmPmPerformance", icon: FiTrendingUp },
    { to: "/document/pur-service-provider-performance", labelKey: "nav.purServiceProvider", icon: FiActivity },
    // The pest control service agreement is Purchase's (data/seed/documentDepartments.ts: Purchase signs it) though it
    // is kept with the pest control file: Purchase reaches it here, on the Service Provider page (REQUIREMENTS §96).
    { to: "/licence/agreement", labelKey: "nav.purServiceAgreement", icon: FiFileText },
  ],
  // Store — the department's two F/STR formats (REQUIREMENTS §71), in the
  // order the material moves through it: the check made on the vehicle and
  // its load as it comes IN, then the register of the sharp tools the store
  // issues out and takes back. The first was supplied as the rubber stamp
  // itself, and the stamp is shown beside the form.
  // Maintenance — the department's F/MNT formats (REQUIREMENTS §74, §82). The
  // equipment list comes first because it is the MASTER the other formats
  // fetch a machine from, as HR Master Data leads the HR module (§53). The two
  // F/MNT/05 slips, the F/MNT/07 temporary engineering log and the F/MNT/10
  // wooden article round came with the papers of 29-Sep-2026 (§82).
  Maintenance: [
    { to: "/library/maintenance", labelKey: "nav.maintenanceDocs", icon: FiBookOpen },
    { headingKey: "nav.mntEquipment" },
    { to: "/document/mnt-equipment-list", labelKey: "nav.mntEquipmentList", icon: FiDatabase },
    { to: "/document/mnt-new-equipment", labelKey: "nav.mntNewEquipment", icon: FiPackage },
    { headingKey: "nav.mntPreventive" },
    { to: "/document/mnt-yearly-pm-schedule", labelKey: "nav.mntYearlyPm", icon: FiCalendar },
    { to: "/document/mnt-pm-record", labelKey: "nav.mntPmRecord", icon: FiClipboard },
    { headingKey: "nav.mntHealthBreakdowns" },
    { to: "/document/mnt-daily-health", labelKey: "nav.mntDailyHealth", icon: FiCheckSquare },
    { to: "/document/mnt-breakdown-memo", labelKey: "nav.mntBreakdownMemo", icon: FiFileText },
    { to: "/document/mnt-breakdown-clearance", labelKey: "nav.mntBreakdownClearance", icon: FiCheckCircle },
    { to: "/document/mnt-breakdown-record", labelKey: "nav.mntBreakdown", icon: FiAlertTriangle },
    { to: "/document/mnt-temporary-engineering", labelKey: "nav.mntTemporaryEngineering", icon: FiTool },
    { headingKey: "nav.mntGlassLighting" },
    { to: "/document/mnt-glass-breakage", labelKey: "nav.mntGlass", icon: FiShield },
    { to: "/document/mnt-lux-level", labelKey: "nav.mntLux", icon: FiSun },
    { headingKey: "nav.mntWoodenArticlesHeading" },
    { to: "/document/mnt-wooden-articles", labelKey: "nav.mntWooden", icon: FiArchive },
  ],
  Store: [
    { to: "/library/store", labelKey: "nav.storeDocs", icon: FiBookOpen },
    { headingKey: "nav.strIncomingMaterial" },
    { to: "/document/str-incoming-material-vehicle", labelKey: "nav.strIncomingMaterialVehicle", icon: FiTruck },
    { headingKey: "nav.strSharpToolControl" },
    { to: "/document/str-sharp-metal-objects", labelKey: "nav.strSharpMetalObjects", icon: FiScissors },
    // F/STR/02's register for one tool each, as the owner split it on 01.01.2026 (REQUIREMENTS §332).
    { to: "/document/str-scissor-issuance", labelKey: "nav.strScissorIssuance", icon: FiScissors },
    { to: "/document/str-tio2-blade-issuance", labelKey: "nav.strTio2BladeIssuance", icon: FiScissors },
    { to: "/document/str-safety-cutter-issuance", labelKey: "nav.strSafetyCutterIssuance", icon: FiScissors },
  ],
  // Dispatch — what a transporter signs before it carries the plant's product,
  // and the check made on the container before a load leaves (REQUIREMENTS §70).
  Dispatch: [
    { to: "/library/dispatch", labelKey: "nav.dispatchDocs", icon: FiBookOpen },
    { headingKey: "nav.dispTransporterAgreement" },
    { to: "/document/disp-safe-transporter-agreement", labelKey: "nav.dispSafeTransporter", icon: FiTruck },
    { headingKey: "nav.dispInspection" },
    { to: "/document/disp-container-stuffing", labelKey: "nav.dispContainerStuffing", icon: FiClipboard },
    { to: "/document/disp-vehicle-cleaning", labelKey: "nav.dispVehicleCleaning", icon: FiTruck },
  ],
  // QC Records — the department's own overview of its forty-one formats in
  // their seven sections (REQUIREMENTS §58; F/QC/15-B joined them in §85, F/QC/33 and F/QC/36 in §86), and
  // then the Document Library filtered to the module, which is how the
  // collection was reached before. The module has no link per format: QC
  // Records lists every one of them (data/seed/qcModule.ts reads the
  // definitions), so a format added to the module is reached from there.
  "Quality Control — Inspection Records": [
    { to: "/qc", labelKey: "nav.qcOverview", icon: FiHome },
    // QC FMS: the tasks Kapila Barad gives the QC team, each on its date and time (REQUIREMENTS §496).
    { to: "/qc/fms", labelKey: "nav.qcFms", icon: FiCheckSquare },
    { to: "/library/quality-control-inspection-records", labelKey: "nav.inspectionRecordDocs", icon: FiBookOpen },
  ],
  "Quality — Compliance": [{ to: "/soc", labelKey: "nav.statementsOfCompliance", icon: FiShield }],
};

// WHICH OF THOSE LINKS OPEN ONE PARTICULAR DOCUMENT (REQUIREMENTS §40).
//
// A person only sees the documents of their own department(s)
// (engine/departmentScope.ts), and a link straight into another department's
// register has no business being in their sidebar: the refusal screen exists
// for an old bookmark or an address somebody sent them, not for a link this
// app drew itself.
//
// The ids are written out here, beside the table of links they belong to,
// rather than worked out at runtime from each destination: every line can be
// checked by eye against the page that serves it (e.g. "/pest/service/rodent"
// against SERVICE_REPORTS in pages/PestControlPages.tsx), and reading a
// document id out of a URL would quietly get the two trend analyses wrong.
//
// A link is shown when ANY of its documents is visible. A destination that
// appears nowhere in this table owns no single document — the Dashboard, the
// Calendar, Reports, Search, Master Data, the assistant, Document Files, Demo
// Mode and the module landing pages — and is always shown, because what those
// screens list is already filtered document by document by the repository.
const LINK_DOCUMENT_IDS: Record<string, readonly string[]> = {
  // HR Records (data/seed/hrModule.ts): a format's page is shown when that format
  // is the viewer's, and the overview when any of the sixteen is.
  "/hr": HR_RECORD_PAGES.map((p) => p.docId),
  // HR Master Data serves every one of them, so it goes with the overview.
  "/hr/master-data": HR_RECORD_PAGES.map((p) => p.docId),
  ...Object.fromEntries(HR_RECORD_PAGES.map((p) => [`/hr/${p.slug}`, [p.docId]])),
  // QC Records (data/seed/qcModule.ts): shown when any one of the formats it
  // lists is the viewer's — Quality Control's or Quality Assurance's.
  "/qc": QC_OVERVIEW_DOCUMENT_IDS,
  // The pest control file's overview is shown when one of the file's own documents is the viewer's: not for the service
  // agreement alone, which is Purchase's (the people review of 9-Oct-2026: Chirag Parmar, who views Purchase only, was
  // given a Human Resources module holding nothing but this overview).
  "/pest-control": [
    "daily-pest-monitoring",
    "service-report-rodent",
    "service-report-general",
    "service-report-fly",
    "fly-catcher",
    "training-record",
    "chemical-master",
    "gurudev-insecticide-licence",
    "pest-responsibilities",
  ],
  "/licence/agreement": ["service-agreement"],
  "/pest/daily": ["daily-pest-monitoring"],
  "/pest/service/rodent": ["service-report-rodent"],
  "/pest/service/general": ["service-report-general"],
  "/pest/service/fly": ["service-report-fly"],
  // Neither trend analysis is a document of its own: the rodent trend counts
  // checkpoint 7 of the Daily Report and the fly catcher trend reads the Fly
  // Catcher register, so those two documents are what decide them.
  "/pest/trend/rodent": ["daily-pest-monitoring"],
  // The Lizard Catch Report is the same Roda-boxes and the same document;
  // F/HR/17 simply has no column for the lizards, so the figures are the
  // provider's own report, transcribed (REQUIREMENTS §41).
  "/pest/trend/lizard": ["daily-pest-monitoring"],
  "/pest/trend/fly-catcher": ["fly-catcher"],
  "/pest/fly-catcher": ["fly-catcher"],
  "/training": ["training-record"],
  "/chemical-master": ["chemical-master"],
  "/licence": ["gurudev-insecticide-licence"],
  // Internal CAPA is the inspection findings register, Quality Assurance's.
  // The Complaint Acknowledgement Report — capa-complaint-ack, Marketing's
  // own format — is only its neighbour on that page, which withdraws its
  // "new acknowledgement" button by itself when it is out of scope, and the
  // page refuses outright without the findings register (pages/GapPage.tsx),
  // so it is the findings register alone that earns this link.
  "/gap/internal": ["gap-inspection"],
  "/gap/external": ["capa-customer-complaint"],
  // The Statements of Compliance page lists both statements and refuses only
  // when neither is the viewer's, so either one earns the link.
  "/soc": ["soc-labels", "soc-flexible-packaging", "soc-shrink-sleeves"],
  // Purchase (REQUIREMENTS §68): one page per F/PUR format, each shown when
  // that format is the viewer's. "/library/purchase" owns no single document
  // and so is not listed — the library filters itself document by document.
  "/document/pur-supplier-registration": ["pur-supplier-registration"],
  "/document/pur-supplier-audit-report": ["pur-supplier-audit-report"],
  "/document/pur-approved-suppliers": ["pur-approved-suppliers"],
  "/document/pur-supplier-performance": ["pur-supplier-performance"],
  "/document/pur-service-provider-performance": ["pur-service-provider-performance"],
  // Purchase Master Data serves every one of them, so it is shown when any Purchase document is the viewer's (§186).
  "/purchase/master-data": PURCHASE_DOCUMENT_IDS,
  // The Sharp Objects Master Data serves the four Sharp Objects & Blades sheets (REQUIREMENTS §254).
  "/production/sharp-master": ["prd-sharp-object-issue", "prd-label-sleeve-blade", "prd-pouching-blade", "prd-pouching-cutter-issue", "prd-slitting-blade"],
  "/purchase/drive": PURCHASE_DOCUMENT_IDS,
  // Store and Dispatch (REQUIREMENTS §71, §70) — missing until §74, so their
  // links showed to anybody who could see the module at all.
  "/document/str-incoming-material-vehicle": ["str-incoming-material-vehicle"],
  "/document/str-sharp-metal-objects": ["str-sharp-metal-objects"],
  "/document/str-scissor-issuance": ["str-scissor-issuance"],
  "/document/str-tio2-blade-issuance": ["str-tio2-blade-issuance"],
  "/document/str-safety-cutter-issuance": ["str-safety-cutter-issuance"],
  "/document/disp-safe-transporter-agreement": ["disp-safe-transporter-agreement"],
  "/document/disp-container-stuffing": ["disp-container-stuffing"],
  "/document/disp-vehicle-cleaning": ["disp-vehicle-cleaning"],
  // Maintenance (REQUIREMENTS §74): one page per F/MNT format.
  "/document/mnt-equipment-list": ["mnt-equipment-list"],
  "/document/mnt-new-equipment": ["mnt-new-equipment"],
  "/document/mnt-yearly-pm-schedule": ["mnt-yearly-pm-schedule"],
  "/document/mnt-pm-record": ["mnt-pm-record"],
  "/document/mnt-daily-health": ["mnt-daily-health"],
  "/document/mnt-breakdown-memo": ["mnt-breakdown-memo"],
  "/document/mnt-breakdown-clearance": ["mnt-breakdown-clearance"],
  "/document/mnt-breakdown-record": ["mnt-breakdown-record"],
  "/document/mnt-temporary-engineering": ["mnt-temporary-engineering"],
  "/document/mnt-glass-breakage": ["mnt-glass-breakage"],
  "/document/mnt-lux-level": ["mnt-lux-level"],
  "/document/mnt-wooden-articles": ["mnt-wooden-articles"],
  // Marketing (REQUIREMENTS §77): one page per F/MKT format.
  ...Object.fromEntries(["mkt-customer-feedback", "mkt-feedback-analysis", "mkt-complaint-trend"].map((id) => [`/document/${id}`, [id]])),
  // Production (REQUIREMENTS §91): one page per F/PRD format.
  ...Object.fromEntries(
    [
      "prd-alc-production",
      "prd-process-parameter",
      "prd-slitting-alc",
      "prd-pouching-line-clearance",
      "prd-doctoring-alc",
      "prd-seaming-logbook",
      "prd-cutting-logbook",
      "prd-rewinding-logbook",
      "prd-sleeve-slitting-logbook",
      "prd-sharp-object-issue",
      "prd-ss-adhesive-mixing",
      "prd-ink-formulation",
      "prd-surgical-blade",
      "prd-label-sleeve-blade",
      "prd-pouching-blade",
      "prd-pouching-cutter-issue",
      "prd-pouch-scissor-issue",
      "prd-pouch-safety-cutter-issue",
      "prd-slitting-blade",
    ].map((id) => [`/document/${id}`, [id]])
  ),
  // System / Management (REQUIREMENTS §76): one page per F/SYS format.
  ...Object.fromEntries(
    [
      "sys-document-list",
      "sys-format-list",
      "sys-document-change",
      "sys-mrm-agenda",
      "sys-mrm-record",
      "sys-objectives",
      "sys-legal-requirements",
      "sys-brcgs-participate",
      "sys-audit-schedule",
      "sys-audit-plan",
      "sys-audit-risk",
      "sys-audit-findings",
      "sys-audit-nc",
      "sys-nc-car",
      "sys-hara-monthly",
      "sys-hara-annual",
      "sys-site-security",
      "sys-backward-trace",
      "sys-forward-trace",
      "sys-mock-recall",
    ].map((id) => [`/document/${id}`, [id]])
  ),
};

// One module's entries with the other departments' links taken out, and then
// any heading left standing over nothing (REQUIREMENTS §40): a "Service
// Reports" heading above a gap reads like a page that failed to load rather
// than like paperwork that isn't yours. A heading's links follow it, so a
// heading is worth keeping exactly when a link comes before the next heading of
// its own rank or above — a shelf's name (`group`) looks past its groups' own
// headings, a group's heading does not.
function visibleEntries(entries: NavEntry[], visibleDocumentIds: Set<string>): NavEntry[] {
  const kept = entries.filter((entry) => {
    if (isHeading(entry)) return true;
    const ids = LINK_DOCUMENT_IDS[entry.to];
    return !ids || ids.some((id) => visibleDocumentIds.has(id));
  });
  const rank = (h: NavHeading) => (h.group ? 0 : 1);
  return kept.filter((entry, i) => {
    if (!isHeading(entry)) return true;
    for (const next of kept.slice(i + 1)) {
      if (!isHeading(next)) return true;
      if (rank(next) <= rank(entry)) return false;
    }
    return false;
  });
}

const NAV_SYSTEM: NavItem[] = [
  { to: "/reports", labelKey: "nav.reports", icon: FiBarChart2 },
  { to: "/master-data", labelKey: "nav.masterData", icon: FiDatabase },
  // Everything anybody has done on the portal (REQUIREMENTS §62).
  { to: "/activity", labelKey: "nav.activityLog", icon: FiActivity },
  // Who did their documents on time — by person, department and module (REQUIREMENTS §64).
  { to: "/performance", labelKey: "nav.performance", icon: FiAward },
  // What the records show when read together — drift, repeats, overdue CAPA,
  // expired calibration, breakdowns, lux falls (REQUIREMENTS §75). Shown to
  // every account: the page reads only what the account may see.
  { to: "/insights", labelKey: "nav.insights", icon: FiTrendingUp },
];
// Demo Mode is not part of the product: its link is listed only on a server
// started with it, which is how the Playwright suites get their year of
// synthetic records (engine/features.ts, REQUIREMENTS §65).
const NAV_SYSTEM_WITH_DEMO: NavItem[] = [...NAV_SYSTEM, { to: "/demo", labelKey: "nav.demoMode", icon: FiPlayCircle }];

// USERS & ACCESS is the administrator's (REQUIREMENTS §66): everybody else is
// not shown it, and the server refuses them the accounts whatever they reach for.
const USERS_ITEM: NavItem = { to: "/users", labelKey: "nav.users", icon: FiUsers };
// FREQUENCY is the super admin's too (REQUIREMENTS §163): how often every document of every module falls due.
const FREQUENCY_ITEM: NavItem = { to: "/frequency", labelKey: "nav.frequency", icon: FiClock };
// THE DATABASE OVERVIEW is the super admin's too (REQUIREMENTS §83): the shared
// database's plain-English views, read-only; the server refuses everybody else.
const DATABASE_OVERVIEW_ITEM: NavItem = { to: "/database-overview", labelKey: "nav.databaseOverview", icon: FiServer };
// USER ACCESS is the super admin's too (REQUIREMENTS §84): who may use which module, and when each person signed in and out.
const ACCESS_ITEM: NavItem = { to: "/access", labelKey: "nav.accessDashboard", icon: FiUsers };
// THE MASTER LIST OF WHO DOES WHAT is the super admin's too (REQUIREMENTS §110), beside Users & Access: every document in
// F/SYS/02's order, who fills it, and each person's level.
const MASTER_LIST_ITEM: NavItem = { to: "/master-list", labelKey: "nav.masterList", icon: FiList };
// Each account's documents, each openable (REQUIREMENTS §462).
const USER_MASTER_LIST_ITEM: NavItem = { to: "/user-master-list", labelKey: "nav.userMasterList", icon: FiUsers };
// The Developer kit: read-only API keys for other systems (REQUIREMENTS §499).
const DEVELOPER_KIT_ITEM: NavItem = { to: "/developer-kit", labelKey: "nav.developerKit", icon: FiCode };
// INDEXING is the super admin's too (indexing/IndexingPage.tsx): every format and document, its versions and formulas.
const INDEXING_ITEM: NavItem = { to: "/indexing", labelKey: "nav.indexing", icon: FiList };

const SIDEBAR_STATE_KEY = "sidebar-open-modules";

function loadOpenState(): Record<string, boolean> {
  return readJSON<Record<string, boolean>>(SIDEBAR_STATE_KEY, {});
}

// One place decides whether a link is the page you're on, so the module header
// can light up for exactly the same reason its child link does.
const isActivePath = (path: string, to: string): boolean => path === to || path.startsWith(to + "/");

// THE DOCUMENT THE ADDRESS IS INSIDE. A record's address (/record/{id}) names no
// menu link, so the record is asked which document it belongs to.
function documentIdAt(path: string): string | undefined {
  const [root, id] = path.split("/").filter(Boolean);
  if (!id) return undefined;
  if (root === "record") return recordRepository.getById(id)?.documentId;
  return root === "document" || root === "soc" ? id : undefined;
}

// The menu link that is one document's own page. Links serving several documents
// (the HR and QC overviews) are not, so a QC format gets its own row instead.
function linkOfDocument(documentId: string, links: NavEntry[]): string | undefined {
  return links.find((e): e is NavItem => {
    if (isHeading(e)) return false;
    const ids = LINK_DOCUMENT_IDS[e.to];
    return ids?.length === 1 && ids[0] === documentId;
  })?.to;
}

// A CAPA report's address sits under /gap without naming its list.
function capaListAt(path: string): string | undefined {
  const [root, id] = path.split("/").filter(Boolean);
  if (root !== "gap" || !id || id === "internal" || id === "external") return undefined;
  return id === "complaint" ? "/gap/external" : "/gap/internal";
}

function NavGroup({ items, activeTo }: { items: NavEntry[]; activeTo: string | undefined }) {
  const t = useT();
  return (
    <>
      {items.map((item, i) => {
        if (isHeading(item)) {
          return (
            <div key={`heading-${i}`} className={item.group ? "nav-sub-label nav-group-label" : "nav-sub-label"}>
              {t(item.headingKey)}
            </div>
          );
        }
        const Icon = item.icon;
        const active = item.to === activeTo;
        return (
          <Link key={item.to} to={item.to} className={active ? "active" : ""} title={item.label} aria-current={active ? "page" : undefined}>
            <span className="nav-icon">
              <Icon size={16} />
            </span>
            <span className="nav-label">{item.label ?? t(item.labelKey)}</span>
          </Link>
        );
      })}
    </>
  );
}

export function Sidebar() {
  const { path: address } = useRouter();
  // A renamed module's old address lights the module's link as its new one does (utils/moduleSlug.ts, REQUIREMENTS §91).
  const pageAddress = currentAddress(address);
  const t = useT();
  const { user } = useAuth();
  // Ask Mitra follows the super admin's switch in the super admin's own menu too (engine/features.ts, 24-Nov-2026):
  // the staff are told by the server at sign-in; the super admin's menu reads the switch and redraws when it turns.
  const [, redrawMenu] = useState(0);
  useEffect(() => onMitraSwitch(() => redrawMenu((n) => n + 1)), []);
  useEffect(() => {
    if (user?.role !== "admin") return;
    assistantAccessApi.get().then((a) => setMitraSwitchedOn(a.staff)).catch(() => undefined);
  }, [user?.role]);
  // Demo Mode only where the server has it (§65); Users & Access only for the
  // administrator, whose own it is (§66).
  // THE FREQUENCY OF THE DOCUMENTS ONE ANSWERS FOR (REQUIREMENTS §202): on the workspace for anybody but the super admin, whose panel is System's.
  const frequencyForMe = !!user && user.role !== "admin" && frequencyDocsFor(documentRepository.getRecordableUnscoped(), false).length > 0;
  const systemItems = useMemo(() => {
    const all = demoModeAvailable() ? NAV_SYSTEM_WITH_DEMO : NAV_SYSTEM;
    // Master Data is the super admin's, Kapila Barad's and the testing accounts' (engine/masterDataAccess.ts, the owner, 28-Oct-2026 and 3-Nov-2026).
    const withMaster = mayOpenMasterData(user) ? all : all.filter((item) => item.to !== "/master-data");
    // Kapila Barad's System menu is Master Data alone (engine/masterDataAccess.ts mayOpenSystemPages, the owner, 3-Nov-2026, §173).
    const items = mayOpenSystemPages(user) ? withMaster : withMaster.filter((item) => item.to === "/master-data");
    return user?.role === "admin" ? [...items, INDEXING_ITEM, USERS_ITEM, FREQUENCY_ITEM, MASTER_LIST_ITEM, USER_MASTER_LIST_ITEM, ACCESS_ITEM, DATABASE_OVERVIEW_ITEM, DEVELOPER_KIT_ITEM] : items;
  }, [user]);
  const { visible, narrow, close } = useSidebar();
  const [openState, setOpenState] = useState<Record<string, boolean>>(loadOpenState);
  // WHICH MODULES AND LINKS THIS PERSON MAY OPEN (REQUIREMENTS §40).
  //
  // documentRepository.getAll() is already answered for the logged-in user's
  // own departments, so the modules it still has documents in are exactly the
  // modules worth offering — and a module all of whose links turned out to
  // belong to another department goes as well, because an empty panel only
  // invites a click that ends in a refusal.
  const visibleDocuments = documentRepository.getAll();
  const visibleModuleNames = new Set(visibleDocuments.map((d) => d.module));
  const visibleDocumentIds = new Set(visibleDocuments.map((d) => d.id));
  const baseModules = MODULE_ORDER.filter((m) => visibleModuleNames.has(m))
    .map((module) => ({ module, entries: visibleEntries(MODULE_LINKS[module], visibleDocumentIds) }))
    .filter(({ entries }) => entries.some((entry) => !isHeading(entry)));
  // WHICH DOCUMENT YOU ARE IN: its own link is lit, and a document without one
  // (every QC format) is given a row at the top of its module while it is open.
  const openDocumentId = documentIdAt(pageAddress);
  const openDocument = openDocumentId ? visibleDocuments.find((d) => d.id === openDocumentId) : undefined;
  const documentLink = openDocument && baseModules.map(({ entries }) => linkOfDocument(openDocument.id, entries)).find(Boolean);
  const path = documentLink ?? capaListAt(pageAddress) ?? pageAddress;
  const documentRow: NavItem | undefined =
    openDocument && !documentLink
      ? {
          to: pageAddress,
          labelKey: "",
          icon: FiFileText,
          label: /^F\//.test(openDocument.formatNo) ? `${openDocument.formatNo} · ${openDocument.name}` : openDocument.name,
        }
      : undefined;
  const modules = baseModules.map((m) => (documentRow && m.module === openDocument?.module ? { ...m, entries: [documentRow, ...m.entries] } : m));
  const mainItems = [...(assistantInMenu() ? NAV_MAIN : NAV_MAIN.filter((item) => item.to !== "/assistant")), ...(frequencyForMe ? [FREQUENCY_ITEM] : [])];
  // The most specific link that holds the page is the one lit, and the only one in the whole menu: on /hr/competence that
  // is the competence link, not the HR overview (/hr) too; on a module's collection, not the Document Library too (§283).
  const activeTo = [...mainItems, ...modules.flatMap(({ entries }) => entries), ...systemItems]
    .filter((item): item is NavItem => !isHeading(item) && isActivePath(path, item.to))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to;
  const currentModule = modules.find(({ entries }) => entries.some((entry) => !isHeading(entry) && entry.to === activeTo))?.module;
  // Undefined (never explicitly toggled) defaults to open — discoverable
  // without a click. Once a module has been explicitly opened or closed,
  // that choice is authoritative and persists across navigation: an earlier
  // version of this re-opened a just-collapsed module the instant you
  // navigated to any other page within it (e.g. clicking from CAPA to
  // Training), which made "closing" a module feel like it didn't stick.
  const isOpen = (module: string) => openState[module] ?? true;
  const allOpen = modules.every(({ module }) => isOpen(module));

  const persist = (next: Record<string, boolean>) => {
    writeJSON(SIDEBAR_STATE_KEY, next);
    setOpenState(next);
  };

  const toggle = (module: string) => persist({ ...openState, [module]: !isOpen(module) });
  // One control for "show me everything" / "get it out of the way", instead of
  // six clicks. Explicit either way, so it obeys the same stickiness rule.
  // Only the modules on screen are toggled, and whatever another
  // department's modules were left at is kept rather than wiped, so the same
  // browser still remembers them for whoever can see them (REQUIREMENTS §40).
  const toggleAll = () => persist({ ...openState, ...Object.fromEntries(modules.map(({ module }) => [module, !allOpen])) });

  // Going into a document opens its module once. Closing it afterwards sticks
  // until a different document is opened.
  useEffect(() => {
    if (openDocumentId && currentModule && !isOpen(currentModule)) persist({ ...openState, [currentModule]: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDocumentId, currentModule]);

  // A long menu brings the lit row into view.
  const currentModuleOpen = currentModule ? isOpen(currentModule) : false;
  useEffect(() => {
    if (!visible) return;
    // (after the page has been drawn, and clear of the company's name, which stays over the top of the menu)
    const frame = requestAnimationFrame(() => {
      const box = document.getElementById("app-sidebar");
      const link = box?.querySelector<HTMLElement>(".app-nav a.active");
      if (!box || !link) return;
      const at = link.getBoundingClientRect();
      const top = box.querySelector(".app-sidebar-brand")?.getBoundingClientRect().bottom ?? box.getBoundingClientRect().top;
      const bottom = box.getBoundingClientRect().bottom;
      if (at.top < top + 8 || at.bottom > bottom - 8) box.scrollTop += at.top - (top + bottom) / 2 + at.height / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, [path, currentModuleOpen, visible]);

  // As an overlay drawer the panel sits on top of the page, so going somewhere
  // has to put it away again — including when the assistant navigates for you.
  useEffect(() => {
    if (narrow) close();
  }, [pageAddress, narrow, close]);

  // Escape closes the drawer, the way every other overlay in the app does.
  useEffect(() => {
    if (!narrow || !visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [narrow, visible, close]);

  return (
    <>
      {narrow && visible && <div className="sidebar-backdrop no-print" onClick={close} aria-hidden="true" />}
      <aside
        id="app-sidebar"
        className={`app-sidebar no-print ${visible ? "is-open" : "is-closed"} ${narrow ? "is-drawer" : ""}`}
        aria-hidden={visible ? undefined : true}
        aria-label={t("nav.menu")}
      >
        <div className="app-sidebar-brand">
          {/* THE COMPANY'S MARK, and under the title the company's name alone
              (REQUIREMENTS §65). The 96px file drawn at 40px stays crisp on a
              2× screen and is a 5 KB decode; alt is empty because the name is
              written beside it; the address is relative, like assets/styles.css
              in index.html, so it holds from whatever base the app is opened. */}
          <img
            className="brand-logo notranslate"
            translate="no"
            src="brand/logo-96.png"
            width={40}
            height={40}
            alt=""
            decoding="async"
            draggable={false}
          />
          <div className="brand-text">
            <div className="title">{t("dash.title")}</div>
            <div className="subtitle notranslate" translate="no">
              {t("nav.brandSubtitle")}
            </div>
          </div>
        </div>

        <nav className="app-nav">
          <div className="nav-section-label">{t("nav.workspace")}</div>
          {/* Ask Mitra only for a person who has Mitra: the super admin may switch it off for the staff (engine/features.ts, 2-Nov-2026). */}
          <NavGroup items={mainItems} activeTo={activeTo} />

          {/* The heading and its expand/collapse belong to the modules
              underneath, so a department with no module of its own is not
              given a section header and a control over nothing
              (REQUIREMENTS §40). */}
          {modules.length > 0 && (
            <div className="nav-section-label with-action">
              <span>{t("nav.modules")}</span>
              <button
                type="button"
                className="nav-section-action"
                data-action="toggle-all-modules"
                onClick={toggleAll}
                title={allOpen ? t("nav.collapseAll") : t("nav.expandAll")}
                aria-label={allOpen ? t("nav.collapseAll") : t("nav.expandAll")}
              >
                {allOpen ? <FiChevronsUp size={13} /> : <FiChevronsDown size={13} />}
              </button>
            </div>
          )}

          {modules.map(({ module, entries }) => {
            const open = isOpen(module);
            const ModuleIcon = MODULE_ICONS[module];
            // Marked whether the module is open or shut, so a collapsed module
            // still tells you the page you're on lives inside it.
            const holdsCurrentPage = entries.some((entry) => !isHeading(entry) && entry.to === activeTo);
            return (
              <div key={module} className={`nav-module ${open ? "open" : "closed"} ${holdsCurrentPage ? "current" : ""}`} data-module={module}>
                <button
                  type="button"
                  className="nav-module-header"
                  onClick={() => toggle(module)}
                  aria-expanded={open}
                  title={t(`module.${module}`)}
                >
                  <span className="nav-icon">
                    <ModuleIcon size={15} />
                  </span>
                  <span className="nav-module-name">{t(`module.${module}`)}</span>
                  {holdsCurrentPage && !open && <span className="nav-module-dot" title={t("nav.currentSection")} />}
                  <FiChevronDown size={13} className="nav-module-chevron" />
                </button>
                {open && (
                  <div className="nav-module-body">
                    <NavGroup items={entries} activeTo={activeTo} />
                  </div>
                )}
              </div>
            );
          })}

          {/* The System menu is the super admin's (engine/masterDataAccess.ts mayOpenSystemPages, REQUIREMENTS §173, §193): an account with nothing in it is not shown its heading. */}
          {systemItems.length > 0 && (
            <>
              <div className="nav-section-label">{t("nav.system")}</div>
              <NavGroup items={systemItems} activeTo={activeTo} />
            </>
          )}
        </nav>

      </aside>
    </>
  );
}
