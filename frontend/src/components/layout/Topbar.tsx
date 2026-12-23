import React from "react";
import { FiUser, FiPlayCircle, FiCheckCircle, FiLogOut, FiZap, FiMenu, FiSidebar, FiArrowLeft } from "react-icons/fi";
import { useAppStore } from "../../store/AppStore";
import { useAuth } from "../../store/AuthContext";
import { confirmLeave, useRouter } from "../../store/router";
import { LogoutReview } from "../common/LogoutReview";
import { pressable } from "../../utils/pressable";
import { useSidebar } from "../../store/sidebar";
import { auditorMode, demoModeAvailable } from "../../engine/features";
import { AuditorModeButton } from "./AuditorModeButton";
import { useT } from "../../i18n";
import { NotificationBell } from "./NotificationBell";
import { LanguageSwitcher } from "../common/LanguageSwitcher";
import { openBriefing } from "../common/AssistantBriefingPopup";
import { ChangePasswordDialog } from "../common/ChangePasswordDialog";
import { Clock, ConnectionStatus } from "./TopbarStatus";
import { SoundToggle } from "./SoundToggle";
import { ThemeSwitch } from "./ThemeSwitch";
import { SkyArc } from "./SkyArc";
import { StreakCounter } from "./StreakCounter";

export function Topbar() {
  const { mode, setMode } = useAppStore();
  const { user, logout } = useAuth();
  const [changingPassword, setChangingPassword] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const { navigate, back, canGoBack, path } = useRouter();
  const { visible: sidebarVisible, toggle: toggleSidebar } = useSidebar();
  const t = useT();
  // BACK FROM WHEREVER YOU ARE (the owner, 3-Nov-2026: "add back option in whole project so user can go back from wherever
  // he is at the time", REQUIREMENTS §175): the page you came from (the router's own trail, §48), or the Dashboard when
  // this screen was opened straight from an address. On the Dashboard with nothing behind it there is nowhere to go, so
  // the button is not shown there.
  const onHome = path === "/" || path === "/dashboard";
  const showBack = canGoBack || !onHome;

  return (
    <>
      {/* ON A PHONE (REQUIREMENTS §75) the bar keeps every control and gives up
          only room: styles.css cuts the words beside an icon, shortens the
          name and lets the controls wrap rather than widen the page. The two
          groups are named for that; nothing else reads the names. */}
      <div className="app-topbar no-print">
        {/* The sky, while the theme follows the sun (REQUIREMENTS §166): the band is the bar's own background, this is what moves in it. */}
        <SkyArc />
        <div className="app-topbar-start flex items-center gap-3">
          {/* The only way back once the panel is closed, so it lives here
              rather than inside the panel it hides. */}
          <button
            type="button"
            className={`sidebar-toggle ${sidebarVisible ? "is-open" : ""}`}
            data-action="toggle-sidebar"
            onClick={toggleSidebar}
            title={sidebarVisible ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-label={sidebarVisible ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-controls="app-sidebar"
            aria-expanded={sidebarVisible}
          >
            {sidebarVisible ? <FiSidebar size={16} /> : <FiMenu size={16} />}
          </button>
          {showBack && (
            <button type="button" className="btn btn-ghost btn-sm topbar-back" data-action="back" onClick={() => back()} title={t("common.back")} aria-label={t("common.back")}>
              <FiArrowLeft size={14} /> <span className="topbar-label">{t("common.back")}</span>
            </button>
          )}
          {/* The Live / Demo switch exists only on a server started with Demo Mode
              (engine/features.ts, REQUIREMENTS §65). The product has one mode, and
              a lone "Live" pill would be a switch to nowhere. */}
          {demoModeAvailable() && (
            <div className="pill-tabs">
              <div className={`pill-tab ${mode === "live" ? "active" : ""}`} {...pressable(() => setMode("live"), mode === "live")} title={t("top.liveModeTitle")}>
                <FiCheckCircle size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
                {t("top.liveMode")}
              </div>
              <div
                className={`pill-tab ${mode === "demo" ? "active" : ""}`}
                {...pressable(() => {
                  setMode("demo");
                  navigate("/demo");
                }, mode === "demo")}
                title={t("top.demoModeTitle")}
              >
                <FiPlayCircle size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
                {t("top.demoMode")}
              </div>
            </div>
          )}
        </div>
        <div className="app-topbar-end flex items-center gap-3">
          {/* Whether the site can be reached and how fast, as a colour; and the
              time of day, ticking (REQUIREMENTS §78). */}
          <ConnectionStatus />
          <Clock />
          {/* The one language control for the whole app, reachable from every
              screen; beside it, a word on which translation is showing. */}
          <LanguageSwitcher />
          {/* Light, dark, or the same as the computer (REQUIREMENTS §90): after the
              language, so the bar still begins connection, clock, language. */}
          <ThemeSwitch />
          {/* Mitra's sounds and voice, muted or brought back in one press (REQUIREMENTS §81). */}
          {!auditorMode() && <SoundToggle />}
          {/* THE DAILY STREAK, ON EVERY SCREEN (the owner, 25-Oct-2026: "like snapchat"): 🔥 and the working days
              in a row kept, ⌛ from 15:30 while today is at risk; a press opens the day card. After the sound
              button, so the bar still begins connection, clock, language, theme, sound. Not for the super admin. */}
          <StreakCounter />
          <button className="btn btn-secondary btn-sm" onClick={openBriefing} title={t("top.briefingTitle")} aria-label={t("top.todaysBriefing")}>
            <FiZap size={13} /> <span className="topbar-label topbar-wide-label">{t("top.todaysBriefing")}</span>
          </button>
          <NotificationBell />
          {/* AUDITOR MODE (§456): the super admin's on/off for Mitra, for everybody, the super admin too. */}
          {user?.role === "admin" && <AuditorModeButton />}
          {/* PASSWORDS ARE THE SUPER ADMIN'S (REQUIREMENTS §105): only the super admin's
              own name opens "Change password"; everybody else signs in with the password
              the super admin gave them, so their name is only their name. */}
          {user?.role === "admin" ? (
            <button className="btn btn-ghost btn-sm flex items-center gap-2" data-action="change-password" onClick={() => setChangingPassword(true)} title={`${user?.email ?? ""} — ${t("top.changePassword")}`}>
              <FiUser size={15} className="text-muted" />
              <span className="topbar-name text-sm font-semibold notranslate" translate="no" title={user?.name}>
                {user?.name}
              </span>
              <span className="topbar-role badge badge-Verified">{t("top.admin")}</span>
            </button>
          ) : (
            <span className="btn btn-ghost btn-sm flex items-center gap-2" data-field="signed-in-as" title={user?.email ?? ""} style={{ cursor: "default" }}>
              <FiUser size={15} className="text-muted" />
              <span className="topbar-name text-sm font-semibold notranslate" translate="no" title={user?.name}>
                {user?.name}
              </span>
            </span>
          )}
          {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
          {/* EVERY LOG-OUT ASKS ABOUT TODAY'S WORK FIRST (REQUIREMENTS §72).
              confirmLeave still runs after it, so a sheet being designed is
              still asked about too — the two questions are different: one is
              about a draft on this screen, this one about the day's records. */}
          <button className="btn btn-ghost btn-sm" data-action="logout" onClick={() => setLoggingOut(true)} title={t("top.logOut")} aria-label={t("top.logOut")}>
            <FiLogOut size={13} /> <span className="topbar-label">{t("top.logOut")}</span>
          </button>
          {loggingOut && (
            <LogoutReview
              onCancel={() => setLoggingOut(false)}
              onLogout={() => {
                setLoggingOut(false);
                confirmLeave(() => void logout());
              }}
            />
          )}
        </div>
      </div>
      {/* The band that says WHICH mode this is — said only where there are two to tell apart. */}
      {demoModeAvailable() && <div className={`mode-banner no-print ${mode}`}>{mode === "demo" ? t("top.demoBanner") : t("top.liveBanner")}</div>}
    </>
  );
}
