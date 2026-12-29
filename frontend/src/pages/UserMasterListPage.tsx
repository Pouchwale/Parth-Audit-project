import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FiChevronDown, FiChevronRight, FiExternalLink, FiList, FiUsers } from "react-icons/fi";
import { ApiError, usersApi } from "../api/client";
import { useAccessDocs, useAccessRules } from "../components/access/AccessSection";
import { DEPARTMENTS } from "../data/seed/departments";
import type { AccessRules } from "../engine/accessRules";
import { masterLevelName } from "../engine/accountWords";
import { documentOpenRoute } from "../engine/documentRoutes";
import { masterAccess, masterBosses, masterSections, userWise, type UserDocument } from "../engine/masterList";
import { useT } from "../i18n";
import { useAuth } from "../store/AuthContext";
import { useAppStore } from "../store/AppStore";
import { Link } from "../store/router";
import type { ManagedUser } from "../types/auth";

// THE USER-WISE MASTER LIST — /user-master-list, the super admin's own (REQUIREMENTS §462).
//
// The owner, 29-Dec-2026: "now i want the user wise master list in the superadmin section that shows which documents are
// assigned to which user . and it should be openable from that master list also".
//
// The master list of who does what (§110, /master-list) turned round: one block per active staff account, by name, with
// the documents they fill (answer for) and, ticked on, those they may only open, in F/SYS/02's order. Each document has
// an Open button that goes where Open Document goes everywhere else (engine/documentRoutes.ts). It only reads: who fills
// what and the levels are changed on the master list or Users & Access, which write the one "access" item this reads.

const lower = (s: string): string => s.trim().toLowerCase();
const moduleName = (code: string): string => DEPARTMENTS.find((d) => d.code === code)?.name ?? (code || "Other");

