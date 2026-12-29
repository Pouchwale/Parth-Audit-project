import type { DocumentKind, Frequency } from "./common";

// A "DocumentDefinition" is the digital equivalent of one controlled paper
// format (Format No. / Rev No. / etc.). It is master/config data, not a filled
// record. The Document Library, Calendar, Dashboard and Frequency Engine are
// all driven from this list — adding the next of the ~141 formats means adding
// one more DocumentDefinition (+ a payload type/renderer for genuinely new
// structures, or reusing an existing renderer such as service-report).
export interface DocumentDefinition {
  id: string;
  kind: DocumentKind;
  name: string; // source document title, verbatim
  formatNo: string; // e.g. "F/HR/17" or "TO BE CONFIRMED"
  revisionNo: string; // e.g. "00" or "TO BE CONFIRMED"
  revisionDate: string | null; // ISO date, or null if TBC
  /**
   * The company's name as THIS format's header prints it, when the plant has
   * changed it on the format (Edit format, REQUIREMENTS §77) — laid over the
   * issued definition from data/formatEdits.ts. Absent, the header prints the
   * company's registered name (data/seed/masterData.ts COMPANY.name).
   */
  companyName?: string;
  department: string;
  module: string; // grouping shown on dashboard, e.g. "Pest Control"
  frequency: Frequency;
  status: "Configured" | "Draft";
  description: string;
  sourceFile: string; // which uploaded source file this was digitized from
  // Scheduling configuration consumed by the frequency engine.
  schedule: ScheduleConfig;
  // The day the schedule above took effect, when it was changed (the owner, 28-Oct-2026: F/QC/11 every Tuesday,
  // F/QC/12 every Sunday, F/HR/18 the 1st and 3rd Monday): no Live sheet is made for a date of it before then
  // (engine/recordGenerator.ts), and the old schedule's untouched sheets from today on are taken away
  // (engine/calendarMigration.ts removeOffScheduleShells), so a change leaves no trail of overdue sheets behind it.
  scheduleSince?: string;
  /**
   * ONE SHEET A YEAR, WRITTEN ON THROUGH THE YEAR AND DUE AT ITS END (REQUIREMENTS §86, §164): F/HR/16's twelve months,
   * F/HR/09's April-to-March training plan. The sheet is filed from the first day of the twelve months ending on its due
   * date, so the year is written on as it goes and the sheet is never late before the year is over
   * (engine/recordGenerator.ts fillsThroughYear).
   */
  yearLong?: true;
  /**
   * MADE THIS MANY DAYS AHEAD of its year (REQUIREMENTS §164): the training plan calendar is drawn up a month before
   * April, so March sees the coming year planned (engine/reminders.ts ensureNearTermRecordsGenerated, and the morning
   * prepare fills it at once).
   */
  madeAheadDays?: number;
  // Optional: for documents that come in several variants sharing one renderer
  // (e.g. Service Report has 3 service types), each variant is its own
  // DocumentDefinition with a distinguishing `variantKey`.
  variantKey?: string;
  // Reference-only documents (the Chemical Master, a Statement of Compliance,
  // the licence) have no due dates / record
  // lifecycle — they open straight into a reference viewer.
  isReferenceOnly?: boolean;
  /** The day the company made the format obsolete (REQUIREMENTS §466). Set with isReferenceOnly: its records stay, none is started. */
  obsoleteSince?: string;
  // Optional sub-grouping inside a module, the way the department itself
  // talks about its paperwork — e.g. Pest Control's "Daily Report",
  // "Service Reports", "Trend Analysis", "Training & Reference". Drives the
  // Document Library's ordering and the module overview pages.
  section?: string;
}

export type ScheduleConfig =
  | { type: "daily" }
  | { type: "weekly"; weekday: number } // 0=Sunday
  // Twice a month, fourteen days apart: the anchor day and the day 14 later (4 -> 4th & 18th), or, with `weekday`
  // (0=Sunday), the month's 1st and 3rd of that weekday (F/HR/18: the 1st and 3rd Monday, the owner, 28-Oct-2026).
  | { type: "fortnightly"; anchorDayOfMonth: number; weekday?: undefined }
  | { type: "fortnightly"; weekday: number; anchorDayOfMonth?: undefined }
  | { type: "monthly"; dayOfMonth: number }
  | { type: "quarterly"; anchorMonth: number; dayOfMonth: number } // anchorMonth 0-11, first quarter month
  | { type: "half-yearly"; anchorMonth: number; dayOfMonth: number } // anchorMonth 0-11, the first of its two months (REQUIREMENTS §163)
  | { type: "yearly"; month: number; dayOfMonth: number }
  // A FREQUENCY OF THE PERSON'S OWN (REQUIREMENTS §202; the owner, 7-Nov-2026: "in frequency add customly also"): every so
  // many days from a date, the chosen weekdays of every week, or the chosen days of every month.
  | { type: "custom"; everyDays: number; from: string; weekdays?: undefined; daysOfMonth?: undefined }
  | { type: "custom"; weekdays: number[]; everyDays?: undefined; daysOfMonth?: undefined }
  | { type: "custom"; daysOfMonth: number[]; everyDays?: undefined; weekdays?: undefined }
  | { type: "as-required" };
