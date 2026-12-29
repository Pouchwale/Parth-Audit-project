import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiAlertTriangle, FiDownload, FiPrinter, FiRefreshCw } from "react-icons/fi";
import { api, ApiError, escalationsApi, ESCALATIONS_CHANGED, usersApi, type DirectoryPerson, type Escalation, type WeeklyDigest } from "../api/client";
import { APPROVED, countOf, FILLED_IN, SUBMITTED, type ActivityTally } from "../engine/activityWork";
import { useAppStore } from "../store/AppStore";
import { useAuth } from "../store/AuthContext";
import { useRouter } from "../store/router";
import { documentRepository } from "../data/repositories/documentRepository";
import { masterRepository } from "../data/repositories/masterRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { settingsRepository } from "../data/repositories/settingsRepository";
import { COMPANY } from "../data/seed/masterData";
import { departmentName } from "../data/seed/departments";
import { departmentScope, departmentScopeLabel, seesEveryDepartment } from "../engine/departmentScope";
import { documentOpenRoute } from "../engine/documentRoutes";
import { PersonDocumentsDialog } from "../components/common/PersonDocumentsDialog";
import {
  AS_REQUIRED_DAYS,
  PERIODS,
  closedDays,
  decisionText,
  documentGroups,
  escalationLine,
  formatMinus,
  grade,
  minusScore,
  outsideView,
  periodFor,
  scoreOf,
  scorecards,
  type Decision,
  type DocumentScore,
  type PeriodKey,
  type PersonScore,
  type ScoreLine,
} from "../engine/performance";
import { documentTextIn } from "../i18n/documentText";
import { tr, useT, type Language, type StringKey, type Vars } from "../i18n";
import { downloadCSV, toCSV } from "../utils/csv";
import { formatDisplayDate, todayISO } from "../utils/date";
import { printDocument } from "../utils/print";
import { useProgressiveCount } from "../utils/useProgressive";
import type { DocumentDefinition } from "../types";

// PERFORMANCE SCORECARD — /performance (REQUIREMENTS §64).
//
// "make separate dashboard which give score to Kapila, HR's and module wise who
// is responsible for their document and decision will be taken on basis of what
// assigned task is done on time or not."
//
// A dashboard of its own: a card for each person with the score, the grade and
// the decision in a plain sentence, then the same figures by department, by
// module and by document, worst first, for the period chosen. The arithmetic
// is engine/performance.ts and the rule it follows is printed at the top of the
// scorecard, because people are judged by it.
//
// Demo Mode scores the demo records and Live the live ones, like every other
// page. An account kept to departments sees its own department only: the
// repositories hand it that department's documents and records, and the server
// hands it that department's accounts (GET /api/users/directory). The accounts
// are the one thing here that comes from the server — when they cannot be read
// the people's cards say why and everything else still stands.
//
// The scorecard only reads. The records it scores are made where they always
// were — the top bar's reminders keep the Live shells coming, the Dashboard and
// the Demo Mode page make the demo year — so opening it can never change what
// anybody is judged on.

const isPeriodKey = (v: string): v is PeriodKey => PERIODS.some((p) => p.key === v);

/** A format number is shown as written, the name in the chosen language (REQUIREMENTS §58). */
function DocumentName({ doc, lang }: { doc: DocumentDefinition; lang: Language }) {
  const numbered = !doc.formatNo.toUpperCase().startsWith("TO BE");
  return (
    <>
      {numbered && (
        <>
          <span className="notranslate" translate="no">
            {doc.formatNo}
          </span>{" "}
          -{" "}
        </>
      )}
      {documentTextIn(doc.name, lang)}
    </>
  );
}

function DecisionLine({ decision }: { decision: Decision }) {
  if (!decision.named) return <>{decision.summary}.</>;
  return (
    <>
      {decision.summary}; {decision.lead}{" "}
      <span className="notranslate" translate="no">
        {decision.named}
      </span>
      .
    </>
  );
}

function GradeBadge({ line }: { line: ScoreLine }) {
  return (
    <span className="score-grade" data-grade={line.grade.key}>
      <span aria-hidden="true">{line.grade.emoji}</span> {line.grade.label}
    </span>
  );
}

/**
 * THE MINUS SCORE AS A FIGURE (REQUIREMENTS §92): "0%", or "−20%" with a true
 * minus sign, kept out of translation. The plain number is on the element that
 * holds it (data-minus), so a reader never has to parse the sign.
 */
function MinusFigure({ minus, className = "", field }: { minus: number; className?: string; field?: string }) {
  return (
    <span className={`notranslate ${className}`.trim()} translate="no" data-field={field} data-minus={field ? minus : undefined}>
      {formatMinus(minus)}
    </span>
  );
}

