// EVERY PERSON'S MINUS SCORE ON THE ADMINISTRATOR'S DASHBOARD (REQUIREMENTS §92, 9-Oct-2026).
//
// "score system like FMS style ... any user has assign 10 tasks and he has
// completed 8 of them so his is 80 percent work is done in real but on
// superadmin and on admin dashboard he will display -20 ... this applies to all
// users of all department" (the owner, 9-Oct-2026).
//
// One line per account, worst first: the minus score as an FMS sheet writes it
// (engine/performance.ts minusScore: 8 of 10 done is −20%), with the counts it
// comes from beside it ("8 of 10 done") and a bar of the share done, so −20% is
// never read as "20% done". The whole plant's line on top, scored from its own
// counts. The figures are the Performance Scorecard's (the same records,
// people, calendar and period), so the two pages never disagree, and the card
// leads there for the details. Shown to the administrator and the super admin
// only (pages/DashboardPage.tsx); the server gives nobody else the accounts.
//
// COST (the low-end standard, REQUIREMENTS §65): the accounts are asked for
// once; the period's records are scored once, after the dashboard has drawn
// (a timeout, never while drawing), and again only when the records or the
// period change.
import React, { useEffect, useMemo, useState } from "react";
import { FiArrowRight } from "react-icons/fi";
import { ApiError, usersApi, type DirectoryPerson } from "../../api/client";
import { documentRepository } from "../../data/repositories/documentRepository";
import { masterRepository } from "../../data/repositories/masterRepository";
import { recordRepository } from "../../data/repositories/recordRepository";
import { settingsRepository } from "../../data/repositories/settingsRepository";
import { departmentName } from "../../data/seed/departments";
import { scoreAnswerRule } from "../../engine/departmentScope";
import { closedDays, formatMinus, minusScore, monthRange, periodFor, scorecards, type PeriodKey, type PeriodRange, type Person, type PersonScore, type Scorecards } from "../../engine/performance";
import { coversMonth, filterRange, monthsShown, thisMonthFilter, yearsOffered, type ScoreFilter, type ScoreMonth } from "../../engine/scoreFilter";
import { PersonDocumentsDialog } from "./PersonDocumentsDialog";
import { ScoreFilterBar, ScoreMonths, type MonthFigures } from "./ScoreFilterBar";
import { tr, type StringKey, type Vars } from "../../i18n";
import { useAppStore } from "../../store/AppStore";
import { useRouter } from "../../store/router";
import { todayISO } from "../../utils/date";

export interface TeamLine {
  id: string;
  name: string;
  /** The departments of the documents they answer for (the scorecard's), as codes. */
  departments: string[];
  /** Whether they answer for any document: without one there is no score. */
  scored: boolean;
  /** Records that fell due and are counted: on time + late + never done. */
  due: number;
  /** Handed in, on time or late. */
  done: number;
  overdue: number;
  /** Not due yet: never counted, but a day still open is not a day with nothing due. */
  pending: number;
  minus: number;
}

export interface Team {
  plant: { due: number; done: number; overdue: number; pending: number; minus: number };
  /** Worst first, then those with nothing due, then those who answer for no document. */
  lines: TeamLine[];
}

/** Every person's line and the plant's, from the scorecard's own figures. */
export function teamFrom(cards: Scorecards): Team {
  // Every document is in exactly one department, so the departments add up to the plant; its percentage is its own.
  let due = 0;
  let overdue = 0;
  let pending = 0;
  for (const d of cards.byDepartment) {
    due += d.due;
    overdue += d.overdue;
    pending += d.pending;
  }
  const lines = cards.byPerson.map(
    (p): TeamLine => ({ id: p.person.id, name: p.person.name, departments: p.departments, scored: p.answers, due: p.due, done: p.due - p.overdue, overdue: p.overdue, pending: p.pending, minus: p.minus })
  );
  const group = (l: TeamLine) => (!l.scored ? 2 : l.due === 0 ? 1 : 0);
  lines.sort((a, b) => group(a) - group(b) || a.minus - b.minus || b.overdue - a.overdue || a.name.localeCompare(b.name));
  return { plant: { due, done: due - overdue, overdue, pending, minus: minusScore(overdue, due) }, lines };
}

/** The period's scorecards themselves, as the Performance dashboard works them out — each person's documents among them (§464). */
export function periodScorecards(people: readonly Person[], periodKey: PeriodKey | PeriodRange, today: string, isDemo: boolean): Scorecards {
  const period = periodFor(periodKey, today);
  return scorecards(recordRepository.query({ isDemo, fromDate: period.from, toDate: period.to }), documentRepository.getAll(), people, periodKey, today, {
    isClosedDay: closedDays(masterRepository.get()),
    countedFrom: isDemo ? null : settingsRepository.get().liveStartDate,
  });
}

