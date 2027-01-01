// A PERSON'S OWN SCORE ON THEIR DASHBOARD (REQUIREMENTS §464, 29-Dec-2026).
//
// "it should be easily understandable and clearly visible to the user and to
// the super admin" (the owner, 29-Dec-2026). The super admin sees everybody's
// score on their dashboard (TeamScoreCard) and the Performance Scorecard; a
// person who fills documents could only hear theirs in the day's notice. This
// card shows it on their own dashboard: the minus score, how many records were
// filled of those due, and how many of their documents are not filled, filled
// and with nothing due — and a click shows the documents themselves
// (PersonDocumentsDialog), each one openable.
//
// The figure is the scorecard's own: worked out over the list of accounts the
// server gives anybody signed in (GET /api/users/directory), exactly as the
// Performance page works it out, so it never differs from what the super admin
// sees. When that list cannot be read the card says so and shows no figure,
// rather than a wrong one (a shared document's record counts for whoever filled it).
//
// COST (REQUIREMENTS §65): the list is asked for once; the period's records are
// scored after the dashboard has drawn (a timeout), and again only when the
// records or the period change.
import React, { useEffect, useMemo, useState } from "react";
import { FiAward } from "react-icons/fi";
import { ApiError, usersApi, type DirectoryPerson } from "../../api/client";
import { documentGroups, formatMinus, type PersonScore, type Scorecards } from "../../engine/performance";
import { coversMonth, filterRange, monthsShown, thisMonthFilter, type ScoreFilter } from "../../engine/scoreFilter";
import { useAppStore } from "../../store/AppStore";
import { useAuth } from "../../store/AuthContext";
import { todayISO } from "../../utils/date";
import { PersonDocumentsDialog } from "./PersonDocumentsDialog";
import { ScoreFilterBar, ScoreMonths } from "./ScoreFilterBar";
import { monthScorecards, periodScorecards, scoreYears } from "./TeamScoreCard";

