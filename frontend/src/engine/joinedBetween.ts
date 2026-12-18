import type { HrMasterPerson } from "../types";
import { isIsoDate, parseWrittenDate } from "./hrMaster";

// THE PEOPLE WHO JOINED BETWEEN TWO DATES (the owner, 18-Dec-2026, F/HR/06, REQUIREMENTS §451): everyone on HR Master Data
// whose Joining Date is on or after `from` and on or before `to` (both YYYY-MM-DD), in order of joining, then by name.

export function joiningDay(p: HrMasterPerson): string {
  const raw = String(p.joiningDate ?? "").trim();
  if (isIsoDate(raw)) return raw;
  return parseWrittenDate(raw) ?? "";
}

export function joinedBetween(people: HrMasterPerson[], from: string, to: string): HrMasterPerson[] {
  return people
    .map((p) => ({ p, day: joiningDay(p) }))
    .filter(({ day }) => day !== "" && day >= from && day <= to)
    .sort((a, b) => a.day.localeCompare(b.day) || a.p.fullName.localeCompare(b.p.fullName))
    .map(({ p }) => p);
}
