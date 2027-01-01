import React, { useEffect, useMemo, useState } from "react";
import {
  FiArrowRight,
  FiCheck,
  FiChevronDown,
  FiClipboard,
  FiFolder,
  FiPackage,
  FiSearch,
  FiSettings,
  FiShield,
  FiShoppingCart,
  FiTool,
  FiTrendingUp,
  FiUsers,
  FiX,
} from "react-icons/fi";
import { ApiError, usersApi, type DirectoryPerson } from "../../api/client";
import { useAppStore } from "../../store/AppStore";
import { useRouter } from "../../store/router";
import { useAuth, accessRulesVersion } from "../../store/AuthContext";
import { documentRepository } from "../../data/repositories/documentRepository";
import { documentLevel } from "../../engine/departmentScope";
import { documentOpenRoute } from "../../engine/documentRoutes";
import { docStatus, editFolders, folderProgress, STATUS_ORDER, type DocLine, type DocStatus, type EditFolder } from "../../engine/editFolders";
import { filterRange, thisMonthFilter } from "../../engine/scoreFilter";
import type { PersonScore } from "../../engine/performance";
import { departmentName, departmentOfDocument } from "../../data/seed/departments";
import { todayISO } from "../../utils/date";
import type { DocumentDefinition } from "../../types";
import { periodScorecards } from "./TeamScoreCard";

// MY DOCUMENTS, FOLDER BY MODULE (REQUIREMENTS §489; the owner, 1-Jan-2027: "every user whatever edit access they have
// that only document's will be show to him on his dashboard like folder wise each folder named as module like if user
// open qc module then user will click on him and whatever edit access he has that will list out to him"). One folder
// per module the person holds at least one document of at Edit — the same documents their score is drawn from (§487);
// a click opens the folder and lists those documents, each opening its records.
//
// THE FEEL (the owner, 1-Jan-2027: "ui is not good change ui and ux both like very smooth transitions and user fill
// happy"): each folder carries a ring of this month's records handed in, a mark when something is due today or was
// missed, and a stamp when everything is in. An open folder puts what needs the person now at the top, with Fill now.
// The top line says what is left for today and opens it in one click. The folder last opened stays open next visit.
// The figures are the person's own scorecard for this month (the same as My score), worked out after the dashboard
// draws. Motion is short and explains a change; none of it runs when the system asks for reduced motion.

const OPEN_KEY = "dcrs.myDocuments.open";

const ICONS: [RegExp, React.ComponentType<{ size?: number }>][] = [
  [/human|hr/i, FiUsers],
  [/quality|qc/i, FiClipboard],
  [/maint/i, FiTool],
  [/purchas/i, FiShoppingCart],
  [/store|stock/i, FiPackage],
  [/produc/i, FiSettings],
  [/system|compliance/i, FiShield],
  [/market|sales/i, FiTrendingUp],
];
const iconFor = (module: string) => ICONS.find(([re]) => re.test(module))?.[1] ?? FiFolder;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function statusWords(status: DocStatus, line: DocLine | undefined): string {
  switch (status) {
    case "today":
      return `${plural(line!.openToday, "record")} to hand in today`;
    case "missed":
      return `${plural(line!.overdue, "record")} not handed in`;
    case "done":
      return line!.due === 1 ? "Handed in" : `All ${line!.due} handed in`;
    case "later":
      return "Falls due later this month";
    default:
      return "Nothing due this month";
  }
}

/** The ring: this month's records handed in of those due. Full and green with a tick when all are in. */
function Ring({ progress, icon: Icon, ready }: { progress: { due: number; done: number }; icon: React.ComponentType<{ size?: number }>; ready: boolean }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const share = progress.due > 0 ? progress.done / progress.due : 0;
  const complete = progress.due > 0 && progress.done >= progress.due;
  return (
    <span className="ef-ring" data-complete={complete || undefined} aria-hidden="true">
      <svg viewBox="0 0 48 48" width="48" height="48">
        <circle className="ef-ring-track" cx="24" cy="24" r={r} />
        <circle className="ef-ring-fill" cx="24" cy="24" r={r} strokeDasharray={c} strokeDashoffset={ready ? c * (1 - share) : c} />
      </svg>
      <span className="ef-ring-icon">{complete ? <FiCheck size={18} /> : <Icon size={18} />}</span>
    </span>
  );
}