export function MyScoreCard() {
  const { mode, version } = useAppStore();
  const { user } = useAuth();
  const isDemo = mode === "demo";
  const today = todayISO();
  const [filter, setFilter] = useState<ScoreFilter>(() => thisMonthFilter(today));
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [cards, setCards] = useState<Scorecards | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    usersApi
      .directory()
      .then((res) => {
        if (!Array.isArray(res?.people)) throw new ApiError("the server did not send the accounts", 0);
        if (alive) setPeople(res.people);
      })
      .catch((e: unknown) => {
        if (alive) setWhy(e instanceof ApiError ? e.message : "the server could not be reached");
      });
    return () => {
      alive = false;
    };
  }, []);

  // The person themself is on the list; added in the odd case they are not.
  const list = useMemo(
    () => (!people || !user ? null : people.some((p) => p.id === user.id) ? people : [...people, { id: user.id, name: user.name, role: user.role, departments: user.departments, email: user.email }]),
    [people, user]
  );
  useEffect(() => {
    if (!list) return;
    const id = window.setTimeout(() => setCards(periodScorecards(list, filterRange(filter), today, isDemo)), 0);
    return () => window.clearTimeout(id);
  }, [list, filter, today, isDemo, version]);

  // THE TWELVE MONTHS (§486): worked out after the score itself, and again only when the records or the twelve change.
  const months = useMemo(() => monthsShown(filter, today), [filter, today]);
  const monthsKey = `${months[0].year}-${months[0].month}`;
  const [monthCards, setMonthCards] = useState<{ key: string; cards: Scorecards[] } | null>(null);
  useEffect(() => {
    if (!list) return;
    const id = window.setTimeout(() => setMonthCards({ key: monthsKey, cards: monthScorecards(list, months, today, isDemo) }), 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, monthsKey, today, isDemo, version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const years = useMemo(() => scoreYears(isDemo, today), [isDemo, today, version]);

  if (!user || user.role === "admin") return null;
  const me: PersonScore | undefined = cards?.byPerson.find((p) => p.person.id === user.id);
  const groups = me ? documentGroups(me.documents) : null;
  const range = filterRange(filter).label;
  const monthFigures =
    monthCards?.key === monthsKey
      ? monthCards.cards.map((c) => {
          const mine = c.byPerson.find((p) => p.person.id === user.id);
          return mine ? { due: mine.due, done: mine.due - mine.overdue, minus: mine.minus } : null;
        })
      : null;

  return (
    <section className="card mb-4 my-score no-print" data-section="my-score" data-period={filter.kind} aria-labelledby="my-score-title">
      <div className="card-pad">
        <div className="team-minus-head">
          <h2 id="my-score-title" className="text-lg">
            <FiAward size={18} aria-hidden="true" /> My score
          </h2>
          <ScoreFilterBar value={filter} onChange={setFilter} years={years} today={today} />
        </div>
        {why !== null ? (
          <p className="text-sm mt-3" data-state="my-score-unreadable">
            Your score cannot be worked out just now: the list of accounts could not be read ({why}).
          </p>
        ) : !me || !groups ? (
          <p className="text-sm text-muted mt-3" data-state="my-score-loading">
            Working out your score…
          </p>
        ) : !me.answers ? (
          <p className="text-sm text-muted mt-3" data-state="my-score-none">
            No document is given to you, so there is no score.
          </p>
        ) : (
          <div data-state="my-score-ready">
            <button type="button" className="my-score-body" data-action="open-my-documents" title="See my documents: filled and not filled" onClick={() => setOpen(true)}>
              <span className={`my-score-figure notranslate ${me.due > 0 && me.minus < 0 ? "text-danger" : "text-success"}`} translate="no" data-field="my-score-figure" data-minus={me.minus}>
                {me.due > 0 ? formatMinus(me.minus) : "—"}
              </span>
              <span className="my-score-words">
                <span className="text-sm">
                  {me.due > 0 ? (
                    <>
                      {me.onTime + me.late} of {me.due} records filled{me.overdue > 0 && <strong className="text-danger"> · {me.overdue} not filled</strong>}
                    </>
                  ) : (
                    me.pending > 0 ? `${me.pending} still to fill, none of them late` : "No record fell due"
                  )}
                </span>
                <span className="text-xs text-muted notranslate" translate="no">
                  {range}
                </span>
              </span>
            </button>
            {me.due > 0 && (
              <span className="team-minus-bar my-score-bar" aria-hidden="true">
                <span style={{ width: `${Math.floor(((me.due - me.overdue) / me.due) * 100)}%` }} />
              </span>
            )}
            <h3 className="my-score-months-title">Every month</h3>
            <ScoreMonths months={months} figures={monthFigures} chosen={(m) => coversMonth(filter, m)} today={today} onPick={(i) => setFilter({ kind: "month", ...months[i] })} />
            <div className="pdoc-tiles mt-3">
              <button type="button" className="pdoc-tile" data-tile="not-filled" onClick={() => setOpen(true)}>
                <span className="pdoc-tile-value">{groups.notFilled.length}</span>
                <span className="pdoc-tile-label">Documents not filled</span>
              </button>
              <button type="button" className="pdoc-tile" data-tile="filled" onClick={() => setOpen(true)}>
                <span className="pdoc-tile-value">{groups.filled.length}</span>
                <span className="pdoc-tile-label">Documents filled</span>
              </button>
              <button type="button" className="pdoc-tile" data-tile="nothing-due" onClick={() => setOpen(true)}>
                <span className="pdoc-tile-value">{groups.nothingDue.length}</span>
                <span className="pdoc-tile-label">Nothing due</span>
              </button>
            </div>
            <button type="button" className="btn btn-primary btn-sm mt-3" data-action="open-my-documents-button" onClick={() => setOpen(true)}>
              See my documents ({me.documents.length})
            </button>
          </div>
        )}
      </div>
      {open && me && <PersonDocumentsDialog person={me} range={range} own onClose={() => setOpen(false)} />}
    </section>
  );
}