export function UserMasterListPage() {
  const { user: me } = useAuth();
  const isAdmin = me?.role === "admin";
  const { uiLang } = useAppStore();
  const t = useT();
  const accessRules = useAccessRules(isAdmin);
  const { all } = useAccessDocs();
  const [people, setPeople] = useState<ManagedUser[] | null>(null);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [withViewOnly, setWithViewOnly] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!isAdmin) return;
    usersApi
      .list()
      .then((res) => setPeople(res.users))
      .catch((err) => setPeopleError(err instanceof ApiError ? err.message : "The accounts could not be read."));
  }, [isAdmin]);

  const sections = useMemo(() => masterSections(all, (f) => t(`freq.${f}`)), [all, t]);
  const rules: AccessRules | null = accessRules.loaded?.rules ?? null;
  const access = useMemo(() => (rules ? masterAccess(sections, rules) : null), [sections, rules]);
  const lines = useMemo(() => (access ? userWise(sections, access, people ?? []) : []), [sections, access, people]);
  const bosses = useMemo(() => masterBosses(people ?? []), [people]);
  const defs = useMemo(() => new Map(all.map((d) => [d.id, d] as const)), [all]);

  // A person is kept when the words are in their name or e-mail, or in one of their documents (then only those show).
  const needle = find.trim().toLowerCase();
  const shown = useMemo(
    () =>
      lines
        .map((line) => {
          const listed = withViewOnly ? line.documents : line.documents.filter((d) => d.fills);
          if (!needle || `${line.person.name} ${line.person.email}`.toLowerCase().includes(needle)) return { line, listed };
          return { line, listed: listed.filter((d) => `${d.row.formatNo} ${d.row.name}`.toLowerCase().includes(needle)) };
        })
        .filter(({ line, listed }) => !needle || listed.length > 0 || `${line.person.name} ${line.person.email}`.toLowerCase().includes(needle)),
    [lines, withViewOnly, needle]
  );
  const toggle = useCallback((email: string) => {
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  }, []);

  if (!isAdmin) {
    return (
      <div className="empty-state" data-page="user-master-list" data-state="not-admin">
        <h2 className="text-xl mb-2">User-wise master list</h2>
        <p className="text-muted">This list is the super admin's own.</p>
      </div>
    );
  }

  const loading = !access || !people;
  const part = (d: UserDocument): string => (d.fills ? `Fills · ${masterLevelName(uiLang, d.level)}` : masterLevelName(uiLang, d.level));

  return (
    <div data-page="user-master-list" data-state={loading ? "loading" : "ready"}>
      <div className="flex items-center justify-between mb-1 wrap gap-3">
        <div>
          <h1 className="text-2xl mb-1">User-wise master list</h1>
          <p className="text-muted text-sm" style={{ maxWidth: 900 }}>
            Every person and the documents assigned to them: the ones they fill, and if you tick it, the ones they may only
            open. Click a name to see their list; Open takes you to the document. Who fills what is changed on the master
            list or on Users &amp; Access.
          </p>
        </div>
        <div className="flex gap-2 wrap">
          <Link to="/master-list" className="btn btn-secondary btn-sm">
            <FiList size={13} /> {t("nav.masterList")}
          </Link>
          <Link to="/users" className="btn btn-secondary btn-sm">
            <FiUsers size={13} /> {t("nav.users")}
          </Link>
        </div>
      </div>

      {(accessRules.error || peopleError) && <div className="auth-error mb-3">{accessRules.error ?? peopleError}</div>}

      <div className="card mb-3 no-print">
        <div className="card-pad flex items-center gap-3 wrap">
          <input
            className="input input-sm"
            style={{ maxWidth: 320 }}
            placeholder="Find a person or a document"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            data-field="user-master-find"
            aria-label="Find a person or a document"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={withViewOnly} onChange={(e) => setWithViewOnly(e.target.checked)} data-field="user-master-view-only" />
            Also the documents they may only open
          </label>
          <span className="flex gap-2" style={{ marginLeft: "auto" }}>
            <button className="btn btn-ghost btn-sm" data-action="open-all" onClick={() => setOpen(new Set(shown.map(({ line }) => lower(line.person.email))))}>
              Open all
            </button>
            <button className="btn btn-ghost btn-sm" data-action="close-all" onClick={() => setOpen(new Set())}>
              Close all
            </button>
          </span>
        </div>
      </div>

      {bosses.length > 0 && (
        <p className="text-sm text-muted mb-3">
          Super admin{bosses.length > 1 ? "s" : ""} ({bosses.map((b) => b.name).join(", ")}): every document, not listed below.
        </p>
      )}

      {loading ? (
        <div className="card">
          <div className="card-pad text-muted">Reading the accounts and who does what…</div>
        </div>
      ) : shown.length === 0 ? (
        <div className="card">
          <div className="card-pad text-muted">Nobody matches.</div>
        </div>
      ) : (
        shown.map(({ line, listed }) => {
          const key = lower(line.person.email);
          const isOpen = open.has(key) || (!!needle && listed.length > 0 && listed.length < line.documents.length);
          const viewOnly = line.documents.length - line.fills;
          return (
            <div className="card mb-2" key={key} data-person={key}>
              <button
                type="button"
                className="card-pad flex items-center gap-3 wrap"
                style={{ width: "100%", background: "none", border: 0, textAlign: "left", cursor: "pointer" }}
                onClick={() => toggle(key)}
                aria-expanded={isOpen}
                data-action="toggle-person"
              >
                {isOpen ? <FiChevronDown size={16} /> : <FiChevronRight size={16} />}
                <span>
                  <span className="font-semibold">{line.person.name}</span>
                  <span className="text-xs text-muted" style={{ marginLeft: 8 }}>
                    {line.person.email}
                  </span>
                  {line.person.departments.length > 0 && (
                    <span className="text-xs text-muted" style={{ marginLeft: 8 }}>
                      · {line.person.departments.join(", ")}
                    </span>
                  )}
                </span>
                <span className="text-sm" style={{ marginLeft: "auto" }} data-count="fills">
                  Fills <strong>{line.fills}</strong>
                  {viewOnly > 0 && <span className="text-muted"> · may open {viewOnly} more</span>}
                </span>
              </button>
              {isOpen && (
                <div className="table-wrap" style={{ borderTop: "1px solid var(--color-border)" }}>
                  {listed.length === 0 ? (
                    <div className="card-pad text-sm text-muted">
                      {withViewOnly ? "No document assigned." : "Fills no document."}
                      {!withViewOnly && viewOnly > 0 ? " Tick “Also the documents they may only open” to see the others." : ""}
                    </div>
                  ) : (
                    <table className="table" data-table="person-documents">
                      <thead>
                        <tr>
                          <th>Module</th>
                          <th>Sr. No.</th>
                          <th>Format No.</th>
                          <th>Document</th>
                          <th>Frequency</th>
                          <th>Their part</th>
                          <th className="no-print" />
                        </tr>
                      </thead>
                      <tbody>
                        {listed.map((d) => {
                          const def = defs.get(d.row.id);
                          return (
                            <tr key={d.row.id} data-document={d.row.id}>
                              <td className="text-sm">{moduleName(d.row.module)}</td>
                              <td className="text-sm">{d.row.srNo ?? "—"}</td>
                              <td className="text-sm" style={{ whiteSpace: "nowrap" }}>
                                {d.row.formatNo || "—"}
                              </td>
                              <td className="text-sm">{d.row.name}</td>
                              <td className="text-sm" style={{ whiteSpace: "nowrap" }}>
                                {d.row.frequency}
                              </td>
                              <td className="text-sm">{d.fills ? <strong>{part(d)}</strong> : part(d)}</td>
                              <td className="no-print">
                                <Link
                                  to={documentOpenRoute(def ?? { id: d.row.id, kind: "log-sheet" })}
                                  className="btn btn-secondary btn-sm"
                                  title={`Open ${d.row.formatNo || d.row.name}`}
                                >
                                  <FiExternalLink size={12} /> Open
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
