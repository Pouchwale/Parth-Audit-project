import React from "react";
import { Sidebar } from "./components/layout/Sidebar";
import { Topbar } from "./components/layout/Topbar";
import { ISO_DATE_RE, MONTH0_RE, YEAR_RE, useRouter } from "./store/router";
import { AssistantProvider } from "./store/AssistantContext";
import { SidebarProvider } from "./store/sidebar";
import { DocumentAssistant } from "./components/common/DocumentAssistant";
import { PresenceBeat } from "./components/common/PresenceBeat";
import { AssistantBriefingPopup } from "./components/common/AssistantBriefingPopup";
import { StorageFullBanner } from "./components/common/StorageFullBanner";
import { DailyNudge } from "./components/common/DailyNudge";
import { DatabaseSyncBanner } from "./components/common/DatabaseSyncBanner";

import { DashboardPage } from "./pages/DashboardPage";
import { DocumentLibraryPage } from "./pages/DocumentLibraryPage";
import { FileBrowserPage } from "./pages/FileBrowserPage";
import { CalendarPage } from "./pages/CalendarPage";
import { DayViewPage } from "./pages/DayViewPage";
import { RecordPage } from "./pages/RecordPage";
import { GapListPage, GapRecordPage } from "./pages/GapPage";
import { CapaHomePage, ComplaintListPage, ComplaintChecklistPage } from "./pages/CapaPage";
import { TrainingListPage, TrainingRecordPage } from "./pages/TrainingPage";
import { ChemicalMasterPage } from "./pages/ChemicalMasterPage";
import { ComplianceDetailPage, ComplianceListPage } from "./pages/CompliancePage";
import { ReportsPage } from "./pages/ReportsPage";
import { MasterDataPage } from "./pages/MasterDataPage";
import { DemoModePage } from "./pages/DemoModePage";
import { SearchPage } from "./pages/SearchPage";
import { AssistantPage } from "./pages/AssistantPage";
import { LicencePage } from "./pages/LicencePage";
import {
  DailyMonitoringListPage,
  FlyCatcherTrendPage,
  FlyCatcherRegisterPage,
  LizardTrendPage,
  PestControlOverviewPage,
  RodentTrendPage,
  ServiceReportListPage,
} from "./pages/PestControlPages";
import { HrDocumentPage, HrOverviewPage } from "./pages/HrPages";
import { HrMasterDataPage } from "./pages/HrMasterDataPage";
import { PurchaseDrivePage } from "./pages/PurchaseDrivePage";
import { PurchaseMasterDataPage } from "./pages/PurchaseMasterDataPage";
import { SharpToolMasterPage } from "./pages/SharpToolMasterPage";
import { QcOverviewPage } from "./pages/QcPages";
import { QaTaskListLoader, QcFmsPage } from "./pages/QcFmsPage";
import { UsersPage } from "./pages/UsersPage";
import { FrequencyPage } from "./pages/FrequencyPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ActivityLogPage } from "./pages/ActivityLogPage";
import { DatabaseOverviewPage } from "./pages/DatabaseOverviewPage";
import { AccessDashboardPage } from "./pages/AccessDashboardPage";
import { MasterListPage } from "./pages/MasterListPage";
import { UserMasterListPage } from "./pages/UserMasterListPage";
import { DeveloperKitPage } from "./pages/DeveloperKitPage";
// INDEXING: the index of every format and document, the super admin's (indexing/IndexingPage.tsx).
import { IndexingPage } from "../../indexing/IndexingPage";
// Every format's printed words as the index changed them, and the super admin's Text & layout panel (indexing/TextDesigner.tsx).
import { TextLayerHost } from "../../indexing/TextDesigner";
import { PerformancePage } from "./pages/PerformancePage";
import { InsightsPage } from "./pages/InsightsPage";
import { MitraReaction } from "./components/common/MitraReaction";
// REQUIREMENTS §81: confetti, the all-done card and the badges, after the reaction toast.
import { Celebration } from "./components/common/Celebration";
// REQUIREMENTS §81: the one owner of the speaker — sounds, Mitra's voice and the spoken reminders.
import { SoundVoiceHost } from "./components/common/SoundVoiceHost";
// REQUIREMENTS §81: the preview of an edited Word/Excel file uploaded back, drawn once for the whole app.
import { UploadChangesHost } from "./components/common/UploadChanges";
import { DocumentRecordsPage } from "./pages/DocumentRecordsPage";
import { assistantAvailable, auditorMode, demoModeAvailable } from "./engine/features";
import { mayOpenSystemPages } from "./engine/masterDataAccess";
import { useAuth } from "./store/AuthContext";
import { useT } from "./i18n";
import { currentModuleSlug } from "./utils/moduleSlug";