/**
 * THE MINUS SCORE'S WORDS (REQUIREMENTS §92), in the language chosen. With
 * ગુજરાતી chosen the screens are written in English for Google Translate, and
 * Google made "takes 10 off" into "10 runs" (a cricket score) and "each takes a
 * 10 discount" (the review of 8-Oct-2026). So these words are never handed to
 * Google: with Gujarati chosen they are the reviewed Gujarati of
 * i18n/strings.score.ts, on an element marked translate="no" (`hold`), whether
 * Google is translating the page or could not be reached. In English nothing
 * changes.
 */
function useMinusWords() {
  const { lang } = useAppStore();
  return useMemo(() => {
    const kept = lang !== "en";
    return {
      say: (key: StringKey, vars?: Vars) => tr(lang, key, vars),
      hold: (className: string) => (kept ? { className: `${className} notranslate`, translate: "no" as const } : { className }),
    };
  }, [lang]);
}

/** The figures every table shares, each cell named so a reader — or a test — never has to count columns. */
function ScoreCells({ line }: { line: ScoreLine }) {
  return (
    <>
      <td className="score-num" data-col="due">
        {line.due}
      </td>
      <td className="score-num" data-col="onTime">
        {line.onTime}
      </td>
      <td className={`score-num ${line.late ? "text-warning" : ""}`} data-col="late">
        {line.late}
      </td>
      <td className={`score-num ${line.overdue ? "text-danger font-semibold" : ""}`} data-col="overdue">
        {line.overdue}
      </td>
      <td className="score-num text-muted" data-col="pending">
        {line.pending}
      </td>
      {/* THE SCORE IS THE MINUS SCORE (the owner, 13-Oct-2026): the figure out of 100 is shown nowhere. */}
      <td className={`score-num font-bold ${line.minus < 0 ? "text-danger" : ""}`} data-col="minus" data-minus={line.minus} data-open-today={line.openToday}>
        <MinusFigure minus={line.minus} />
      </td>
      <td data-col="grade">
        <GradeBadge line={line} />
      </td>
    </>
  );
}

function ScoreHeadings({ first }: { first: string }) {
  const minus = useMinusWords();
  return (
    <thead>
      <tr>
        <th>{first}</th>
        <th className="score-num">Records due</th>
        <th className="score-num">On time</th>
        <th className="score-num">Late</th>
        <th className="score-num">Never done</th>
        <th className="score-num">Not due yet</th>
        {/* It may wrap on paper (styles.css): the printout is fitted to the narrowest the tables can be. */}
        <th {...minus.hold("score-num score-minus-head")}>{minus.say("perf.minus.label")}</th>
        <th>Grade</th>
      </tr>
    </thead>
  );
}

const NothingHere = ({ children }: { children: React.ReactNode }) => (
  <tr>
    <td colSpan={9} className="text-muted text-center" style={{ padding: 18 }}>
      {children}
    </td>
  </tr>
);

// ESCALATED TO THE SUPER ADMIN (REQUIREMENTS §75). The server raises a person
// who handed three or more records in late in 30 days, or a department (or its
// one account) with two or more never done (backend/escalation.ts, on the same
// rule as this page — engine/latenessCore.ts). The super admin sees it here
// beside the person or department it names, for the 30 days it covers; the
// words on hover are the escalation's own. "Seen" once acknowledged in the bell.
function EscalatedBadge({ list }: { list: Escalation[] }) {
  const latest = list[0];
  const open = list.some((e) => !e.acknowledgedAt);
  return (
    <span
      className="badge badge-Overdue"
      data-escalated="true"
      data-open={open ? "yes" : "no"}
      title={`Escalated to the super admin (${latest.period}): ${escalationLine(latest)}${open ? "" : " — acknowledged"}`}
    >
      <FiAlertTriangle size={11} /> Escalated{open ? "" : " · seen"}
    </span>
  );
}

