/**
 * A TIME FROM - TO PICKED IN ONE CELL (F/SYS/06's Audit Time, the owner, 30-Dec-2026, REQUIREMENTS §475): the cell holds
 * the words "9:00 am to 1:30 pm"; the two pickers read them back and write them. Words typed that are not such a range
 * stay as typed (the pickers then show nothing picked).
 */

/** "13:30" -> "1:30 pm"; "" for anything that is not HH:MM. */
export function clockWords(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return "";
  const h = Number(m[1]);
  const min = m[2];
  if (h > 23 || Number(min) > 59) return "";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${h < 12 ? "am" : "pm"}`;
}

/** "1:30 pm" -> "13:30"; "" for anything that is not such a time. */
function clockValue(words: string): string {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(words.trim());
  if (!m) return "";
  const h = Number(m[1]);
  if (h < 1 || h > 12 || Number(m[2]) > 59) return "";
  const h24 = (h % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
  return `${String(h24).padStart(2, "0")}:${m[2]}`;
}

/** The From and To a cell holds, as "HH:MM" ("" where none): "9:00 am to 1:30 pm" -> { from: "09:00", to: "13:30" }. */
export function timeRangeOf(cell: string): { from: string; to: string } {
  const [a = "", b = ""] = cell.split(/\s*\bto\b\s*/i);
  const from = clockValue(a);
  const to = clockValue(b);
  return from || to ? { from, to } : { from: "", to: "" };
}

/** The cell's words for a From and a To ("HH:MM", either may be ""): "9:00 am to 1:30 pm", "9:00 am to", "". */
export function timeRangeWords(from: string, to: string): string {
  const f = clockWords(from);
  const t = clockWords(to);
  if (!f && !t) return "";
  return t ? `${f} to ${t}`.trim() : `${f} to`;
}

/** The times offered: every quarter hour of the day, as "HH:MM". */
export const QUARTER_HOURS: readonly string[] = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
