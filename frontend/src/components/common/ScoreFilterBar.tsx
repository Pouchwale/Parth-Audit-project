// THE FILTER AND THE TWELVE MONTHS OF A SCORE (REQUIREMENTS §486), shared by the super admin's score list
// (TeamScoreCard) and a person's own card (MyScoreCard). ScoreFilterBar: Day, Month, Year or From – to, with the day,
// month or year before and after. ScoreMonths: twelve months, each with its minus score and a bar filled as far as the
// records were done. The days are engine/scoreFilter.ts's and the figures engine/performance.ts's.
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { formatMinus } from "../../engine/performance";
import { SCORE_FILTERS, asKind, isAhead, stepFilter, thisMonthFilter, type ScoreFilter, type ScoreMonth } from "../../engine/scoreFilter";
import { MONTH_NAMES } from "../../utils/date";

const STEP_BEFORE = { day: "The day before", month: "The month before", year: "The year before", dates: "" };
const STEP_AFTER = { day: "The day after", month: "The month after", year: "The year after", dates: "" };

export function ScoreFilterBar({ value, onChange, years, today }: { value: ScoreFilter; onChange: (f: ScoreFilter) => void; years: number[]; today: string }) {
  const before = stepFilter(value, -1, today);
  const after = stepFilter(value, 1, today);
  const now = thisMonthFilter(today);
  const isNow = value.kind === "month" && now.kind === "month" && value.year === now.year && value.month === now.month;
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7)) - 1;
  const chosenYear = value.kind === "month" || value.kind === "year" ? value.year : thisYear;
  const yearList = years.includes(chosenYear) ? years : [...years, chosenYear].sort((a, b) => b - a);
  const yearSelect = (onYear: (year: number) => void) => (
    <select className="input input-sm score-filter-year" aria-label="Year" data-field="score-year" value={chosenYear} onChange={(e) => onYear(Number(e.target.value))}>
      {yearList.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  );
  // A date box emptied or half typed changes nothing: the score keeps the last whole date.
  const dateBox = (label: string, field: string, date: string, onDate: (iso: string) => void) => (
    <input
      type="date"
      className="input input-sm score-filter-date notranslate"
      translate="no"
      aria-label={label}
      data-field={field}
      max={today}
      value={date}
      onChange={(e) => /^[12]\d{3}-\d{2}-\d{2}$/.test(e.target.value) && e.target.value <= today && onDate(e.target.value)}
    />
  );
  return (
    <div className="score-filter" data-section="score-filter" data-kind={value.kind}>
      <div className="pill-tabs score-filter-kinds" role="radiogroup" aria-label="Show the score of">
        {SCORE_FILTERS.map((k) => (
          <button
            key={k.kind}
            type="button"
            role="radio"
            aria-checked={value.kind === k.kind}
            className={`pill-tab${value.kind === k.kind ? " active" : ""}`}
            data-kind={k.kind}
            onClick={() => onChange(asKind(value, k.kind, today))}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="score-filter-value">
        {value.kind !== "dates" && (
          <button type="button" className="btn btn-secondary btn-sm" data-action="score-before" aria-label={STEP_BEFORE[value.kind]} title={STEP_BEFORE[value.kind]} disabled={!before} onClick={() => before && onChange(before)}>
            <FiChevronLeft size={14} />
          </button>
        )}
        {value.kind === "day" && dateBox("Day", "score-day", value.date, (date) => onChange({ kind: "day", date }))}
        {value.kind === "month" && (
          <>
            <select className="input input-sm score-filter-month" aria-label="Month" data-field="score-month" value={value.month} onChange={(e) => onChange({ ...value, month: Number(e.target.value) })}>
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i} disabled={value.year === thisYear && i > thisMonth}>
                  {m}
                </option>
              ))}
            </select>
            {yearSelect((year) => onChange({ kind: "month", year, month: year === thisYear ? Math.min(value.month, thisMonth) : value.month }))}
          </>
        )}
        {value.kind === "year" && yearSelect((year) => onChange({ kind: "year", year }))}
        {value.kind === "dates" && (
          <>
            {dateBox("From", "score-from", value.from, (from) => onChange({ ...value, from }))}
            <span className="text-sm text-muted">to</span>
            {dateBox("To", "score-to", value.to, (to) => onChange({ ...value, to }))}
          </>
        )}
        {value.kind !== "dates" && (
          <button type="button" className="btn btn-secondary btn-sm" data-action="score-after" aria-label={STEP_AFTER[value.kind]} title={STEP_AFTER[value.kind]} disabled={!after} onClick={() => after && onChange(after)}>
            <FiChevronRight size={14} />
          </button>
        )}
        {!isNow && (
          <button type="button" className="btn btn-ghost btn-sm" data-action="score-this-month" onClick={() => onChange(now)}>
            This month
          </button>
        )}
      </div>
    </div>
  );
}

/** A month's figures for one line; null while they are being counted. */
export interface MonthFigures {
  due: number;
  done: number;
  minus: number;
}

const monthShort = (m: ScoreMonth) => `${MONTH_NAMES[m.month].slice(0, 3)} ${String(m.year).slice(2)}`;

function monthSays(m: ScoreMonth, f: MonthFigures | null, ahead: boolean): string {
  const name = `${MONTH_NAMES[m.month]} ${m.year}`;
  if (ahead) return `${name}: not begun yet`;
  if (!f) return `${name}: counting`;
  if (f.due === 0) return `${name}: no record fell due`;
  return `${name}: score ${formatMinus(f.minus)}, ${f.done} of ${f.due} done${f.due > f.done ? `, ${f.due - f.done} not filled` : ""}`;
}

/** Twelve months, each its name, its score and how far it was filled. `who` is said before each month to a screen reader. */
export function ScoreMonths({
  months,
  figures,
  chosen,
  today,
  onPick,
  who,
}: {
  months: ScoreMonth[];
  /** In the order of `months`; null while they are being counted. */
  figures: (MonthFigures | null)[] | null;
  chosen: (m: ScoreMonth) => boolean;
  today: string;
  onPick: (index: number) => void;
  who?: string;
}) {
  return (
    <div className="score-months notranslate" translate="no" data-section="score-months">
      {months.map((m, i) => {
        const f = figures?.[i] ?? null;
        const ahead = isAhead(m, today);
        const counted = !!f && f.due > 0;
        const says = monthSays(m, f, ahead);
        return (
          <button
            key={`${m.year}-${m.month}`}
            type="button"
            className={`score-month${chosen(m) ? " is-chosen" : ""}`}
            data-month={`${m.year}-${String(m.month + 1).padStart(2, "0")}`}
            data-minus={counted ? f.minus : undefined}
            data-tone={!counted ? "none" : f.minus < 0 ? "minus" : "zero"}
            disabled={ahead || !f}
            title={says}
            aria-label={who ? `${who}, ${says}` : says}
            onClick={() => onPick(i)}
          >
            <span className="score-month-name">{monthShort(m)}</span>
            <span className="score-month-figure">{counted ? formatMinus(f.minus) : "—"}</span>
            <span className="score-month-bar">{counted && <span style={{ width: `${Math.floor((f.done / f.due) * 100)}%` }} />}</span>
          </button>
        );
      })}
    </div>
  );
}