// THE WEEK BEFORE, FOR THE SUPER ADMIN (REQUIREMENTS §75): the server writes it
// on the first working day of each week (backend/escalation.ts runWeeklyDigest)
// — records due, on time, late and never done by department, CAPA open and past
// target, the escalations raised and the documents most behind — and it is
// shown here, above the scorecard it summarises. Read once when the page opens.
function WeeklyDigestCard({ digest, lang, onOpen }: { digest: WeeklyDigest; lang: Language; onOpen: (doc: DocumentDefinition) => void }) {
  const b = digest.body;
  const t = b.totals;
  const capa = b.capa;
  const departments = b.departments.filter((d) => d.due > 0 || d.pending > 0);
  return (
    <div className="card mb-6 no-print" data-section="weekly-digest" data-period={digest.period}>
      <div className="card-header">
        <h3 className="text-lg">Last week at a glance</h3>
        <span className="text-muted text-sm notranslate" translate="no">
          {b.period} · {formatDisplayDate(b.from)} to {formatDisplayDate(b.to)}
        </span>
      </div>
      <div className="card-pad" style={{ paddingTop: 0 }}>
        <p className="text-sm mb-3" data-field="digest-summary">
          {t.due} record{t.due === 1 ? " was" : "s were"} due: {t.onTime} on time, {t.late} late, {t.neverDone} never done
          {t.due > 0 ? ` — a score of ${formatMinus(minusScore(t.neverDone, t.due))}` : ""}. CAPA: {capa.internalOpen} finding{capa.internalOpen === 1 ? "" : "s"} open, {capa.internalOverdue} past target
          {capa.externalOpen + capa.externalAwaiting > 0 ? `; ${capa.externalOpen} customer complaint${capa.externalOpen === 1 ? "" : "s"} being worked on, ${capa.externalAwaiting} waiting for approval` : ""}.{" "}
          {b.escalations.raised > 0
            ? `${b.escalations.raised} escalation${b.escalations.raised === 1 ? "" : "s"} raised that week${b.escalations.open > 0 ? `, ${b.escalations.open} not yet acknowledged` : ""}.`
            : "No escalation that week."}
        </p>
        {departments.length > 0 && (
          <div className="doc-table mb-3" style={{ border: "none" }}>
            <table className="compact" data-table="digest-departments">
              <thead>
                <tr>
                  <th>Department</th>
                  <th className="score-num">Due</th>
                  <th className="score-num">On time</th>
                  <th className="score-num">Late</th>
                  <th className="score-num">Never done</th>
                  <th className="score-num">Score</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((d) => (
                  <tr key={d.code || "none"} data-row={d.code || "none"}>
                    <td className="text-sm">{d.code ? departmentName(d.code) : d.name}</td>
                    <td className="score-num" data-col="due">
                      {d.due}
                    </td>
                    <td className="score-num" data-col="onTime">
                      {d.onTime}
                    </td>
                    <td className={`score-num ${d.late ? "text-warning" : ""}`} data-col="late">
                      {d.late}
                    </td>
                    <td className={`score-num ${d.neverDone ? "text-danger font-semibold" : ""}`} data-col="neverDone">
                      {d.neverDone}
                    </td>
                    <td className="score-num font-bold notranslate" translate="no" data-col="score" data-minus={d.due > 0 ? minusScore(d.neverDone, d.due) : undefined}>
                      {d.due > 0 ? formatMinus(minusScore(d.neverDone, d.due)) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {b.worstDocuments.length > 0 && (
          <div className="text-sm mb-2" data-field="digest-worst">
            <span className="text-xs uppercase text-muted">Most behind: </span>
            {b.worstDocuments.map((w, i) => {
              const doc = documentRepository.getById(w.documentId);
              const figures = [w.late ? `${w.late} late` : "", w.neverDone ? `${w.neverDone} never done` : ""].filter(Boolean).join(", ");
              return (
                <React.Fragment key={w.documentId}>
                  {i > 0 && "; "}
                  {doc ? (
                    <button type="button" className="score-open" data-action="open-digest-document" data-document={w.documentId} onClick={() => onOpen(doc)}>
                      <DocumentName doc={doc} lang={lang} />
                    </button>
                  ) : (
                    <span className="notranslate" translate="no">
                      {w.what}
                    </span>
                  )}{" "}
                  ({figures})
                </React.Fragment>
              );
            })}
          </div>
        )}
        <p className="text-xs text-faint">
          Worked out by the server on{" "}
          <span className="notranslate" translate="no">
            {formatDisplayDate(b.judgedOn)}
          </span>{" "}
          from the records, by the same rule as the scorecard below — made on the first working day of each week.
        </p>
      </div>
    </div>
  );
}

export function PersonCard({
  p,
  lang,
  scope,
  onOpen,
  escalated,
  onDetails,
}: {
  p: PersonScore;
  lang: Language;
  scope: string[] | null;
  onOpen: (doc: DocumentDefinition) => void;
  escalated?: Escalation[];
  /** §464: the person's documents — given, filled, not filled — in a pop-up. */
  onDetails?: (p: PersonScore) => void;
}) {
  const minus = useMinusWords();
  const unseen = outsideView(p, scope);
  const groups = p.answers ? documentGroups(p.documents) : null;
  return (
    <div
      className="score-card"
      data-person={p.person.name}
      data-scored={p.answers ? "yes" : "no"}
      data-grade={p.answers ? p.grade.key : "not-scored"}
      data-escalated={escalated?.length ? "true" : undefined}
    >
      <div className="score-card-head">
        <div style={{ minWidth: 0 }}>
          <div className="flex items-center gap-2 wrap">
            <div className="score-card-name notranslate" translate="no">
              {p.person.name}
            </div>
            {escalated && escalated.length > 0 && <EscalatedBadge list={escalated} />}
          </div>
          <div className="text-xs text-muted">{p.answers ? p.departments.map(departmentName).join(" · ") : p.person.role === "admin" ? "Administrator — every department" : "Every department"}</div>
        </div>
        {p.answers && <GradeBadge line={p} />}
      </div>

      {p.answers ? (
        <>
          {/* THE SCORE IS THE MINUS SCORE (REQUIREMENTS §92, the owner, 13-Oct-2026): the share of the records due never done,
              "−20" or "0", the only figure on the card; the score out of 100 is shown nowhere. */}
          <div className="score-card-figure" data-tone={p.minus < 0 ? "minus" : "zero"}>
            {onDetails ? (
              <button type="button" className="score-figure-open" title="See the documents: filled and not filled" data-action="open-person-documents-figure" onClick={() => onDetails(p)}>
                <MinusFigure minus={p.minus} className={`score-big score-minus-figure ${p.minus < 0 ? "text-danger" : ""}`} field="person-score" />
              </button>
            ) : (
              <MinusFigure minus={p.minus} className={`score-big score-minus-figure ${p.minus < 0 ? "text-danger" : ""}`} field="person-score" />
            )}
          </div>
          <div className="score-minus" data-field="person-minus" data-minus={p.minus} data-open-today={p.openToday} data-tone={p.minus < 0 ? "minus" : "zero"}>
            <span {...minus.hold("score-minus-label")}>
              <strong>{minus.say("perf.minus.label")}</strong>{" "}
              {p.overdue === 0
                ? minus.say("perf.minus.none")
                : minus.say(p.overdue === 1 ? "perf.minus.missedOne" : "perf.minus.missed", { n: p.overdue, done: p.due - p.overdue, due: p.due })}
            </span>
          </div>
          {p.openToday > 0 && (
            <p {...minus.hold("score-open-today")} data-field="person-open-today" data-open-today={p.openToday}>
              {p.openToday === 1 ? minus.say("perf.minus.openToday.one") : minus.say("perf.minus.openToday.many", { n: p.openToday })}
            </p>
          )}
          <div className="score-counts">
            <span data-count="onTime">
              <strong>{p.onTime}</strong> on time
            </span>
            <span data-count="late">
              <strong>{p.late}</strong> late
            </span>
            <span data-count="overdue">
              <strong>{p.overdue}</strong> never done
            </span>
            {p.pending > 0 && (
              <span data-count="pending" className="text-muted">
                <strong>{p.pending}</strong> not due yet
              </span>
            )}
          </div>
        </>
      ) : (
        <div className="score-card-figure">
          <span className="score-unscored" data-field="person-unscored">
            No score
          </span>
        </div>
      )}

      <p className="score-decision" data-section="person-decision">
        <DecisionLine decision={p.decision} />
      </p>

      {onDetails && groups && (
        <button type="button" className="btn btn-secondary btn-sm score-docs-button no-print" data-action="open-person-documents" onClick={() => onDetails(p)}>
          See documents: <span className="text-danger">{groups.notFilled.length} not filled</span> · <span className="text-success">{groups.filled.length} filled</span> · {groups.nothingDue.length} nothing due
        </button>
      )}

      {p.shared.length > 0 && (
        <p className="text-xs text-faint mt-2">Shares documents of {p.shared.map(departmentName).join(" and ")} with somebody else who answers for them: a record counts for whoever handed it in.</p>
      )}

      {unseen.length > 0 && (
        <p className="text-xs text-warning mt-2" data-section="person-partial">
          Also answers for {unseen.map(departmentName).join(" and ")}, outside your departments: those records are not in this score.
        </p>
      )}

      {p.answers && p.due > 0 && (
        <div className="score-worst" data-section="person-worst">
          <div className="text-xs uppercase text-muted mb-1">Most behind</div>
          {p.worst.length === 0 ? (
            <div className="text-sm text-muted">Nothing late and nothing missed.</div>
          ) : (
            p.worst.map((w) => (
              <button key={w.doc.id} type="button" className="score-open score-worst-line" data-action="open-worst-document" data-document={w.doc.id} onClick={() => onOpen(w.doc)}>
                <span className="score-worst-name">
                  <DocumentName doc={w.doc} lang={lang} />
                </span>
                <span className="score-worst-figures">
                  {w.overdue > 0 && <span className="text-danger">{w.overdue} never done</span>}
                  {w.late > 0 && <span className="text-warning">{w.late} late</span>}
                  <strong className="notranslate" translate="no" data-minus={w.minus}>
                    {formatMinus(w.minus)}
                  </strong>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function DocumentsTable({ rows, lang, onOpen }: { rows: DocumentScore[]; lang: Language; onOpen: (doc: DocumentDefinition) => void }) {
  // Seventy formats and more: the first lines at once, the rest a batch at a time (REQUIREMENTS §56).
  const shown = useProgressiveCount(rows.length, 40, 60);
  return (
    <div className="doc-table" style={{ border: "none" }}>
      <table className="compact" data-table="performance-documents">
        <ScoreHeadings first="Document" />
        <tbody>
          {rows.length === 0 && <NothingHere>No documents to score.</NothingHere>}
          {rows.slice(0, shown).map((row) => (
            <tr key={row.doc.id} className="card-clickable" data-document={row.doc.id} data-grade={row.grade.key} onClick={() => onOpen(row.doc)}>
              <td>
                {/* The name is the control a keyboard reaches; the whole line takes the click. */}
                <button type="button" className="score-open font-semibold text-sm" data-action="open-scored-document">
                  <DocumentName doc={row.doc} lang={lang} />
                </button>
                <div className="text-xs text-faint">
                  {row.department ? departmentName(row.department) : "No department assigned"} · {row.doc.frequency}
                </div>
              </td>
              <ScoreCells line={row} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PerformancePage() {
  const { mode, version, lang } = useAppStore();
  const { navigate } = useRouter();
  const { user } = useAuth();
  const t = useT();
  const minus = useMinusWords();
  const isDemo = mode === "demo";
  const today = todayISO();
  const [periodKey, setPeriodKey] = useState<PeriodKey>("this-month");
  const scorecardRef = useRef<HTMLDivElement>(null);
  // §464: whose documents are shown in the pop-up, by account id (so a new period shows that period's).
  const [detailsOf, setDetailsOf] = useState<string | null>(null);

  // THE ACCOUNTS, from the server. null while they are being read.
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  // WHAT THE LOG SAYS EACH PERSON ACTUALLY DID over the same period
  // (REQUIREMENTS §73). "according to that logs also score will decide": the
  // score here is worked out from the RECORDS — what fell due and what was
  // submitted on time (§64) — and this is the other half of the same question,
  // who did the work, counted from the activity log in PostgreSQL. Shown side
  // by side because a plant needs both: a department can be perfectly up to
  // date because one person did all of it, and the score alone never says so.
  const [activity, setActivity] = useState<Record<string, ActivityTally> | null>(null);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const readDirectory = useCallback(() => {
    setDirectoryError(null);
    usersApi
      .directory()
      .then((res) => {
        // A server from before this page answers with something else: that is "cannot be read", not an empty plant.
        if (!Array.isArray(res?.people)) throw new ApiError("the server did not send the accounts", 0);
        setPeople(res.people);
      })
      .catch((e) => {
        setPeople(null);
        setDirectoryError(e instanceof ApiError ? e.message : "the server could not be reached");
      });
  }, []);
  useEffect(readDirectory, [readDirectory]);

  // Live records from before the system went live are the generator's leftovers,
  // not work (engine/backlogCleanup.ts) — and the rule on the page says from when.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const countedFrom = useMemo(() => (isDemo ? null : settingsRepository.get().liveStartDate), [isDemo, version]);

  // Worked out once per change — a year of records is one pass (engine/performance.ts).
  const cards = useMemo(() => {
    const period = periodFor(periodKey, today);
    return scorecards(recordRepository.query({ isDemo, fromDate: period.from, toDate: period.to }), documentRepository.getAll(), people ?? [], periodKey, today, {
      isClosedDay: closedDays(masterRepository.get()),
      countedFrom,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, version, periodKey, today, people, countedFrom]);

  // Asked of the server once per period, never while drawing (§65). An EXTRA:
  // the scorecard stands on its own if the log cannot be read, and then the
  // panel simply does not appear.
  useEffect(() => {
    let alive = true;
    const period = periodFor(periodKey, today);
    api
      .get<{ people: ActivityTally[] }>(`/activity/summary?from=${period.from}&to=${period.to}`)
      .then((res) => {
        if (!alive) return;
        const byId: Record<string, ActivityTally> = {};
        for (const t of res.people ?? []) if (t.userId) byId[t.userId] = t;
        setActivity(byId);
      })
      .catch(() => {
        if (alive) setActivity(null);
      });
    return () => {
      alive = false;
    };
  }, [periodKey, today]);

  // THE SUPER ADMIN'S ESCALATIONS AND LAST WEEK'S DIGEST (REQUIREMENTS §75),
  // from the server — asked once when the page opens (and the escalations again
  // when one is acknowledged in the bell), never while drawing. Anybody else is
  // never handed them, so never asks. An extra: without them the page is as it was.
  const isAdmin = user?.role === "admin";
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [digest, setDigest] = useState<WeeklyDigest | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    const readEscalations = () => {
      escalationsApi
        .recent()
        .then((res) => {
          if (alive) setEscalations(Array.isArray(res?.escalations) ? res.escalations : []);
        })
        .catch(() => undefined);
    };
    readEscalations();
    escalationsApi
      .latestDigest()
      .then((res) => {
        if (alive) setDigest(res?.digest ?? null);
      })
      .catch(() => undefined);
    window.addEventListener(ESCALATIONS_CHANGED, readEscalations);
    return () => {
      alive = false;
      window.removeEventListener(ESCALATIONS_CHANGED, readEscalations);
    };
  }, [isAdmin]);
  // By whom they name: an account's id, or "dept:HR" — newest first, as the server sends them.
  const escalatedBy = useMemo(() => {
    const by = new Map<string, Escalation[]>();
    for (const e of escalations) {
      const list = by.get(e.subjectKey);
      if (list) list.push(e);
      else by.set(e.subjectKey, [e]);
    }
    return by;
  }, [escalations]);

  // Every document is in exactly one department, so the departments add up to the plant.
  const overall = useMemo(() => {
    const sum = { onTime: 0, late: 0, overdue: 0, pending: 0, openToday: 0 };
    for (const d of cards.byDepartment) {
      sum.onTime += d.onTime;
      sum.late += d.late;
      sum.overdue += d.overdue;
      sum.pending += d.pending;
      sum.openToday += d.openToday;
    }
    const score = scoreOf(sum.onTime, sum.late, sum.overdue);
    // The plant's minus score from its own counts: percentages are never added up.
    const due = sum.onTime + sum.late + sum.overdue;
    return { ...sum, due, score, grade: grade(score), minus: minusScore(sum.overdue, due) };
  }, [cards]);

  const open = useCallback((doc: DocumentDefinition) => navigate(documentOpenRoute(doc)), [navigate]);
  const range = `${formatDisplayDate(cards.period.from)} to ${formatDisplayDate(cards.period.to)}`;
  const periodLabel = PERIODS.find((p) => p.key === periodKey)?.label ?? "";

  const scope = departmentScope();

  const exportCSV = () => {
    // The score column is the minus score as a plain number (-20; the owner, 13-Oct-2026), then what is still open today (column 10), the grade and the decision.
    const figures = (l: ScoreLine, note = "") => [l.due, l.onTime, l.late, l.overdue, l.pending, l.score === null ? "" : l.minus, l.openToday, l.grade.label, decisionText(l.decision) + note];
    // The same warning the card carries, for a person scored here on part of their work.
    const partly = (p: PersonScore) => {
      const unseen = outsideView(p, scope);
      return unseen.length ? ` Not counted here: ${unseen.map(departmentName).join(" and ")}, outside the departments of whoever exported this.` : "";
    };
    const rows: (string | number)[][] = [
      ...cards.byPerson.map((p) => ["Person", p.person.name, p.answers ? p.departments.join(" ") : "Every department — not scored", ...(p.answers ? figures(p, partly(p)) : ["", "", "", "", "", "", "", "No score", decisionText(p.decision)])]),
      ...cards.byDepartment.map((d) => ["Department", d.name, d.code, ...figures(d)]),
      ...cards.byModule.map((m) => ["Module", m.module, "", ...figures(m)]),
      ...cards.byDocument.map((d) => ["Document", `${d.doc.formatNo.toUpperCase().startsWith("TO BE") ? "" : `${d.doc.formatNo} `}${d.doc.name}`, d.department, ...figures(d)]),
    ];
    downloadCSV(
      `performance-scorecard-${cards.period.from}-to-${cards.period.to}${isDemo ? "-demo" : ""}.csv`,
      toCSV(["Scored", "Name", "Department", "Records due", "On time", "Late", "Never done", "Not due yet", "Score", "Still open today", "Grade", "Decision"], rows)
    );
  };

  return (
    <div data-page="performance" className={isDemo ? "demo-watermark" : ""}>
      <div className="flex items-center justify-between mb-1 wrap gap-3">
        <h1 className="text-2xl">Performance Scorecard</h1>
        <div className="flex gap-2 wrap items-center no-print">
          <select
            className="input input-sm"
            style={{ width: 170 }}
            value={periodKey}
            onChange={(e) => isPeriodKey(e.target.value) && setPeriodKey(e.target.value)}
            data-field="performance-period"
            aria-label="Period"
          >
            {PERIODS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
          <button className="btn btn-secondary btn-sm" onClick={exportCSV} data-action="performance-export">
            <FiDownload size={13} /> Export CSV
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => printDocument(scorecardRef.current)} data-action="performance-print">
            <FiPrinter size={13} /> Print
          </button>
        </div>
      </div>
      <p className="text-muted mb-4">
        Who did their documents on time, who was late, and what was never done — for each person, department, module and document.
        {!seesEveryDepartment() && <span data-section="performance-scope"> You are seeing {departmentScopeLabel()} only.</span>}
      </p>

      {digest && <WeeklyDigestCard digest={digest} lang={lang} onOpen={open} />}

      {/* The scorecard is what prints (utils/print.ts) — not the period picker and the buttons above it. A printable
          pane of the screen, not a paper form (data-print-doc="ui", REQUIREMENTS §90): on screen it is the theme's. */}
      <div data-print-doc="ui" data-section="performance-scorecard" ref={scorecardRef}>
        <div className="doc-header print-only mb-4">
          <div className="company-name notranslate" translate="no">
            {COMPANY.name}
          </div>
          <div className="doc-title">
            PERFORMANCE SCORECARD —{" "}
            <span className="notranslate" translate="no">
              {range}
            </span>
          </div>
        </div>

        <div className="score-rule mb-4" data-section="performance-rule">
          <strong>How a score is worked out.</strong> The score is always a minus figure — how much of what fell due was never done: 10 due and 8 done is
          −20 and nothing missed is 0, never a percentage done. Every record that fell due in the period counts. The grade&apos;s words weigh
          lateness too: on time 1, late ½, never done 0, out of the records due — 90 and over is excellent, 75 on track, 50 needs attention, under 50 falling behind. A
          scheduled record is on time when it is submitted on or before its due date; an as-required record gets {AS_REQUIRED_DAYS} days from the date it is
          for, and the last of them is never a day the plant was closed. A record put right later is judged by when it was first submitted. Not counted: a day the plant was closed, a holiday line, a reference
          document, and a record that is not due yet.
          {countedFrom && (
            <span data-section="performance-counted-from">
              {" "}
              Nor is a record nobody submitted that is dated before the system went live on{" "}
              <span className="notranslate" translate="no">
                {formatDisplayDate(countedFrom)}
              </span>
              .
            </span>
          )}
          <p {...minus.hold("mt-2")} data-section="performance-minus-rule">
            <strong>{minus.say("perf.minus.label")}:</strong> {minus.say("perf.minus.rule")}
          </p>
        </div>

        <div className="flex gap-3 wrap mb-6" data-section="performance-overall" data-period={periodKey}>
          <div className="stat-tile">
            <div
              className="stat-value"
              style={{ color: overall.minus < 0 ? "var(--color-danger)" : "var(--color-success)" }}
              data-overall="minus"
              data-minus={overall.minus}
              data-open-today={overall.openToday}
            >
              <MinusFigure minus={overall.minus} />
            </div>
            <div {...minus.hold("stat-label")}>{minus.say("perf.minus.label")}</div>
            <div className="stat-label">
              <span aria-hidden="true">{overall.grade.emoji}</span> {overall.grade.label} — {periodLabel.toLowerCase()}
            </div>
            <div className="text-xs text-faint notranslate" translate="no">
              {range}
            </div>
            {overall.openToday > 0 && (
              <div {...minus.hold("text-xs text-faint")} data-field="overall-open-today" data-open-today={overall.openToday}>
                {minus.say("perf.minus.openTodayShort", { n: overall.openToday })}
              </div>
            )}
          </div>
          <div className="stat-tile">
            <div className="stat-value" data-overall="due">
              {overall.due}
            </div>
            <div className="stat-label">Records due</div>
          </div>
          <div className="stat-tile">
            <div className="stat-value" style={{ color: "var(--color-success)" }} data-overall="onTime">
              {overall.onTime}
            </div>
            <div className="stat-label">On time</div>
          </div>
          <div className="stat-tile">
            <div className="stat-value" style={{ color: "var(--color-warning)" }} data-overall="late">
              {overall.late}
            </div>
            <div className="stat-label">Late</div>
          </div>
          <div className="stat-tile">
            <div className="stat-value" style={{ color: "var(--color-danger)" }} data-overall="overdue">
              {overall.overdue}
            </div>
            <div className="stat-label">Never done</div>
          </div>
        </div>

        <h3 className="text-sm uppercase text-muted mb-2">People</h3>
        <div className="mb-6" data-section="performance-people">
          <p className="text-xs text-muted mb-3" data-section="performance-people-rule">
            A record counts against the people who answer for its document, as the super admin sets in Users &amp; Access (the owner&apos;s table of who
            fills what). Where more than one person answers for a document, a record that was submitted counts for the person who submitted it; one that
            nobody submitted, or that somebody else submitted, counts for every one of them. An account the table does not name answers for the documents
            of its departments. The super admin answers for no document and is listed without a score.
          </p>
          {/* WHO DID THE WORK, from the activity log, over the same period
              (REQUIREMENTS §73). Beside the score, never inside it: the score
              is the records' own arithmetic and stays exactly as §64 set it. */}
          {activity && Object.keys(activity).length > 0 && (
            <div className="card mb-3" data-section="performance-activity">
              <div className="doc-table" style={{ overflowX: "auto" }}>
                <table className="compact" data-table="performance-activity">
                  <thead>
                    <tr>
                      <th>Who</th>
                      <th style={{ width: 100 }}>Filled in</th>
                      <th style={{ width: 110 }}>Submitted</th>
                      <th style={{ width: 100 }}>Approved</th>
                      <th style={{ width: 110 }}>Days active</th>
                      <th style={{ width: 110 }}>All actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(people ?? [])
                      .map((p) => ({ p, t: activity[p.id] }))
                      .filter((r): r is { p: DirectoryPerson; t: ActivityTally } => !!r.t)
                      .sort((a, b) => b.t.total - a.t.total || a.p.name.localeCompare(b.p.name))
                      .map(({ p, t }) => (
                        <tr key={p.id} data-person={p.id} data-total={t.total}>
                          <td className="text-sm notranslate" translate="no">
                            {p.name}
                          </td>
                          <td className="text-sm" data-field="filled">
                            {countOf(t, FILLED_IN)}
                          </td>
                          <td className="text-sm" data-field="submitted">
                            {countOf(t, SUBMITTED)}
                          </td>
                          <td className="text-sm" data-field="approved">
                            {countOf(t, APPROVED)}
                          </td>
                          <td className="text-sm" data-field="days">
                            {t.activeDays}
                          </td>
                          <td className="text-sm text-muted" data-field="total">
                            {t.total}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className="card-pad text-xs text-faint" style={{ paddingTop: 0 }}>
                From the activity log, for {range}. The scores below are the RECORDS' arithmetic — what fell due and what was submitted on time. This is
                who did the work. The Activity Log has the lines themselves, for a day, a month or a year.
              </div>
            </div>
          )}
          {directoryError ? (
            <div className="card card-pad text-sm" data-section="performance-people-unavailable">
              <strong>The people's scores cannot be shown:</strong> the list of accounts could not be read ({directoryError}). A person's score needs to
              know which department each account answers for, and that is kept on the server. The departments, modules and documents below are worked
              out on this computer and are complete.
              <div className="mt-3 no-print">
                <button className="btn btn-secondary btn-sm" onClick={readDirectory} data-action="performance-retry-directory">
                  <FiRefreshCw size={13} /> Try again
                </button>
              </div>
            </div>
          ) : people === null ? (
            <div className="text-sm text-muted">Reading the accounts…</div>
          ) : (
            <div className="score-cards">
              {cards.byPerson.map((p) => (
                <PersonCard key={p.person.id} p={p} lang={lang} scope={scope} onOpen={open} escalated={escalatedBy.get(p.person.id)} onDetails={(x) => setDetailsOf(x.person.id)} />
              ))}
            </div>
          )}
        </div>

        <div className="card mb-6">
          <div className="card-header">
            <h3 className="text-lg">Departments</h3>
            <span className="text-muted text-sm">worst first</span>
          </div>
          <div className="doc-table" style={{ border: "none" }}>
            <table className="compact" data-table="performance-departments">
              <ScoreHeadings first="Department" />
              <tbody>
                {cards.byDepartment.length === 0 && <NothingHere>No departments to score.</NothingHere>}
                {cards.byDepartment.map((d) => (
                  <tr key={d.code || "none"} data-row={d.code || "none"} data-grade={d.grade.key} data-escalated={escalatedBy.has(`dept:${d.code}`) ? "true" : undefined}>
                    <td>
                      <div className="flex items-center gap-2 wrap">
                        <div className="font-semibold text-sm">{d.name}</div>
                        {d.code && escalatedBy.has(`dept:${d.code}`) && <EscalatedBadge list={escalatedBy.get(`dept:${d.code}`)!} />}
                      </div>
                      <div className="text-xs text-faint">
                        {d.documents} document{d.documents === 1 ? "" : "s"}
                        {d.people.length > 0 && (
                          <>
                            {" · "}
                            <span className="notranslate" translate="no">
                              {d.people.join(", ")}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <ScoreCells line={d} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card mb-6">
          <div className="card-header">
            <h3 className="text-lg">Modules</h3>
            <span className="text-muted text-sm">worst first</span>
          </div>
          <div className="doc-table" style={{ border: "none" }}>
            <table className="compact" data-table="performance-modules">
              <ScoreHeadings first="Module" />
              <tbody>
                {cards.byModule.length === 0 && <NothingHere>No modules to score.</NothingHere>}
                {cards.byModule.map((m) => (
                  <tr key={m.module} data-row={m.module} data-grade={m.grade.key}>
                    <td>
                      <div className="font-semibold text-sm">{t(`module.${m.module}`)}</div>
                      <div className="text-xs text-faint">
                        {m.documents} document{m.documents === 1 ? "" : "s"}
                      </div>
                    </td>
                    <ScoreCells line={m} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="text-lg">Documents</h3>
            <span className="text-muted text-sm">worst first — a line opens the format's own page</span>
          </div>
          {/* Keyed by what is being scored, so a new period starts its long list afresh. */}
          <DocumentsTable key={`${periodKey}|${isDemo}`} rows={cards.byDocument} lang={lang} onOpen={open} />
        </div>
      </div>
      {(() => {
        const shown = detailsOf ? cards.byPerson.find((p) => p.person.id === detailsOf) : undefined;
        return shown ? <PersonDocumentsDialog person={shown} range={range} onClose={() => setDetailsOf(null)} /> : null;
      })()}
    </div>
  );
}