/** One scorecard for each of the months (§486), the records read once: each the figure its own month would show. */
export function monthScorecards(people: readonly Person[], months: readonly ScoreMonth[], today: string, isDemo: boolean): Scorecards[] {
  const ranges = months.map((m) => monthRange(m.year, m.month));
  const byMonth = new Map<string, ReturnType<typeof recordRepository.query>>();
  for (const r of recordRepository.query({ isDemo, fromDate: ranges[0].from, toDate: ranges[ranges.length - 1].to })) {
    const key = r.dueDate.slice(0, 7);
    const list = byMonth.get(key);
    if (list) list.push(r);
    else byMonth.set(key, [r]);
  }
  const docs = documentRepository.getAll();
  const calendar = { isClosedDay: closedDays(masterRepository.get()), countedFrom: isDemo ? null : settingsRepository.get().liveStartDate };
  const answers = scoreAnswerRule();
  return ranges.map((range) => scorecards(byMonth.get(range.from.slice(0, 7)) ?? [], docs, people, range, today, calendar, answers));
}

/** The years the filter offers: back to the oldest record on this side (Demo or Live). */
export function scoreYears(isDemo: boolean, today: string): number[] {
  let oldest: string | null = null;
  for (const r of recordRepository.snapshot()) if (r.isDemo === isDemo && /^\d{4}-/.test(r.dueDate) && (!oldest || r.dueDate < oldest)) oldest = r.dueDate;
  return yearsOffered(oldest, today);
}

/**
 * The card's words in the language chosen. With ગુજરાતી chosen the screens are
 * written in English for Google Translate, and Google has mistranslated the
 * minus score before ("10 runs"): so, as on the Performance dashboard, these are
 * the reviewed Gujarati of i18n/strings.score.ts on elements Google is told to
 * leave alone. In English nothing is held back.
 */
function useWords() {
  const { lang } = useAppStore();
  return useMemo(() => {
    const kept = lang !== "en";
    return {
      say: (key: StringKey, vars?: Vars) => tr(lang, key, vars),
      hold: (className = "") => (kept ? { className: `${className} notranslate`.trim(), translate: "no" as const } : { className }),
    };
  }, [lang]);
}
type Words = ReturnType<typeof useWords>;

function TeamRow({
  line,
  words,
  plant = false,
  onOpen,
  months,
}: {
  line: Omit<TeamLine, "id" | "name" | "departments" | "scored"> & Partial<TeamLine>;
  words: Words;
  plant?: boolean;
  /** §486: the twelve months' scores, beside the score of the days chosen. */
  months: React.ReactNode;
  /** §464: a click on the person shows which documents are theirs, filled and not filled. */
  onOpen?: () => void;
}) {
  const scored = plant || line.scored !== false;
  const counted = scored && line.due > 0;
  const tone = !counted ? "none" : line.minus < 0 ? "minus" : "zero";
  const Main = onOpen ? "button" : "div";
  return (
    <li
      className={`team-minus-item${plant ? " team-minus-plant" : ""}`}
      data-person={plant ? undefined : line.name}
      data-plant={plant ? "true" : undefined}
      data-scored={scored ? "yes" : "no"}
      data-minus={counted ? line.minus : undefined}
      data-due={line.due}
      data-done={line.done}
      data-tone={tone}
    >
      <Main
        className={`team-minus-row${onOpen ? " team-minus-clickable" : ""}`}
        data-tone={tone}
        {...(onOpen ? { type: "button" as const, onClick: onOpen, title: "See the documents: filled and not filled", "data-action": "open-person-documents" } : {})}
      >
      <span className="team-minus-who">
        {plant ? (
          <strong {...words.hold()}>{words.say("perf.team.plant")}</strong>
        ) : (
          <strong className="notranslate" translate="no">
            {line.name}
          </strong>
        )}
        {!plant && scored && (line.departments?.length ?? 0) > 0 && <span className="team-minus-depts">{line.departments!.map(departmentName).join(" · ")}</span>}
      </span>
      <span className="team-minus-figure notranslate" translate="no" data-field="team-minus-figure">
        {counted ? formatMinus(line.minus) : "—"}
      </span>
      {counted ? (
        <>
          <span className="team-minus-bar" aria-hidden="true">
            <span style={{ width: `${Math.round((line.done / line.due) * 100)}%` }} />
          </span>
          <span {...words.hold("team-minus-done")}>{words.say("perf.team.done", { done: line.done, due: line.due })}</span>
        </>
      ) : (
        <span {...words.hold("team-minus-done")}>{!scored ? words.say("perf.team.notScored") : line.pending > 0 ? words.say("perf.team.pending", { n: line.pending }) : words.say("perf.team.nothingDue")}</span>
      )}
      </Main>
      {scored && months}
    </li>
  );
}

