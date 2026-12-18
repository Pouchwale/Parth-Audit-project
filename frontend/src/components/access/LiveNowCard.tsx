import React, { useEffect, useState } from "react";
import { FiActivity, FiEdit3, FiEye } from "react-icons/fi";
import { Link } from "../../store/router";
import { formatDisplayDate } from "../../utils/date";

// LIVE NOW — who is on which document this minute (the owner, 18-Dec-2026, REQUIREMENTS §453), on the super admin's
// User access page. Read from the server every 10 seconds while the page is in front (backend/presenceRoutes.ts); a
// person drops off the list about a minute after they close the site or the computer sleeps.

interface PresenceLine {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  path: string;
  documentId: string;
  formatNo: string;
  documentName: string;
  recordId: string;
  recordDate: string;
  doing: "viewing" | "editing";
  since: string;
  seen: string;
}

const EVERY_MS = 10_000;

/** The screen in words, where no document is open. */
function screenWords(path: string): string {
  const root = path.split("/").filter(Boolean)[0] ?? "";
  const named: Record<string, string> = {
    "": "Dashboard",
    dashboard: "Dashboard",
    access: "User access",
    users: "Users & Access",
    assistant: "Mitra",
    search: "Search",
    files: "Document Files",
    indexing: "Indexing",
    hr: "HR Records",
    qc: "QC Records",
  };
  return named[root] ?? root.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function LiveNowCard(): React.ReactElement {
  const [people, setPeople] = useState<PresenceLine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/presence", { credentials: "include", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { people: PresenceLine[] };
        if (!stop) {
          setPeople(body.people);
          setFailed(false);
          setNow(Date.now());
        }
      } catch {
        if (!stop) setFailed(true);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), EVERY_MS);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);

  const minutes = (iso: string) => {
    const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
    return m < 1 ? "just now" : m === 1 ? "1 min" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  };
  const onDocument = (people ?? []).filter((p) => p.documentId).length;

  return (
    <div className="card mb-3" data-section="access-live-now">
      <div className="card-pad">
        <div className="flex items-center justify-between gap-2 wrap mb-2">
          <h2 className="text-lg" style={{ margin: 0 }}>
            <FiActivity size={15} style={{ verticalAlign: -2 }} /> Live now — who is on which document
          </h2>
          <span className="text-xs text-muted">
            {people ? `${people.length} on DCRS, ${onDocument} on a document · updates every 10 seconds` : "Loading…"}
          </span>
        </div>
        {failed && <div className="text-sm text-muted mb-2">Could not be read just now — trying again.</div>}
        {people && people.length === 0 && <div className="text-sm text-muted">Nobody is on DCRS right now.</div>}
        {people && people.length > 0 && (
          <div className="table-wrap">
            <table className="table" data-field="live-now-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Document</th>
                  <th>Record</th>
                  <th>Doing</th>
                  <th>On it for</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p, i) => (
                  <tr key={`${p.userId}-${i}`} data-person={p.email}>
                    <td>
                      <div className="font-semibold">{p.name || p.email}</div>
                      <div className="text-xs text-muted">{p.role === "admin" ? "Super admin" : p.email}</div>
                    </td>
                    <td>
                      <Link to={p.path}>{p.documentId ? `${p.formatNo} ${p.documentName}`.trim() : screenWords(p.path)}</Link>
                    </td>
                    <td>{p.recordId ? (p.recordDate ? formatDisplayDate(p.recordDate) : "Open record") : <span className="text-muted">—</span>}</td>
                    <td>
                      {p.doing === "editing" ? (
                        <span style={{ color: "var(--color-success)" }}>
                          <FiEdit3 size={12} /> Filling in
                        </span>
                      ) : (
                        <span className="text-muted">
                          <FiEye size={12} /> Viewing
                        </span>
                      )}
                    </td>
                    <td className="text-sm">{minutes(p.since)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