function NotFoundPage() {
  return (
    <div className="empty-state">
      <h2 className="text-xl mb-2">Page not found</h2>
      <p>The screen you're looking for doesn't exist yet.</p>
    </div>
  );
}

// THE SYSTEM MENU'S OTHER PAGES ARE NOT KAPILA BARAD'S (engine/masterDataAccess.ts mayOpenSystemPages, the owner,
// 3-Nov-2026, REQUIREMENTS §173): their addresses say so, as Master Data's does for everybody else (§134).
/** A super admin's page opened by anybody else (REQUIREMENTS §406: Indexing is the super admin's alone). */
function SuperAdminOnly() {
  return (
    <div className="empty-state" data-state="super-admin-only">
      <h2 className="text-xl mb-2">Only the super admin opens this page</h2>
      <p className="text-muted">Indexing - every format's mode (Automatic, Manual, Reference only, SAP), versions and formulas - is the super admin's.</p>
    </div>
  );
}

function SystemPageNotAllowed() {
  const t = useT();
  return (
    <div className="empty-state" data-state="system-not-allowed">
      <h2 className="text-xl mb-2">{t("system.onlyMasterData")}</h2>
      <p className="text-muted">{t("system.onlyMasterDataWhy")}</p>
    </div>
  );
}

// Route parameters come from the address bar, so anything can be in them.
// A year or month that isn't one is treated as not given (the page shows the
// current one) instead of reaching the page as NaN — "undefined NaN"
// headings, NaN options in the year list, a calendar stuck on NaN.
function yearParam(s: string | undefined): number | undefined {
  return s !== undefined && YEAR_RE.test(s) ? Number(s) : undefined;
}
function month0Param(s: string | undefined): number | undefined {
  return s !== undefined && MONTH0_RE.test(s) ? Number(s) : undefined;
}
function isRealISODate(s: string): boolean {
  if (!ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function RouteSwitch() {
  const { segments } = useRouter();
  const { user } = useAuth();
  const [root, ...rest] = segments;
  // Reports, the Activity Log, the Performance Scorecard, Insights and Demo Mode: not Kapila Barad's (§173).
  const systemPages = mayOpenSystemPages(user);

  switch (root) {
    case undefined:
    case "dashboard":
      return <DashboardPage />;
    case "library":
      // A renamed module's old address opens it under its new one (utils/moduleSlug.ts, REQUIREMENTS §91).
      return <DocumentLibraryPage moduleSlug={currentModuleSlug(rest[0])} />;
    case "files":
      // Document Files: the records for exactly one date span, filed by
      // module → document → month. Keyed so a new span remounts cleanly.
      return <FileBrowserPage key={rest.join("/")} scope={currentModuleSlug(rest[0])} from={rest[1]} to={rest[2]} />;
    case "calendar":
      // key forces a full remount on a genuine route change (e.g. the
      // assistant sending you to a specific month while already on this
      // page) so the very first render already reflects the new month —
      // CalendarPage's y/m state has no prop-resync effect of its own, so
      // without this a deep link to a new month while already mounted here
      // would silently keep showing the old one.
      return <CalendarPage key={rest.join("/")} year={yearParam(rest[0])} month={month0Param(rest[1])} />;
    case "day":
      // Not a real date (#/day/abc, #/day/2026-02-31): nothing to show, and
      // the Day View can't even print a heading for it.
      if (rest[0] !== undefined && !isRealISODate(rest[0])) return <NotFoundPage />;
      return <DayViewPage date={rest[0]} />;
    case "record":
      return <RecordPage recordId={rest[0]} />;
    case "gap":
      // /gap → Internal-or-External chooser; /gap/internal, /gap/external →
      // the two lists; /gap/complaint/{id} → a complaint checklist;
      // /gap/{id} → an internal findings report (kept for existing links).
      // Record pages are keyed by id: they read their record once, so moving
      // from one record straight to another (a reminder, Back / Forward) has
      // to remount them — otherwise the page kept showing the first record
      // and its next edit was saved into the second.
      if (!rest[0]) return <CapaHomePage />;
      if (rest[0] === "internal") return <GapListPage />;
      if (rest[0] === "external") return <ComplaintListPage />;
      if (rest[0] === "complaint") return rest[1] ? <ComplaintChecklistPage key={rest[1]} recordId={rest[1]} /> : <ComplaintListPage />;
      return <GapRecordPage key={rest[0]} recordId={rest[0]} />;
    case "training":
      return rest[0] ? <TrainingRecordPage key={rest[0]} recordId={rest[0]} /> : <TrainingListPage />;
    case "pest-control":
      return <PestControlOverviewPage />;
    case "pest":
      // The Pest Control module's own pages — Daily Report / Service Reports /
      // Trend Analysis. Keyed like Calendar/Reports so a deep link to another
      // month/year/service remounts cleanly.
      if (rest[0] === "daily") {
        return <DailyMonitoringListPage key={rest.join("/")} year={yearParam(rest[1])} month={month0Param(rest[2])} />;
      }
      if (rest[0] === "service") return <ServiceReportListPage key={rest.join("/")} slug={rest[1] ?? ""} year={yearParam(rest[2])} />;
      if (rest[0] === "trend" && rest[1] === "rodent") return <RodentTrendPage key={rest.join("/")} year={yearParam(rest[2])} />;
      if (rest[0] === "trend" && rest[1] === "lizard") return <LizardTrendPage key={rest.join("/")} year={yearParam(rest[2])} />;
      if (rest[0] === "trend" && rest[1] === "fly-catcher") return <FlyCatcherTrendPage key={rest.join("/")} year={yearParam(rest[2])} />;
      // The F/HR/18 register on a page of its own; the trend page shows the trend alone (REQUIREMENTS §222).
      if (rest[0] === "fly-catcher") return <FlyCatcherRegisterPage key={rest.join("/")} year={yearParam(rest[1])} month={month0Param(rest[2])} />;
      return <NotFoundPage />;
    case "hr":
      // HR Records — the Human Resources module's own formats (sixteen, and the two cleaning records of §86): the
      // overview of their five groups, and one page per format (REQUIREMENTS §47) —
      // and HR Master Data, the employee sheet those formats fetch from (§53).
      if (rest[0] === "master-data") return <HrMasterDataPage />;
      return rest[0] ? <HrDocumentPage key={rest[0]} slug={rest[0]} /> : <HrOverviewPage />;
    case "performance":
      // The scorecard: who did their documents on time, by person, department and module (REQUIREMENTS §64).
      return systemPages ? <PerformancePage /> : <SystemPageNotAllowed />;
    case "notifications":
      // Each person's notifications by day, from the server's ledger, under the bell's "See all" (REQUIREMENTS §97).
      return <NotificationsPage />;
    case "insights":
      // What the plant's records show when read together, worked out by fixed rules from them (REQUIREMENTS §75).
      return systemPages ? <InsightsPage /> : <SystemPageNotAllowed />;
    // Users & Access — the administrator makes the accounts (REQUIREMENTS §66).
    case "users":
      return <UsersPage />;
    // How often every document of every module falls due — the super admin's panel (REQUIREMENTS §163).
    case "frequency":
      return <FrequencyPage />;
    // The shared database's plain-English views, read-only — the super admin's (REQUIREMENTS §83).
    case "database-overview":
      return <DatabaseOverviewPage />;
    // Who may use which module, and when each person signed in and out — the super admin's (REQUIREMENTS §84).
    case "access":
      return <AccessDashboardPage />;
    // The master list of who does what: every document in F/SYS/02's order, who fills it and each person's level — the super admin's (REQUIREMENTS §110).
    case "master-list":
      return <MasterListPage />;
    // The same list person by person: each account's documents, each openable — the super admin's (REQUIREMENTS §462).
    case "user-master-list":
      return <UserMasterListPage />;
    // Read-only API keys and every module's addresses for other systems — the super admin's (REQUIREMENTS §498).
    case "developer-kit":
      return <DeveloperKitPage />;
    // The index of every format and document, its versions and formulas — the super admin's (indexing/).
    // (the super admin's alone, opened from the menu or typed into the address bar: §406)
    case "indexing":
      return user?.role === "admin" ? <IndexingPage /> : <SuperAdminOnly />;
    case "activity":
      // Everything anybody has done on the portal (REQUIREMENTS §62).
      return systemPages ? <ActivityLogPage /> : <SystemPageNotAllowed />;
    case "qc":
      // QC Records — Quality Control's overview of its formats (thirty-eight with §57, more since) in
      // their seven sections, and of its three log sheets kept with the
      // lamination line's paperwork (REQUIREMENTS §58). Each row opens the
      // format's own page, which is where "Open Document" lands too.
      // QC FMS — the tasks Kapila Barad gives the QC team (REQUIREMENTS §496).
      if (rest[0] === "fms") return <QcFmsPage />;
      return <QcOverviewPage />;
    case "production":
      // The Sharp Objects Master Data - name, department, shift - the four Sharp Objects & Blades sheets fill from (§254).
      return rest[0] === "sharp-master" ? <SharpToolMasterPage /> : <NotFoundPage />;
    case "purchase":
      // Purchase Master Data — the List of Approved Suppliers with each supplier's rating (REQUIREMENTS §186).
      if (rest[0] === "master-data") return <PurchaseMasterDataPage />;
      // The Purchase Drive, a folder in it after it (REQUIREMENTS §231).
      if (rest[0] === "drive") return <PurchaseDrivePage key={rest.join("/")} folderId={rest[1] ? decodeURIComponent(rest[1]) : undefined} />;
      return <NotFoundPage />;
    case "document":
      // Any other log sheet's own page — where "Open Document" lands.
      return rest[0] ? <DocumentRecordsPage key={rest[0]} docId={rest[0]} /> : <NotFoundPage />;
    case "chemical-master":
      return <ChemicalMasterPage />;
    case "licence":
      return <LicencePage />;
    case "soc":
      return rest[0] ? <ComplianceDetailPage documentId={rest[0]} /> : <ComplianceListPage />;
    case "reports":
      // Same reasoning as Calendar's key above: forces a clean remount on a
      // genuine route change instead of relying solely on ReportsPage's own
      // props-resync effect, which otherwise paints the previous month for
      // one frame before catching up (effects run after paint).
      if (!systemPages) return <SystemPageNotAllowed />;
      return <ReportsPage key={rest.join("/")} initialYear={yearParam(rest[0])} initialMonth={month0Param(rest[1])} initialTab={rest[2]} />;
    case "master-data":
      return <MasterDataPage />;
    case "demo":
      // Not a page of the product: the address shows the same "Page not found"
      // as any other that does not exist, unless the server was started with
      // Demo Mode (engine/features.ts, REQUIREMENTS §65).
      if (!demoModeAvailable()) return <NotFoundPage />;
      return systemPages ? <DemoModePage /> : <SystemPageNotAllowed />;
    case "search":
      return <SearchPage />;
    case "assistant":
      // Not a page for a person the super admin switched Mitra off for (engine/features.ts, 2-Nov-2026): the same
      // "Page not found" as any address that does not exist; the server refuses Mitra's routes for them anyway.
      return assistantAvailable() ? <AssistantPage /> : <NotFoundPage />;
    default:
      return <NotFoundPage />;
  }
}

// One screen failing to render must not take the whole app with it: without
// this, any exception while drawing a page left a blank white window, sidebar
// and all. Keyed by the address (below), so going anywhere else starts over.
class ScreenErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error("A screen failed to render:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty-state" role="alert">
        <h2 className="text-xl mb-2">This screen couldn't be shown</h2>
        <p>
          Something went wrong while drawing it. Records already saved are not affected. <a href="#/dashboard">Back to the Dashboard</a>
        </p>
      </div>
    );
  }
}

