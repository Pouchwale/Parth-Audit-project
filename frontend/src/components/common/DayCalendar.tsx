import React, { useEffect, useRef, useState } from "react";
import { FiCalendar, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { MONTH_NAMES, WEEKDAY_NAMES, compareISO, daysInMonth, formatDisplayDate, pad2 } from "../../utils/date";

// THE CALENDAR BUTTON OF A DOCUMENT FILLED SEVERAL TIMES A DAY (REQUIREMENTS §460): a month's dates to press, each with the
// number of its records. A date still to come cannot be pressed (§201).
export function DayCalendar({ value, onPick, counts, year, month, today }: {
  /** The day open on the page, or null. */
  value: string | null;
  onPick: (date: string) => void;
  /** How many records each date has. */
  counts: ReadonlyMap<string, number>;
  /** The month it opens on (0-11). */
  year: number;
  month: number;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState({ year, month });
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const step = (by: number) => {
    const n = shown.year * 12 + shown.month + by;
    setShown({ year: Math.floor(n / 12), month: n % 12 });
  };
  const pick = (date: string) => {
    setOpen(false);
    onPick(date);
  };
  const lead = new Date(shown.year, shown.month, 1).getDay();
  return (
    <div ref={box} className="day-calendar no-print">
      <button
        ref={button}
        type="button"
        className="btn btn-primary btn-sm"
        data-action="open-calendar"
        aria-expanded={open}
        onClick={() => {
          setShown({ year, month });
          setOpen(!open);
        }}
      >
        <FiCalendar size={13} /> Calendar
      </button>
      {open && (
        <div className="day-calendar-panel" role="dialog" aria-label="Choose a date" data-section="day-calendar">
          <div className="flex items-center justify-between mb-2">
            <button type="button" className="btn btn-ghost btn-sm" data-action="calendar-previous" aria-label="The month before" onClick={() => step(-1)}>
              <FiChevronLeft size={15} />
            </button>
            <strong aria-live="polite">
              {MONTH_NAMES[shown.month]} {shown.year}
            </strong>
            <button type="button" className="btn btn-ghost btn-sm" data-action="calendar-next" aria-label="The month after" onClick={() => step(1)}>
              <FiChevronRight size={15} />
            </button>
          </div>
          <div className="day-calendar-grid">
            {WEEKDAY_NAMES.map((w) => (
              <span key={w} className="day-calendar-weekday">
                {w}
              </span>
            ))}
            {Array.from({ length: daysInMonth(shown.year, shown.month) }, (_, i) => {
              const date = `${shown.year}-${pad2(shown.month + 1)}-${pad2(i + 1)}`;
              const count = counts.get(date) ?? 0;
              return (
                <button
                  key={date}
                  type="button"
                  data-date={date}
                  className={`day-calendar-day${date === today ? " is-today" : ""}`}
                  style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                  disabled={compareISO(date, today) > 0}
                  aria-pressed={date === value}
                  aria-label={`${formatDisplayDate(date)}, ${count === 0 ? "no record" : `${count} record${count === 1 ? "" : "s"}`}`}
                  onClick={() => pick(date)}
                >
                  {i + 1}
                  {count > 0 && <span className="day-calendar-count">{count}</span>}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 mt-2">
            <span className="text-xs text-muted">Small number: records on that date</span>
            <button type="button" className="btn btn-secondary btn-sm" data-action="calendar-today" onClick={() => pick(today)}>
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