export function MyEditFolders(): React.ReactElement | null {
  const { version, mode } = useAppStore();
  const { user } = useAuth();
  const { navigate } = useRouter();
  const isDemo = mode === "demo";
  const today = todayISO();
  const rulesVersion = accessRulesVersion();

  const folders = useMemo(
    () =>
      editFolders(
        documentRepository.getAll(),
        (d) => documentLevel(d.id, d.formatNo),
        (d) => {
          const code = departmentOfDocument(d.id, d.formatNo);
          return code ? departmentName(code) : d.module;
        }
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, rulesVersion]
  );

  // This month's scorecard line for each document, the same figures My score shows.
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  const [me, setMe] = useState<PersonScore | null>(null);
  useEffect(() => {
    let alive = true;
    usersApi
      .directory()
      .then((res) => {
        if (!Array.isArray(res?.people)) throw new ApiError("no accounts", 0);
        if (alive) setPeople(res.people);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!people || !user) return;
    const list = people.some((p) => p.id === user.id) ? people : [...people, { id: user.id, name: user.name, role: user.role, departments: user.departments, email: user.email }];
    const id = window.setTimeout(() => {
      const cards = periodScorecards(list, filterRange(thisMonthFilter(today)), today, isDemo);
      setMe(cards.byPerson.find((p) => p.person.id === user.id) ?? null);
    }, 60);
    return () => window.clearTimeout(id);
  }, [people, user, today, isDemo, version]);
  const lines = useMemo(() => new Map((me?.documents ?? []).map((d) => [d.doc.id, d as DocLine])), [me]);
  const lineOf = (d: DocumentDefinition) => lines.get(d.id);
  const ready = me !== null;

  const progress = useMemo(() => new Map(folders.map((f) => [f.module, folderProgress(f.documents, lineOf)])), [folders, lines]); // eslint-disable-line react-hooks/exhaustive-deps
  const todayDocs = [...progress.values()].reduce((n, p) => n + p.today, 0);

  // The folder last opened stays open next visit.
  const [open, setOpenState] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(OPEN_KEY);
    } catch {
      return null;
    }
  });
  const setOpen = (m: string | null) => {
    setOpenState(m);
    try {
      if (m) window.localStorage.setItem(OPEN_KEY, m);
      else window.localStorage.removeItem(OPEN_KEY);
    } catch {
      /* private mode: remembered for this visit only */
    }
  };
  const [show, setShow] = useState<"all" | "todo" | "done">("all");
  const [query, setQuery] = useState("");
  const [showRest, setShowRest] = useState(false);

  const total = folders.reduce((n, f) => n + f.documents.length, 0);
  const shown: EditFolder | null = folders.find((f) => f.module === open) ?? null;

  const openToday = () => {
    const best = folders.reduce<EditFolder | null>((a, f) => ((progress.get(f.module)?.today ?? 0) > (a ? progress.get(a.module)?.today ?? 0 : 0) ? f : a), null);
    if (best) {
      setOpen(best.module);
      setShow("todo");
      setQuery("");
    }
  };

  const q = query.trim().toLowerCase();
  const rows: { doc: DocumentDefinition; module: string }[] = q
    ? folders.flatMap((f) => f.documents.filter((d) => `${d.formatNo} ${d.name}`.toLowerCase().includes(q)).map((doc) => ({ doc, module: f.module })))
    : shown
      ? shown.documents
          .filter((d) => {
            const s = docStatus(lineOf(d));
            return show === "all" ? true : show === "todo" ? s === "today" || s === "missed" : s === "done";
          })
          .map((doc) => ({ doc, module: shown.module }))
      : [];
  rows.sort((a, b) => STATUS_ORDER[docStatus(lineOf(a.doc))] - STATUS_ORDER[docStatus(lineOf(b.doc))]);
  // In a whole folder, documents with nothing due this month wait behind one line, so the list starts with real work.
  const splitRest = !q && show === "all" && ready;
  const main = splitRest ? rows.filter((r) => docStatus(lineOf(r.doc)) !== "none") : rows;
  const rest = splitRest ? rows.filter((r) => docStatus(lineOf(r.doc)) === "none") : [];
  const listed = rest.length && (showRest || main.length === 0) ? [...main, ...rest] : main;
  const panelOpen = !!q || !!shown;
  const shownProgress = shown ? progress.get(shown.module) : undefined;

  if (total === 0) {
    return (
      <section className="card mb-6 ef" data-section="my-edit-folders">
        <div className="ef-head">
          <div>
            <h2 className="text-lg">My documents</h2>
            <p className="ef-sub" data-section="my-edit-folders-empty">
              You have Edit access on no document yet. The super admin gives it on Users &amp; Access.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="card mb-6 ef" data-section="my-edit-folders">
      <div className="ef-head">
        <div>
          <h2 className="text-lg">My documents</h2>
          <p className="ef-sub">
            {plural(total, "document")} you can edit, in {plural(folders.length, "module")}
          </p>
        </div>
        {ready &&
          (todayDocs > 0 ? (
            <button type="button" className="ef-today" data-state="due" data-action="show-today" onClick={openToday}>
              <span className="ef-today-count">{todayDocs}</span>
              <span>{todayDocs === 1 ? "document needs a record today" : "documents need a record today"}</span>
              <FiArrowRight size={16} />
            </button>
          ) : (
            <span className="ef-today" data-state="clear">
              <FiCheck size={16} />
              <span>Everything due today is in</span>
            </span>
          ))}
      </div>

      <label className="ef-search">
        <FiSearch size={16} aria-hidden="true" />
        <input type="search" placeholder="Find a document" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a document" data-field="my-documents-search" />
        {query && (
          <button type="button" className="ef-search-clear" aria-label="Clear" onClick={() => setQuery("")}>
            <FiX size={14} />
          </button>
        )}
      </label>

      <div className="ef-grid" role="list">
        {folders.map((f, i) => {
          const p = progress.get(f.module)!;
          const isOpen = f.module === open && !q;
          const complete = p.due > 0 && p.done >= p.due && p.today === 0;
          return (
            <button
              key={f.module}
              type="button"
              role="listitem"
              className="ef-folder"
              style={{ "--i": i } as React.CSSProperties}
              data-module={f.module}
              data-open={isOpen || undefined}
              aria-expanded={isOpen}
              onClick={() => {
                setQuery("");
                setShow("all");
                setShowRest(false);
                setOpen(isOpen ? null : f.module);
              }}
            >
              <Ring progress={p} icon={iconFor(f.module)} ready={ready} />
              <span className="ef-folder-text">
                <span className="ef-folder-name">{f.module}</span>
                <span className="ef-folder-meta">
                  {plural(f.documents.length, "document")}
                  {ready && p.due > 0 && (
                    <>
                      {" · "}
                      <span className="tabular">
                        {p.done}/{p.due}
                      </span>{" "}
                      in
                    </>
                  )}
                </span>
                {ready && (
                  <span className="ef-chips">
                    {p.today > 0 && <span className="ef-chip" data-kind="today">{p.today} today</span>}
                    {p.missed > 0 && <span className="ef-chip" data-kind="missed">{p.missed} missed</span>}
                    {complete && <span className="ef-chip" data-kind="done">All in</span>}
                  </span>
                )}
              </span>
              <FiChevronDown size={16} className="ef-chevron" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="ef-panel" data-open={panelOpen || undefined} data-section="my-edit-folder-list" data-open-module={q ? undefined : shown?.module}>
        <div className="ef-panel-inner">
          <div className="ef-panel-body" key={q ? "search" : `${shown?.module}-${show}`}>
            <div className="ef-panel-head">
              <h3 className="ef-panel-title">
                {q ? (
                  <>
                    {plural(rows.length, "match")} for “{query.trim()}”
                  </>
                ) : (
                  shown?.module
                )}
              </h3>
              {!q && shownProgress && (
                <div className="ef-panel-tools">
                  {ready && shownProgress.due > 0 && (
                    <span className="ef-panel-progress">
                      <span className="ef-bar" aria-hidden="true" data-complete={shownProgress.done >= shownProgress.due || undefined}>
                        <span style={{ transform: `scaleX(${shownProgress.done / shownProgress.due})` }} />
                      </span>
                      {shownProgress.done} of {plural(shownProgress.due, "record")} in this month
                    </span>
                  )}
                  <span className="ef-tabs" role="tablist">
                    {(["all", "todo", "done"] as const).map((k) => (
                      <button key={k} type="button" role="tab" aria-selected={show === k} className="ef-tab" data-show={k} onClick={() => setShow(k)}>
                        {k === "all" ? "All" : k === "todo" ? "To do" : "Done"}
                      </button>
                    ))}
                  </span>
                </div>
              )}
            </div>
            {rows.length === 0 ? (
              <p className="ef-empty">{q ? "No document of yours matches." : show === "todo" ? "Nothing left to do here. Well kept." : "Nothing handed in yet this month."}</p>
            ) : (
              <>
              <ul className="ef-list">
                {listed.map(({ doc, module }, i) => {
                  const line = lineOf(doc);
                  const status = ready ? docStatus(line) : "none";
                  return (
                    <li key={doc.id} style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
                      <button type="button" className="ef-row" data-document={doc.id} data-status={ready ? status : undefined} data-action="open-document" onClick={() => navigate(documentOpenRoute(doc))}>
                        <span className="ef-dot" aria-hidden="true" />
                        <span className="ef-no tabular">{doc.formatNo}</span>
                        <span className="ef-name">
                          <span className="ef-name-text">{doc.name}</span>
                          <span className="ef-row-meta">
                            <span className="ef-no-inline">{doc.formatNo} · </span>
                            {q && <>{module} · </>}
                            {ready ? statusWords(status, line) : " "}
                          </span>
                        </span>
                        <span className="ef-go" data-kind={status === "today" || status === "missed" ? "fill" : "open"}>
                          {status === "today" || status === "missed" ? "Fill now" : "Open"}
                          <FiArrowRight size={14} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {rest.length > 0 && main.length > 0 && (
                <button type="button" className="ef-more" aria-expanded={showRest} data-action="show-rest" onClick={() => setShowRest(!showRest)}>
                  {showRest ? "Hide" : "Show"} {plural(rest.length, "document")} with nothing due this month
                  <FiChevronDown size={14} />
                </button>
              )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
