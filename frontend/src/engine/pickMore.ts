/**
 * SEVERAL NAMES PICKED IN ONE CELL (F/SYS/06's Auditee, the owner, 30-Dec-2026, REQUIREMENTS §474): each name picked
 * is added after the ones already written, joined as the column says ("Shail Patel / Kapila Barad"). The cell stays
 * free words: what a person typed is kept as typed.
 */

/** The names written in a cell, as the joiner parts them ("/" for " / "). */
export function pickedNames(cell: string, joiner: string): string[] {
  const mark = joiner.trim() || joiner;
  return cell
    .split(mark)
    .map((n) => n.trim())
    .filter((n) => n.length > 0);
}

/** The cell with `name` added after the names already in it; unchanged when it holds the name already. */
export function withPickedName(cell: string, name: string, joiner: string): string {
  const pick = name.trim();
  if (!pick) return cell;
  const names = pickedNames(cell, joiner);
  if (names.some((n) => n.toLowerCase() === pick.toLowerCase())) return cell;
  return names.length === 0 ? pick : `${cell.trim()}${joiner}${pick}`;
}