function Screen() {
  const { path } = useRouter();
  return (
    <ScreenErrorBoundary key={path}>
      <RouteSwitch />
    </ScreenErrorBoundary>
  );
}

export function App() {
  return (
    <AssistantProvider>
      <SidebarProvider>
        <div className="app-shell">
          <Sidebar />
          <div className="app-main">
            <Topbar />
            <div className="app-content">
              <StorageFullBanner />
              {/* The day's own notification: what is waiting for this person, and where it leaves them on the scorecard (REQUIREMENTS §69). */}
              <DailyNudge />
              <DatabaseSyncBanner />
              <Screen />
            </div>
          </div>
        </div>
      </SidebarProvider>
      {/* The floating Mitra, for a person who has Mitra: the super admin may switch it off for the staff (2-Nov-2026). */}
      {assistantAvailable() && <DocumentAssistant />}
      {/* Mitra's reaction to work done on time or late — one toast, bottom left (REQUIREMENTS §64). */}
      {/* Where this person is, for the super admin's Live now (REQUIREMENTS §453). */}
      <PresenceBeat />
      {/* The QA Task List set into the QC FMS by itself, while Kapila Barad or the super admin has DCRS open (§498). */}
      <QaTaskListLoader />
      {/* Auditor mode (§456): no Mitra reactions, sounds or voice either. */}
      {!auditorMode() && <MitraReaction />}
      <Celebration />
      {!auditorMode() && <SoundVoiceHost />}
      <UploadChangesHost />
      <AssistantBriefingPopup />
      <TextLayerHost />
    </AssistantProvider>
  );
}
