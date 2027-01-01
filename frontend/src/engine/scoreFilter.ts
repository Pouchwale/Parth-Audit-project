// WHICH DAYS A SCORE IS SHOWN FOR (REQUIREMENTS §486; the owner, 1-Jan-2027): "make sure every month scoring show be
// visible and in that give filter like particular day, date, month, year". One filter for the super admin's score list
// (TeamScoreCard) and a person's own card (MyScoreCard): one day, one month, one year, or from a date to a date — and the
// twelve months whose scores are drawn beside it. Pure: today comes in as an argument. The scores themselves stay
// engine/performance.ts's, over the range worked out here.
import { MONTH_NAMES, WEEKDAY_NAMES, addDays, daysInMonth, formatDisplayDate, fromISODate, pad2 } from "../utils/date";
import { monthRange, type PeriodRange } from "./performance";

export type ScoreFilter =
  | { kind: "day"; date: string }
  | { kind: "month"; year: number; month: number }
  | { kind: "year"; year: number }
  | { kind: "dates"; from: string; to: string };

export type ScoreFilterKind = ScoreFilter["kind"];

/** One calendar month; `month` is 0 for January. */
export interface ScoreMonth {
  year: number;
  month: number;
}

export const SCORE_FILTERS: { kind: ScoreFilterKind; label: string }[] = [
  { kind: "day", label: "Day" },
  { kind: "month", label: "Month" },
  { kind: "year", label: "Year" },
  { kind: "dates", label: "From – to" },
];

const monthOf = (iso: string): ScoreMonth => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) - 1 });
const monthIndex = (m: ScoreMonth): number => m.year * 12 + m.month;
const fromIndex = (n: number): ScoreMonth => ({ year: Math.floor(n / 12), month: n % 12 });
const earlier = (a: string, b: string): string => (a < b ? a : b);

/** What the cards open on: this month. */
export const thisMonthFilter = (today: string): ScoreFilter => ({ kind: "month", ...monthOf(today) });

/** The due dates the filter covers, with the name the card gives them. Dates given the wrong way round are turned about. */
export function filterRange(f: ScoreFilter): PeriodRange & { label: string } {
  if (f.kind === "day") return { from: f.date, to: f.date, label: `${WEEKDAY_NAMES[fromISODate(f.date).getDay()]} ${formatDisplayDate(f.date)}` };
  if (f.kind === "month") return { ...monthRange(f.year, f.month), label: `${MONTH_NAMES[f.month]} ${f.year}` };
  if (f.kind === "year") return { from: `${f.year}-01-01`, to: `${f.year}-12-31`, label: String(f.year) };
  const [from, to] = f.from <= f.to ? [f.from, f.to] : [f.to, f.from];
  return { from, to, label: `${formatDisplayDate(from)} to ${formatDisplayDate(to)}` };
}

/** The same days looked at another way: a month's last day (never after today), a day's month, a month's year. */
export function asKind(f: ScoreFilter, kind: ScoreFilterKind, today: string): ScoreFilter {
  if (f.kind === kind) return f;
  const { from, to } = filterRange(f);
  const last = earlier(to, today);
  if (kind === "day") return { kind, date: last };
  if (kind === "month") return { kind, ...monthOf(last) };
  if (kind === "year") return { kind, year: monthOf(last).year };
  return { kind, from: earlier(from, last), to: last };
}

/** The day, month or year before (-1) or after (+1); null when that is after today, or there is none (from – to). */
export function stepFilter(f: ScoreFilter, by: 1 | -1, today: string): ScoreFilter | null {
  if (f.kind === "day") {
    const date = addDays(f.date, by);
    return date > today ? null : { kind: "day", date };
  }
  if (f.kind === "month") {
    const n = monthIndex(f) + by;
    return n > monthIndex(monthOf(today)) ? null : { kind: "month", ...fromIndex(n) };
  }
  if (f.kind === "year") return f.year + by > monthOf(today).year ? null : { kind: "year", year: f.year + by };
  return null;
}

/**
 * THE TWELVE MONTHS DRAWN BESIDE THE SCORE: a year chosen is its January to December; anything else is the twelve months
 * to this one, so January does not open on an empty year — or January to December of its year when it is older than that.
 */
export function monthsShown(f: ScoreFilter, today: string): ScoreMonth[] {
  const now = monthIndex(monthOf(today));
  const at = monthOf(filterRange(f).to);
  const first = f.kind === "year" || monthIndex(at) < now - 11 ? at.year * 12 : now - 11;
  return Array.from({ length: 12 }, (_, i) => fromIndex(first + i));
}

/** Is this one of the months the filter covers? */
export function coversMonth(f: ScoreFilter, m: ScoreMonth): boolean {
  const { from, to } = filterRange(f);
  const first = `${m.year}-${pad2(m.month + 1)}-01`;
  return from <= `${first.slice(0, 8)}${pad2(daysInMonth(m.year, m.month))}` && to >= first;
}

/** Has the month not begun yet? */
export const isAhead = (m: ScoreMonth, today: string): boolean => monthIndex(m) > monthIndex(monthOf(today));

/** The years offered: from the oldest record's to this one, the newest first. */
export function yearsOffered(oldestISO: string | null, today: string): number[] {
  const last = monthOf(today).year;
  const first = Math.min(last, oldestISO ? monthOf(oldestISO).year : last);
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}