export function TeamScoreCard() {
  const { mode, version } = useAppStore();
  const { navigate } = useRouter();
  const words = useWords();
  const isDemo = mode === "demo";
  const today = todayISO();
  const [filter, setFilter] = useState<ScoreFilter>(() => thisMonthFilter(today));
  // THE ACCOUNTS, from the server; null while they are being read.
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [cards, setCards] = useState<Scorecards | null>(null);
  const [shown, setShown] = useState<{ person: PersonScore; range: string } | null>(null);
  // THE TWELVE MONTHS (§486): worked out after the score itself, and again only when the records or the twelve change.
  const months = useMemo(() => monthsShown(filter, today), [filter, today]);
  const monthsKey = `${months[0].year}-${months[0].month}`;
  const [monthCards, setMonthCards] = useState<{ key: string; cards: Scorecards[] } | null>(null);
  const byMonth = monthCards?.key === monthsKey ? monthCards.cards : null;
  const monthTeams = useMemo(() => byMonth?.map(teamFrom) ?? null, [byMonth]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const years = useMemo(() => scoreYears(isDemo, today), [isDemo, today, version]);

  useEffect(() => {
    let alive = true;
    usersApi
      .directory()
      .then((res) => {
        // A server from before this card answers with something else: that is "cannot be read", not an empty plant.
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

  useEffect(() => {
    if (!people) return;
    const id = window.setTimeout(() => {
      const worked = periodScorecards(people, filterRange(filter), today, isDemo);
      setCards(worked);
      setTeam(teamFrom(worked));
    }, 0);
    return () => window.clearTimeout(id);
  }, [people, filter, today, isDemo, version]);

  useEffect(() => {
    if (!people) return;
    const id = window.setTimeout(() => setMonthCards({ key: monthsKey, cards: monthScorecards(people, months, today, isDemo) }), 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, monthsKey, today, isDemo, version]);

  const twelve = (who: string, figuresOf: (t: Team) => MonthFigures | undefined, onPick: (index: number) => void) => (
    <ScoreMonths months={months} figures={monthTeams?.map((t) => figuresOf(t) ?? null) ?? null} chosen={(m) => coversMonth(filter, m)} today={today} onPick={onPick} who={who} />
  );
  const showMonth = (index: number) => setFilter({ kind: "month", ...months[index] });
  /** A person's month: the documents behind it, filled and not filled. */
  const openMonth = (id: string, index: number) => {
    const person = byMonth?.[index].byPerson.find((p) => p.person.id === id);
    if (person) setShown({ person, range: filterRange({ kind: "month", ...months[index] }).label });
  };

  return (
    <section className="card mb-4 team-minus no-print" data-section="team-minus" data-period={filter.kind} aria-labelledby="team-minus-title">
      <div className="card-pad">
        <div className="team-minus-head">
          <h2 id="team-minus-title" {...words.hold("text-lg")}>
            {words.say("perf.team.title")}
          </h2>
          <ScoreFilterBar value={filter} onChange={setFilter} years={years} today={today} />
        </div>
        <p {...words.hold("text-sm text-muted mt-1")}>{words.say("perf.team.rule")}</p>
        <p className="text-sm mt-1 team-minus-click-hint" data-field="team-minus-click-hint">
          Only the documents given to a person count. Click a person, or one of their months, to see which are filled and which are not.
        </p>
        {why !== null ? (
          <p {...words.hold("text-sm mt-3")} data-state="team-minus-unreadable">
            {words.say("perf.team.unreadable", { why })}
          </p>
        ) : team === null ? (
          <p {...words.hold("text-sm text-muted mt-3")} data-state="team-minus-loading">
            {words.say("perf.team.loading")}
          </p>
        ) : (
          <ul className="team-minus-list" data-state="team-minus-ready">
            <TeamRow line={team.plant} words={words} plant months={twelve("The whole plant", (t) => t.plant, showMonth)} />
            {team.lines.map((l) => {
              const person = cards?.byPerson.find((p) => p.person.id === l.id);
              return <TeamRow key={l.id} line={l} words={words} months={twelve(l.name, (t) => t.lines.find((x) => x.id === l.id), (i) => openMonth(l.id, i))} onOpen={person && person.answers ? () => setShown({ person, range: filterRange(filter).label }) : undefined} />;
            })}
          </ul>
        )}
        <button type="button" className="btn btn-secondary btn-sm mt-3" data-action="open-performance" onClick={() => navigate("/performance")}>
          <span {...words.hold()}>{words.say("perf.team.open")}</span> <FiArrowRight size={13} />
        </button>
        {shown && <PersonDocumentsDialog person={shown.person} range={shown.range} onClose={() => setShown(null)} />}
      </div>
    </section>
  );
}
