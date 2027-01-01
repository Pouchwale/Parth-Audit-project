// THE SUPER ADMIN'S DASHBOARD, KEPT SIMPLE (REQUIREMENTS §463, 29-Dec-2026).
//
// "superadmin don't need to filled any document so make sure there is no
// document appear in dashboard ... superadmin just need score and watched all
// activity and document which are filled" (the owner, 29-Dec-2026).
//
// So the super admin's dashboard shows no record to fill, no "due today" list,
// no personal day card, no briefing and no modules card. It shows four things:
//   1. three counts: filled today, waiting for verification, overdue this month;
//   2. every person's score (the TeamScoreCard of §92, with the day/month/year filter and the twelve months of §486);
//   3. the latest documents people have filled (newest first), each opening the record;
//   4. the latest activity from the Activity Log (newest first).
// Every other account keeps its own dashboard (pages/DashboardPage.tsx).
import React, { useEffect, useMemo, useState } from "react";
import { FiArrowRight, FiCheckCircle, FiClock, FiAlertTriangle } from "react-icons/fi";
import { api } from "../../api/client";
import { recordRepository } from "../../data/repositories/recordRepository";
import { documentRepository } from "../../data/repositories/documentRepository";
import { routeForRecord } from "../../engine/reminders";
import { documentTextIn } from "../../i18n/documentText";
import { useAppStore } from "../../store/AppStore";
import { useRouter } from "../../store/router";
import { formatDisplayDate, formatDisplayDateTime, todayISO, toISODate } from "../../utils/date";
import { StatusBadge } from "../common/StatusBadge";
import { TeamScoreCard } from "../common/TeamScoreCard";

const FILLED = ["Submitted", "Pending Verification", "Verified"];
const LIST_SIZE = 8;

interface ActivityLine {
  id: string;
  at: string;
  userName: string;
  action: string;
  target: string;
}

function Count({ icon: Icon, value, label, tone, onClick, id }: { icon: React.ComponentType<{ size?: number }>; value: number; label: string; tone: string; onClick?: () => void; id: string }) {
  return (
    <button type="button" className="sa-count" data-count={id} onClick={onClick} disabled={!onClick}>
      <span className="sa-count-icon" style={{ color: tone }}>
        <Icon size={18} />
      </span>
      <span className="sa-count-value" style={{ color: tone }}>
        {value}
      </span>
      <span className="sa-count-label">{label}</span>
    </button>
  );
}

export function SuperAdminDashboard() {
  const { mode, version, lang } = useAppStore();
  const { navigate } = useRouter();
  const isDemo = mode === "demo";
  const today = todayISO();

  const { filledToday, waiting, overdue, latest } = useMemo(() => {
    const all = recordRepository.query({ isDemo });
    const now = new Date();
    const month = recordRepository.monthStats(now.getFullYear(), now.getMonth(), { isDemo });
    const filled = all.filter((r) => FILLED.includes(r.status) && r.submittedAt);
    filled.sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""));
    return {
      filledToday: filled.filter((r) => toISODate(new Date(r.submittedAt!)) === today).length,
      waiting: all.filter((r) => r.status === "Pending Verification").length,
      overdue: month.overdue,
      latest: filled.slice(0, LIST_SIZE),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, version, today]);

  const docs = documentRepository.getAll();

  // The Activity Log's newest lines; null while they are read, a message when they cannot be.
  const [activity, setActivity] = useState<ActivityLine[] | null>(null);
  const [activityWhy, setActivityWhy] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .get<{ lines: ActivityLine[] }>(`/activity?limit=${LIST_SIZE}`)
      .then((res) => alive && setActivity(Array.isArray(res?.lines) ? res.lines : []))
      .catch(() => alive && setActivityWhy("The activity could not be read just now."));
    return () => {
      alive = false;
    };
  }, [version]);

  return (
    <div className="sa-dash" data-page="super-admin-dashboard">
      <div className="sa-head">
        <h1 className="text-2xl">Dashboard</h1>
        <span className="text-muted">{formatDisplayDate(today)}</span>
      </div>

      <div className="sa-counts">
        <Count id="filled-today" icon={FiCheckCircle} value={filledToday} label="Filled today" tone="var(--color-success)" />
        <Count id="waiting" icon={FiClock} value={waiting} label="Waiting for verification" tone="var(--color-warning)" />
        <Count id="overdue" icon={FiAlertTriangle} value={overdue} label="Overdue this month" tone="var(--color-danger)" onClick={() => navigate("/performance")} />
      </div>

      {/* The whole width (§486): every person's twelve months are beside their score. */}
      <TeamScoreCard />

      <div className="sa-grid">
        <div className="sa-col">
          <section className="card mb-4" data-section="filled-documents">
            <div className="card-header">
              <h2 className="text-lg">Filled documents</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/files")}>
                See all <FiArrowRight size={13} />
              </button>
            </div>
            {latest.length === 0 ? (
              <p className="text-muted text-sm card-pad">No document has been filled yet.</p>
            ) : (
              <ul className="sa-list">
                {latest.map((r) => {
                  const doc = docs.find((d) => d.id === r.documentId);
                  return (
                    <li key={r.id}>
                      <button type="button" className="sa-row" data-record={r.id} onClick={() => navigate(routeForRecord(doc, r.id))}>
                        <span className="sa-row-main">
                          <span className="sa-row-title">{documentTextIn(doc?.name, lang) || r.documentId}</span>
                          <span className="sa-row-sub">
                            {r.submittedBy || "Someone"} · {formatDisplayDateTime(r.submittedAt)}
                          </span>
                        </span>
                        <StatusBadge status={r.status} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="sa-col">
          <section className="card mb-4" data-section="activity">
            <div className="card-header">
              <h2 className="text-lg">Activity</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/activity")}>
                See all <FiArrowRight size={13} />
              </button>
            </div>
            {activityWhy !== null ? (
              <p className="text-muted text-sm card-pad">{activityWhy}</p>
            ) : activity === null ? (
              <p className="text-muted text-sm card-pad">Reading…</p>
            ) : activity.length === 0 ? (
              <p className="text-muted text-sm card-pad">Nothing has been done yet.</p>
            ) : (
              <ul className="sa-list">
                {activity.map((l) => (
                  <li key={l.id} className="sa-row sa-row-static">
                    <span className="sa-row-main">
                      <span className="sa-row-title">
                        <strong>{l.userName || "Someone"}</strong> {l.action}
                      </span>
                      {l.target && <span className="sa-row-sub">{l.target}</span>}
                    </span>
                    <span className="sa-row-time">{formatDisplayDateTime(l.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
