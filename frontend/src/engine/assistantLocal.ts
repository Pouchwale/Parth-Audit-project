import type { Chip } from "./guidedChecklist";
import type { ComplaintAckData, ComplaintChecklistData, DailyPestMonitoringData, DocumentDefinition, GapInspectionData, RecordInstance } from "../types";
import { masterRepository } from "../data/repositories/masterRepository";
import { recordRepository } from "../data/repositories/recordRepository";
import { documentRepository } from "../data/repositories/documentRepository";
import { computeBriefing } from "./assistantBriefing";
import { departmentScopeLabel, documentDepartmentLabel, isDocumentIdVisible } from "./departmentScope";
import { routeForRecord } from "./reminders";
import { filesRoute, isPestFileDocument, recordsInRange, scopeForDocuments } from "./fileScope";
import { dayInfo, describeDay, nextWeeklyOff, upcomingHolidays, weeklyOffDay, WEEKDAY_LONG, type DayInfo } from "./holidays";
import { answerIn, t, type Language } from "../i18n";
import { HINDI } from "../i18n/hindi";
import { askedLanguage, hasDevanagari } from "../utils/scripts";
import { guide, hello, whoIAm } from "./assistantPersona";
import { documentsByFormatNumber, formatNumberAnswer } from "./formatNumbers";
import { hrMasterChatAnswer } from "./hrMasterAssistant";
import { equipmentChatAnswer, equipmentFactsForModel } from "./equipmentMasterAssistant";
import { machineNumbersIn } from "./equipmentMaster";
import { scopedInsightsHeadline } from "./scopedInsights";
import { demoModeAvailable } from "./features";
import { superAdminSignedIn } from "./signedInPerson";
import { accessAccount } from "./departmentScope";
import { mayOpenMasterData } from "./masterDataAccess";
import { hoursSentence, workingHoursOf } from "./workingHoursCore";
import { escalationsSeen } from "../api/client";
import { addDays, compareISO, daysInMonth, formatDisplayDate, fromISODate, MONTH_NAMES, pad2, todayISO, twoFigureYear } from "../utils/date";

// WHAT THE ASSISTANT KNOWS WITHOUT ASKING THE MODEL.
//
// Three things live here:
//  * buildAssistantContext() — a short, plain-text digest of live facts (today,
//    the weekly off, the next holidays and adjustment days, what's due) sent
//    with every chat message so the model answers calendar / workload
//    questions from the app's own data instead of guessing.
//  * localAnswer() — a handful of intents answered entirely on the client,
//    instantly and without the network: "is Thursday a holiday?", "next
//    holiday?", "adjustment days?", "what's due today?", "my briefing",
//    "list <document/module> records from <date> to <date>", "help".
//    Everything else goes to the model (with the context above).
//  * listDocumentsAnswer() — "I want documents of daily pest control
//    monitoring record from 1 January to 19 January", "pest records for
//    September", "fly catcher inspections this week": enumerates exactly the
//    records due in the date span the user named (never a whole month unless
//    they asked for one), for the document(s)/module they named, and OPENS
//    the Document Files view for exactly that span (pages/FileBrowserPage.tsx)
//    — "from June to August" is 1 June to 31 August. Only fires when a date
//    is present AND a document/module is recognisable (or it says "all
//    documents/records/files") — "show me all reports of august" still goes
//    to the model and navigates to the Reports page, unchanged.

export interface LocalAnswer {
  reply: string;
  chips?: Chip[];
  /** A screen to open straight away — e.g. the Document Files view for the span asked for. */
  navigate?: string;
  /**
   * WHO SHOULD ANSWER THIS (REQUIREMENTS §72). The plant asked why the
   * assistant still worked with the internet off: because everything here was
   * tried before the model. Now the MODEL answers the questions, and only
   * these stay here:
   *
   *   "scope"     a message that cannot be about this system. Declined here,
   *               instantly, and never sent anywhere.
   *   "identity"  "are you a real person?" — the honest answer is never the
   *               model's to improvise.
   *   "greeting"  hello, thank you, what can you do: the opening Mitra asks
   *               first, with its buttons (§67). A round trip to say hello
   *               would make the assistant feel slower, not cleverer.
   *
   * Anything else is a "reply" (the default): the app CAN answer it from its
   * own tables, and does when the model cannot be reached — said so plainly,
   * never passed off as the model's. An answer carrying `navigate` is an
   * action the app performs and is always kept here.
   */
  kind?: "scope" | "identity" | "greeting" | "reply";
}

/**
 * Whether this answer must be given here rather than by the model
 * (REQUIREMENTS §72). An action — anything that opens a screen — counts: the
 * app doing what it was told is not a canned reply.
 */
export function answerStaysLocal(a: LocalAnswer): boolean {
  return !!a.navigate || a.kind === "scope" || a.kind === "identity" || a.kind === "greeting";
}

// OUT OF SCOPE — this assistant answers about this record system and nothing
// else. The model is told the same, in far more detail (the SCOPE block in
// backend/assistant.ts) and is what actually catches the general run of
// off-topic messages; these few patterns are the ones that could not
// conceivably be about the plant's paperwork, so they are declined here
// instantly, without a network round trip or a token spent.
//
// Deliberately tiny and unambiguous. A pattern that might also fit a real
// question about the work does NOT belong here — "treatment", "recipe",
// "translate" (the F/QC/13 sheet is in Gujarati) and "weather" on its own
// (it drives pest activity) are all left to the model on purpose. A false
// positive here would refuse a legitimate question, which is far worse than
// spending one model call to decline a general one.
const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(tell|crack|say)\s+(me\s+)?(a|an|another)?\s*joke\b/i,
  /\bmake me laugh\b/i,
  /\b(write|compose|draft|give me)\s+(me\s+)?(a|an)?\s*(poem|song|story|essay|haiku|rap|novel|screenplay|shayari)\b/i,
  /\b(what'?s|how'?s|hows)\s+the\s+weather\b/i,
  /\bweather\s+(today|tomorrow|forecast)\b/i,
  /\b(cricket|football|ipl|world cup|olympics)\b/i,
  /\blatest news\b/i,
  /\bwho\s+is\s+the\s+(president|prime minister|king|queen|richest)\b/i,
  /\b(what'?s|what is)\s+the\s+capital\s+of\b/i,
  // A message that is nothing but arithmetic — "what is 27 * 4?".
  /^\s*(what\s+is|what'?s|calculate|solve)\s+[\d\s+\-*/x×÷().]+\??\s*$/i,
];

// Exported so the floating widget can decline an off-topic message even when
// a record is open (where it otherwise treats free text as data to fill in).
export function offTopicReply(message: string): LocalAnswer | null {
  const text = message.trim();
  if (!OFF_TOPIC_PATTERNS.some((re) => re.test(text))) return null;
  return {
    kind: "scope",
    reply: t("ai.offTopic"),
    chips: [
      { label: t("ai.chip.dueToday"), action: { type: "navigate", route: `/day/${todayISO()}` }, tone: "primary" },
      { label: t("ai.chip.pestControl"), action: { type: "navigate", route: "/pest-control" } },
      { label: t("ai.chip.monthReports"), action: { type: "navigate", route: "/reports" } },
    ],
  };
}

const SUGGESTION_IDS = ["due", "tomorrow", "nextHoliday", "adjustment", "reports", "rat", "daily", "rodent", "range"] as const;

// Read at render time, not module load, so the questions are in whichever
// language is selected now.
export function suggestedPrompts(): { title: string; text: string }[] {
  return SUGGESTION_IDS.map((id) => ({ title: t(`sugg.${id}.title`), text: t(`sugg.${id}.text`) }));
}

// Mitra's own small talk (REQUIREMENTS §50) — deliberately narrow, so a real
// question about the work never lands here. "Who are you" and its kin are
// answered by name and honestly; a bare greeting or thanks is answered warmly.
const IDENTITY_RE =
  /\b(?:who\s+are\s+you|what(?:'?s| is)\s+your\s+name|are\s+you\s+(?:a\s+)?(?:real|human|person|bot|robot|machine|an?\s+ai|ai)|are\s+you\s+there|am\s+i\s+(?:talking|speaking|chatting)\s+(?:to|with)\s+(?:a\s+)?(?:real\s+)?(?:person|human|bot|machine))\b/i;
const GREETING_RE = /^(?:hi+|hey+|hello+|hlo|helo|namaste|namaskar|jai\s+shree\s+krishna|kem\s+cho|good\s+(?:morning|afternoon|evening))\b[\s!.,]*$/i;
const THANKS_RE = /^(?:thanks?|thank\s+you|thx|ty|shukriya|aabhar|dhanyavad|great|nice|perfect|well\s+done)\b[\s!.,]*$/i;
const CAPABILITY_RE = /\b(?:what\s+can\s+you\s+do|what\s+do\s+you\s+do|how\s+can\s+you\s+help|what\s+are\s+you\s+for|what\s+all\s+can\s+you\s+do)\b/i;

const WEEKDAY_RE = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\b/i;
// Deliberately narrow: bare words like "closed" or "adjustment" also occur in
// complaint / trap-position talk ("is the complaint closed today?", "I made an
// adjustment to the box") and must reach the model, not the calendar.
const HOLIDAY_RE = /\b(holiday|holidays|weekly[ -]?off|off[ -]?day|day[ -]?off|working day|adjustment (?:day|days|date|dates)|leave calendar|non-?working day)\b/i;
const ADJUSTMENT_RE = /\badjustment (?:day|days|date|dates)\b/i;
const NEXT_RE = /\b(next|upcoming|coming up|coming|list|calendar)\b/i;
const PAST_RE = /\b(last|previous|past)\b/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function weekdayIndex(word: string): number {
  const w = word.toLowerCase().slice(0, 3);
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(w);
}

// "today", "tomorrow", "day after tomorrow", "yesterday", a weekday name
// ("this Thursday", "next Friday"), or an explicit date (ISO, dd-mm-yy as the app writes it, dd-mm-yyyy,
// dd/mm/yyyy, "12 Nov", "12th November 2026").
function parseDateRef(text: string, today: string): { date: string; phrase: string } | null {
  const lower = text.toLowerCase();
  if (/\bday after tomorrow\b/.test(lower)) return { date: addDays(today, 2), phrase: "The day after tomorrow" };
  if (/\btomorrow\b/.test(lower)) return { date: addDays(today, 1), phrase: "Tomorrow" };
  if (/\byesterday\b/.test(lower)) return { date: addDays(today, -1), phrase: "Yesterday" };
  if (/\btoday\b/.test(lower)) return { date: today, phrase: "Today" };

  // A date that doesn't exist ("31-02-2026") is no date at all: built as-is
  // it rolled over, and the answer was about 3 March.
  const iso = lower.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    if (!isValidYMD(Number(iso[1]), Number(iso[2]), Number(iso[3]))) return null;
    return { date: `${iso[1]}-${iso[2]}-${iso[3]}`, phrase: formatDisplayDate(`${iso[1]}-${iso[2]}-${iso[3]}`) };
  }
  const dmy = lower.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
  if (dmy) {
    if (!isValidYMD(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]))) return null;
    const date = `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
    return { date, phrase: formatDisplayDate(date) };
  }
  // 24-10-26, 24/10/26: the app's own way of writing a date (REQUIREMENTS §124); a dot is never a two-figure year's.
  const dmy2 = lower.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2})\b/);
  if (dmy2) {
    const year = twoFigureYear(Number(dmy2[3]), today);
    if (!isValidYMD(year, Number(dmy2[2]), Number(dmy2[1]))) return null;
    const date = `${year}-${pad2(Number(dmy2[2]))}-${pad2(Number(dmy2[1]))}`;
    return { date, phrase: formatDisplayDate(date) };
  }
  const dMonHit = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?\b/);
  // "Which 2 may break down first?" is not 2 May (see MAY_AS_MONTH).
  const verbMay = !!dMonHit && !dMonHit[3] && dMonHit[0].endsWith("may") && MAY_VERB_AFTER.test(lower.slice((dMonHit.index ?? 0) + dMonHit[0].length));
  const dMon = verbMay ? null : dMonHit;
  if (dMon) {
    const year = dMon[3] ? Number(dMon[3]) : fromISODate(today).getFullYear();
    if (!isValidYMD(year, MONTHS.indexOf(dMon[2]) + 1, Number(dMon[1]))) return null;
    const date = `${year}-${pad2(MONTHS.indexOf(dMon[2]) + 1)}-${pad2(Number(dMon[1]))}`;
    return { date, phrase: formatDisplayDate(date) };
  }
  const wd = lower.match(WEEKDAY_RE);
  if (wd) {
    const target = weekdayIndex(wd[1]);
    const todayDow = fromISODate(today).getDay();
    if (PAST_RE.test(lower)) {
      // "last Thursday" = the most recent one strictly before today.
      const behind = (todayDow - target + 7) % 7 || 7;
      const date = addDays(today, -behind);
      return { date, phrase: `Last ${WEEKDAY_LONG[target]}, ${formatDisplayDate(date)}` };
    }
    let ahead = (target - todayDow + 7) % 7;
    if (/\bnext\b/.test(lower) && ahead === 0) ahead = 7;
    const date = addDays(today, ahead);
    return { date, phrase: ahead === 0 ? `Today (${WEEKDAY_LONG[target]})` : `${/\bnext\b/.test(lower) ? "Next " : "This "}${WEEKDAY_LONG[target]}, ${formatDisplayDate(date)}` };
  }
  return null;
}

function holidayChips(): Chip[] {
  const chips: Chip[] = [{ label: t("ai.chip.calendar"), action: { type: "navigate", route: "/calendar" } }];
  // Master Data is the super admin's, and the testing accounts' (engine/masterDataAccess.ts, 28-Oct-2026): nobody else is
  // offered it. (With nobody signed in - the tests, the engine host - it is offered as before.)
  const person = accessAccount();
  if (!person || mayOpenMasterData(person)) chips.push({ label: t("ai.chip.holidayMaster"), action: { type: "navigate", route: "/master-data" } });
  return chips;
}

function listUpcoming(today: string, limit: number): string {
  const master = masterRepository.get();
  const items = upcomingHolidays(today, master, limit, 400);
  const off = WEEKDAY_LONG[weeklyOffDay(master)];
  if (items.length === 0) return `There are no festival holidays or adjustment days on the leave calendar in the coming months — only the usual weekly off every ${off} (next one ${formatDisplayDate(nextWeeklyOff(addDays(today, 1), master))}).`;
  const lines = items.map((i) => `• ${formatDisplayDate(i.date)} (${i.weekday.slice(0, 3)}) — ${i.kind === "adjustment" ? `adjustment day${i.name ? ` for ${i.name}` : ""} (working ${i.weekday})` : i.name}`);
  return `Coming up on the Gujarat Print Pack Leave Calendar:\n${lines.join("\n")}\nThe weekly off is every ${off}; the next one is ${formatDisplayDate(nextWeeklyOff(addDays(today, 1), master))}.`;
}

function listAdjustmentDays(today: string): string {
  const master = masterRepository.get();
  const all = (master.adjustmentDays ?? []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  if (all.length === 0) return "No adjustment days are set up in Master Data → Holidays.";
  const upcoming = all.filter((a) => a.date >= today);
  const show = upcoming.length ? upcoming : all;
  const off = WEEKDAY_LONG[weeklyOffDay(master)];
  const lines = show.map((a) => {
    const info = dayInfo(a.date, master);
    return `• ${formatDisplayDate(a.date)} (${info.weekday.slice(0, 3)})${a.forHoliday ? ` — for ${a.forHoliday}` : ""}${a.note ? ` — ${a.note}` : ""}`;
  });
  return `${upcoming.length ? "Upcoming adjustment days" : "Adjustment days this year"} — everyone reports to the company on these ${off}s, so records are due as on any working day:\n${lines.join("\n")}`;
}

// ---------------------------------------------------------------------------
// "documents of <document/module> from <date> to <date>" — enumerate exactly
// the records due in the named span, not a whole month unless that's what
// was asked. Two independent recognisers feed this: which document(s) the
// message names (matchDocuments) and what date span it names
// (parseDateRange) — both must find something, or this stays silent and the
// message goes to the model like anything else.

/**
 * What a person says to name ONE of F/QC/17's two documents by its scale's length — "300 mm ruler verification", "ruler
 * verification 300 mm", "the 600mm measuring scale" (REQUIREMENTS §117). Each is longer than the words both documents
 * answer to, and the longer alias wins (matchDocuments), so a length said names its own document and the bare words
 * still name both.
 */
function rulerScaleAliases(mm: string): string[] {
  return [`${mm} mm`, `${mm}mm`].flatMap((len) => [
    `${len} ruler verification`,
    `${len} ruler`,
    `${len} measuring scale`,
    `${len} measuring scale verification`,
    `${len} scale ruler`,
    `ruler verification ${len}`,
    `ruler verification record ${len}`,
    `ruler calibration ${len}`,
    `ruler ${len}`,
    `measuring scale ${len}`,
  ]);
}

// Longer/more specific phrases are matched with the same weight as short
// ones (all via word-boundary regex against the whole message) — a message
// can name more than one, e.g. "rat and mice", which is fine: their ids just
// both go into the result set.
// Exported for engine/historyDigest.ts, which reads a question about history
// (REQUIREMENTS §75) with the very words this table knows.
export const DOC_KEYWORDS: { id: string; aliases: string[] }[] = [
  { id: "daily-pest-monitoring", aliases: ["daily pest control monitoring", "daily pest monitoring", "daily monitoring record", "daily monitoring", "f/hr/17", "daily report"] },
  { id: "fly-catcher", aliases: ["fly catcher", "flycatcher", "f/hr/18"] },
  { id: "service-report-rodent", aliases: ["rat / mice", "rat and mice", "rat & mice", "rodent control service", "rodent service", "rat report", "mice report", "rat", "mice", "rodent"] },
  { id: "service-report-general", aliases: ["general pest control", "general pest service", "ants and cockroaches", "cockroach", "cockroaches", "ants", "ant"] },
  { id: "service-report-fly", aliases: ["fly control service", "fly control services", "fly service"] },
  {
    id: "gap-inspection",
    aliases: ["internal inspection", "capa internal", "internal capa", "gap report", "gap analysis", "inspection finding", "inspection findings", "inspection findings report", "inspection report", "findings report"],
  },
  {
    id: "capa-customer-complaint",
    aliases: ["customer complaint", "capa external", "external capa", "external complaint", "f/mkt/05", "complaint checklist", "complaint handling checklist", "complaint"],
  },
  {
    id: "capa-complaint-ack",
    aliases: ["complaint acknowledgement", "complaint acknowledgment", "acknowledgement report", "acknowledgment report", "qa-caf", "qa caf", "caf report"],
  },
  { id: "pest-responsibilities", aliases: ["responsibilities of pest control", "responsibilities document", "pest responsibilities", "responsibilities"] },
  { id: "service-agreement", aliases: ["service agreement", "service provider agreement", "pest control agreement", "agreement"] },
  { id: "training-record", aliases: ["training record", "training"] },
  { id: "qc-viscosity", aliases: ["adhesive viscosity", "viscosity record", "f-qc-30", "viscosity"] },
  { id: "qc-adhesive-mixing", aliases: ["adhesive mixing", "mixing ratio", "f-qc-32"] },
  // The three temperature records, F-QC-40.A, .B and .C (REQUIREMENTS §111, part 8): "temperature monitoring" and the
  // number without its letter name all three, and Mitra asks which; each one's own words name it alone.
  { id: "qc-temperature", aliases: ["hot room temperature", "hot room temperature monitoring", "temperature monitoring"] },
  {
    id: "qc-temperature-humidity",
    aliases: [
      "temperature monitoring",
      "temperature and humidity",
      "temperature & humidity",
      "temperature and humidity monitoring",
      "temperature & humidity monitoring",
      "humidity monitoring",
      "printing area temperature",
      "ink kitchen temperature",
      "ware house temperature",
      "warehouse temperature",
    ],
  },
  { id: "qc-temperature-sleeve", aliases: ["temperature monitoring", "sleeve division temperature", "sleeve division temperature monitoring", "sleeve temperature"] },
  // F-QC-41 (REQUIREMENTS §410).
  {
    id: "qc-curing-time",
    aliases: ["sb laminates - curing time duration monitoring record", "curing time duration monitoring record", "curing time monitoring record", "curing time duration", "curing time", "f-qc-41"],
  },
  // F/QC/42 (REQUIREMENTS §341).
  { id: "qc-portable-items", aliases: ["list of portable items & its monitoring record", "list of portable items", "portable items", "portable item", "f/qc/42"] },
  // THE PRODUCTION MODULE (REQUIREMENTS §91). Each format is found by its whole name, so a name typed in full beats
  // every shorter word inside it ("pouching" is F/QC/37's, "slitting" F/QC/35's): only the longest alias a
  // document matches is weighed, and a longer one that contains another's wins. The words three of them share
  // ("alc report", "alc & production", "daily issue & return of sharp metal object", "manual cutter", "blade
  // change record", "lamination production") are given to each of them, so Mitra asks which rather than guessing.
  // Never "slitting line clearance" (F/QC/15-E's) nor a bare "razor blade record" (F/STR/02's).
  {
    id: "prd-alc-production",
    aliases: [
      "solvent base lamination - alc & production report",
      "solvent base lamination alc & production report",
      "solvent base lamination alc",
      "sb lamination alc",
      "sb lamination logbook",
      "lamination alc & production",
      "lamination alc report",
      "lamination alc",
      "lamination logbook",
      "lamination production",
      "alc production",
      "alc & production",
      "alc report",
      "f-prd-18",
    ],
  },
  {
    id: "prd-process-parameter",
    aliases: [
      "solvent base lamination - process parameter record",
      "solvent base lamination process parameter record",
      "sb lamination process parameter",
      "lamination process parameter",
      "lamination production",
      "process parameter record",
      "process parameter",
      "f-prd-19",
    ],
  },
  {
    id: "prd-slitting-alc",
    aliases: [
      "slitting - alc & production report",
      "slitting alc & production report",
      "slitting alc and production report",
      "slitting alc & production",
      "slitting alc production",
      "slitting alc report",
      "slitting alc",
      "slitting production report",
      "slitting production logbook",
      "slitting logbook",
      "slitting production",
      "alc production",
      "alc & production",
      "alc report",
      "f-prd-20",
    ],
  },
  {
    id: "prd-pouching-line-clearance",
    aliases: [
      "area line clearance report - pouching",
      "area line clearance report pouching",
      "area line clearance record - pouching",
      "area line clearance record pouching",
      "area line clearance pouching",
      "line clearance report pouching",
      "line clearance record pouching",
      "line clearance pouching",
      "pouching line clearance",
      "pouching area line clearance",
      "pouching machine line clearance",
      "f/prd/21",
    ],
  },
  {
    id: "prd-doctoring-alc",
    aliases: [
      "doctoring - alc & production report",
      "doctoring alc & production report",
      "doctoring alc and production report",
      "doctoring alc & production",
      "doctoring alc production",
      "doctoring alc report",
      "doctoring alc",
      "doctoring production report",
      "doctoring production logbook",
      "doctoring logbook",
      "doctoring production",
      "doctoring",
      "alc production",
      "alc & production",
      "alc report",
      "f-prd-26",
    ],
  },
  // The sleeve section's four logbooks (REQUIREMENTS §327): named by their own machine, never by "slitting logbook" alone,
  // which is F-PRD-20's, nor by "sleeve cutting", which is the shrink sleeve cutting line clearance's.
  { id: "prd-seaming-logbook", aliases: ["seaming logbook", "seaming log book", "sleeve seaming logbook", "sleeve seaming", "seaming", "f-prd-06"] },
  { id: "prd-cutting-logbook", aliases: ["cutting logbook", "cutting log book", "sleeve cutting logbook", "f-prd-07"] },
  { id: "prd-rewinding-logbook", aliases: ["rewinding logbook", "rewinding log book", "sleeve rewinding logbook", "sleeve rewinding", "rewinding", "f-prd-27"] },
  {
    id: "prd-sleeve-slitting-logbook",
    aliases: ["slitting logbook (sleeve", "sleeve slitting logbook", "slitting logbook sleeve", "sleeve slitting log book", "sleeve slitting", "f-prd-28"],
  },
  // The formats added from the owner's Drive (REQUIREMENTS §332): each by its own title, never by a word another document is
  // named by ("scissor" stays F/PRD/10's, "slitting" F-PRD-20's).
  {
    id: "prd-ss-adhesive-mixing",
    aliases: ["shrink sleeve adhesive mixing ratio record", "adhesive mixing ratio record (sleeve", "sleeve adhesive mixing", "shrink sleeve adhesive", "glue mixing", "gluing adhesive mixing ratio", "f/prd/30", "f-prd-30"],
  },
  { id: "prd-ink-formulation", aliases: ["ink formulation record", "ink formulation", "ink formula", "ink formulas", "f-prd-17"] },
  {
    id: "prd-surgical-blade",
    aliases: ["surgical blade ( used on slitting machine blade holder) monitoring record", "surgical blade monitoring record", "surgical machine blade change record", "surgical blade", "surgical blades", "f/prd/11"],
  },
  {
    id: "prd-sharp-object-issue",
    aliases: [
      "daily issue & return of sharp metal object (scisssor / manual cutter) monitoring record",
      "daily issue & return of sharp metal object (scissor / manual cutter) monitoring record",
      "daily issue & return of sharp metal object (scisssor / manual cutter",
      "daily issue & return of sharp metal object (scissor / manual cutter",
      "sharp metal object daily issue & return monitoring record",
      "sharp metal object daily issue & return",
      "sharp metal object daily issue and return",
      "scisssor / manual cutter",
      "scissor / manual cutter",
      "scissor and manual cutter",
      "scissor & manual cutter",
      "scissor issue & return",
      "scissor issue and return",
      "scissor and cutter issue",
      "scissor",
      "daily issue & return of sharp metal object",
      "daily issue and return of sharp metal object",
      "daily issue & return",
      "daily issue and return",
      "manual cutter",
      "f/prd/10",
    ],
  },
  {
    id: "prd-pouching-cutter-issue",
    aliases: [
      "daily issue & return of sharp metal object (manual cutter) monitoring record - all pouching section",
      "daily issue & return of sharp metal object (manual cutter) monitoring record",
      "daily issue & return of sharp metal object (manual cutter",
      "manual cutter daily issue & return monitoring record",
      "manual cutter daily issue & return",
      "manual cutter daily issue and return",
      "manual cutter issue & return",
      "manual cutter issue and return",
      "manual cutter monitoring record",
      "manual cutter record",
      "pouching section manual cutter",
      "pouching manual cutter",
      "all pouching section",
      "daily issue & return of sharp metal object",
      "daily issue and return of sharp metal object",
      "daily issue & return",
      "daily issue and return",
      "manual cutter",
      "f/prd/23",
    ],
  },
  {
    id: "prd-pouch-scissor-issue",
    aliases: [
      "daily scissor issue & return integrity monitoring record - pouching department",
      "daily scissor issue & return integrity monitoring record",
      "daily scissor issue and return integrity monitoring record",
      "scissor integrity monitoring record",
      "pouching scissor",
      "pouching department scissor",
      "f/prd/10a",
      "f-prd-10a",
      "prd 10a",
    ],
  },
  {
    id: "prd-pouch-safety-cutter-issue",
    aliases: [
      "daily safety cutter issue & return integrity monitoring record - pouching department",
      "daily safety cutter issue & return integrity monitoring record",
      "daily safety cutter issue and return integrity monitoring record",
      "safety cutter integrity monitoring record",
      "pouching safety cutter",
      "safety cutter issue",
      "f/prd/10b",
      "f-prd-10b",
      "prd 10b",
    ],
  },
  {
    id: "prd-pouching-blade",
    aliases: [
      "razor blade ( used on - laminated films - pouching machine blade holder) monitoring record",
      "razor blade (used on - laminated films - pouching machine blade holder) monitoring record",
      "laminated films - pouching machine blade holder",
      "pouching machine blade holder",
      "pouching machine razor blade",
      "pouching machine blade",
      "pouching razor blade",
      "pouching blade record",
      "pouching blade change",
      "blade change record - all pouching machine",
      "blade change record all pouching machine",
      "all pouching machine",
      "pouching blade change record",
      "blade change record",
      "f/prd/22",
    ],
  },
  {
    id: "prd-label-sleeve-blade",
    aliases: [
      "razor blade stock & monitoring record (used on - label & sleeve section slitting machines)",
      "razor blade stock & monitoring record (used on - lable & sleeve section slitting machines)",
      "razor blade stock & monitoring record",
      "razor blade stock and monitoring record",
      "razor blade stock",
      "label & sleeve razor blade",
      "label and sleeve razor blade",
      "label & sleeve blade",
      "label and sleeve blade",
      "label & sleeve section slitting machines",
      "label and sleeve section slitting machines",
      "f/prd/12",
      "f-prd-12",
    ],
  },
  {
    id: "prd-slitting-blade",
    aliases: [
      "razor blade ( used on - laminated film's slitting machine blade holder) monitoring record",
      "razor blade (used on - laminated film's slitting machine blade holder) monitoring record",
      "laminated film's slitting machine blade holder",
      "slitting machine blade holder",
      "slitting machine razor blade",
      "slitting machine blade",
      "slitting razor blade",
      "slitting blade record",
      "slitting blade change",
      "razor blade change record - laminated films slittig machine",
      "laminated films slittig machine",
      "slittig machine",
      "razor blade change record",
      "slitting blade change record",
      "blade change record",
      "f/prd/24",
    ],
  },
  { id: "qc-inspection-pouching", aliases: ["pouching inspection", "pouching process", "f/qc/37", "pouching"] },
  // Never a bare "solvent base lamination": the Lamination module's two records are named that way too.
  { id: "qc-inspection-sb-lamination", aliases: ["solvent base lamination film", "solvent based lamination film", "sb lamination film", "sb film inspection", "f/qc/36"] },
  { id: "qc-inspection-slitting", aliases: ["slitting inspection", "f/qc/35", "slitting"] },
  { id: "qc-inspection-printed-film", aliases: ["printed film inspection", "printed film", "f/qc/34"] },
  { id: "qc-inprocess-printing", aliases: ["in process quality control", "in-process quality control", "in process printing", "f/qc/13"] },
  { id: "qc-weight-scale-calibration", aliases: ["weight scale calibration", "weighing balance", "weight scale", "weighing scale", "f/qc/12"] },
  { id: "qc-gsm-plate-calibration", aliases: ["gsm cutting plate", "cutting plate", "gsm plate", "f/qc/11"] },
  // F/QC/17 (REQUIREMENTS §111, part 8): never a bare "scale", which is F/QC/12's weighing scale. Two documents hold it
  // (§117, 17-Oct-2026): the 600 mm scale's and the 300 mm scale's. The words both answer to name both, and Mitra asks
  // which; a scale's length said with them ("300 mm ruler verification") names its own, because the longer alias wins.
  {
    id: "qc-ruler-verification",
    aliases: [
      "ruler verification",
      "ruler internal verification",
      "ruler calibration",
      "measuring scale",
      "measuring scale verification",
      "scale ruler",
      "scale (ruler)",
      "ruler record",
      ...rulerScaleAliases("600"),
    ],
  },
  { id: "qc-ruler-verification-300", aliases: ["ruler verification", "ruler internal verification", "ruler calibration", "measuring scale", "measuring scale verification", "scale ruler", "scale (ruler)", "ruler record", ...rulerScaleAliases("300")] },
  // Quality Control's formats supplied on 18-Sep-2026 (REQUIREMENTS §57). Every
  // one is also found by its format number, which needs no alias at all
  // (engine/formatNumbers.ts) — these are the words people say instead.
  { id: "qc-bopp-film", aliases: ["bopp film", "bopp", "inspection record bopp", "f/qc/01"] },
  // Never "lamination grade film inspection" (F/QC/35's title says it too) nor "incoming film inspection" (F/QC/01 and /05 are incoming films).
  { id: "qc-incoming-lamination-film", aliases: ["incoming lamination grade film", "incoming lamination film", "f/qc/33"] },
  { id: "qc-corrugated-box", aliases: ["corrugated box inspection", "corrugated box", "box inspection", "f/qc/02"] },
  { id: "qc-label-stock", aliases: ["label stock", "label stock inspection", "f/qc/03"] },
  { id: "qc-paper-core", aliases: ["paper core", "core inspection", "f/qc/04"] },
  { id: "qc-pvc-pet-film", aliases: ["pvc film", "pet film", "pvc pet film", "sleeve film inspection", "f/qc/05"] },
  { id: "qc-offset-ink", aliases: ["offset ink", "f/qc/18"] },
  { id: "qc-duplex-board", aliases: ["duplex board", "f/qc/19"] },
  { id: "qc-kraft-paper", aliases: ["kraft paper", "white top liner", "f/qc/20"] },
  { id: "qc-flexo-ink", aliases: ["flexo ink", "f/qc/21"] },
  { id: "qc-lamination-adhesive-inspection", aliases: ["lamination film adhesive", "lamination adhesive inspection", "adhesive inspection"] },
  { id: "qc-side-pasting-adhesive", aliases: ["side pasting adhesive", "f/qc/22"] },
  { id: "qc-starch-powder", aliases: ["corrugation starch powder", "starch powder", "f/qc/23"] },
  { id: "qc-sheet-pasting-powder", aliases: ["sheet pasting powder", "pasting powder", "f/qc/24"] },
  { id: "qc-line-clearance-printing", aliases: ["line clearance printing", "printing line clearance", "f/qc/15-a"] },
  { id: "qc-line-clearance-punching", aliases: ["line clearance punching", "punching line clearance", "punching clearance", "f/qc/15-b"] },
  { id: "qc-line-clearance-qc-machine", aliases: ["line clearance qc machine", "qc machine inspection clearance", "f/qc/15-c"] },
  { id: "qc-line-clearance-qc-manual", aliases: ["line clearance qc manual", "qc manual inspection clearance", "f/qc/15-d"] },
  { id: "qc-line-clearance-slitting", aliases: ["line clearance slitting", "slitting line clearance", "f/qc/15-e"] },
  { id: "qc-line-clearance-sleeve-gluing", aliases: ["line clearance sleeve gluing", "shrink sleeve gluing clearance", "f/qc/15-f"] },
  { id: "qc-line-clearance-sleeve-cutting", aliases: ["line clearance sleeve cutting", "shrink sleeve cutting clearance", "f/qc/15-g"] },
  { id: "qc-line-clearance-materials", aliases: ["line clearance materials", "materials line clearance", "line clearance checklist"] },
  { id: "qc-line-clearance-quality", aliases: ["line clearance quality", "quality line clearance", "quality clearance checklist"] },
  { id: "qc-calibration-master-list", aliases: ["master list of calibration", "calibration instruments", "calibration master list", "f/qc/08"] },
  { id: "qc-coa-label", aliases: ["coa label", "certificate of analysis label", "label coa", "f/qc/06"] },
  { id: "qc-coa-sleeve", aliases: ["coa sleeve", "certificate of analysis sleeve", "shrink sleeve coa", "f/qc/07"] },
  { id: "qc-coa-corrugated", aliases: ["coa corrugated", "corrugated box coa", "corrugated box analysis", "f/qc/25"] },
  { id: "qc-obsolete-artwork", aliases: ["obsolete artwork", "register of obsolete artwork", "artwork register", "shade card record", "f/qc/16"] },
  { id: "qc-printing-aids-destruction", aliases: ["destruction record", "printing aids destruction", "printing aids"] },
  { id: "qc-camera-challenge-test", aliases: ["camera challenge", "camera challenge test", "defect detection", "defect detection system"] },
  { id: "qc-tolerance-card-nivea", aliases: ["tolerance card", "beiersdorf", "nivea tolerance card"] },
  // F-QC-14's three sheets (REQUIREMENTS §111, §465): "test reliability" alone names them all, and Mitra asks which.
  { id: "qc-test-reliability-label", aliases: ["test reliability", "test reliability record", "label test reliability", "test reliability label", "reliability record label"] },
  { id: "qc-test-reliability-sleeve", aliases: ["test reliability", "test reliability record", "sleeve test reliability", "test reliability sleeve", "reliability record sleeve"] },
  { id: "qc-test-reliability-pouch", aliases: ["test reliability", "test reliability record", "pouch test reliability", "test reliability pouch", "reliability record pouch"] },
  { id: "qc-analysis-report", aliases: ["analysis report", "psl analysis", "psl analysis report", "f/qc/29"] },
  { id: "qc-utility-test-report", aliases: ["utility test report", "utility test", "freeze desiccator oven"] },
  { id: "qc-minutes-of-meetings", aliases: ["minutes of meetings", "minutes of meeting", "meeting minutes", "mom"] },
  // QC's Statements of Compliance, F/QC-09, F/QC-38 and F/QC-10 (REQUIREMENTS §111): each by the words people use for
  // it, never one for another; "statement of compliance" alone names them all, and Mitra asks which.
  {
    id: "soc-labels",
    aliases: ["statement of compliance labels", "statement of compliance for labels", "statement of compliance pressure labels", "soc labels", "soc label", "soc for labels", "label soc", "pressure label soc", "soc pressure labels"],
  },
  {
    id: "soc-flexible-packaging",
    aliases: [
      "statement of compliance flexible packaging", "statement of compliance for flexible packaging", "statement of compliance pouches", "soc flexible packaging",
      "soc pouch", "soc pouches", "soc for pouches", "pouch soc", "soc film", "flexible packaging soc", "soc rolls",
    ],
  },
  {
    id: "soc-shrink-sleeves",
    aliases: [
      "statement of compliance shrink sleeves", "statement of compliance for shrink sleeves", "statement of compliance shrink sleeve", "statement of compliance sleeves",
      "soc shrink sleeve", "soc shrink sleeves", "soc sleeve", "soc sleeves", "soc for sleeves", "sleeve soc", "shrink sleeve soc",
    ],
  },
  // Human Resources — the sixteen F/HR formats (REQUIREMENTS §46).
  { id: "hr-competence-criteria", aliases: ["personnel competence criteria", "competence criteria", "qualification and experience", "qualification & experience", "f/hr/02"] },
  { id: "hr-competence", aliases: ["personal competence", "competence record", "competence records", "competence chart", "f/hr/01", "competence"] },
  { id: "hr-skill-matrix", aliases: ["skill matrix", "operator skill", "skill status", "f/hr/03"] },
  { id: "hr-pre-employment-health", aliases: ["pre-employment", "pre employment", "medical health declaration", "medical declaration", "f/hr/04"] },
  { id: "hr-induction-staff", aliases: ["staff induction", "induction staff", "induction record staff", "f/hr/05"] },
  { id: "hr-induction-operators", aliases: ["operator induction", "operators induction", "induction operators", "induction training record", "induction training", "induction", "f/hr/06"] },
  { id: "hr-job-responsibility", aliases: ["job responsibility", "job responsibilities", "responsibility and authority", "responsibility & authority", "job description", "f/hr/07"] },
  { id: "hr-training-needs", aliases: ["training need identification", "training needs", "training need", "tni", "f/hr/08"] },
  { id: "hr-training-calendar", aliases: ["training plan calender", "training calender", "training calendar", "training plan", "f/hr/09"] },
  { id: "hr-training-imparted", aliases: ["training imparted record", "training imparted", "training attendance", "f/hr/10"] },
  { id: "hr-training-effectiveness", aliases: ["training effectiveness", "effectiveness evaluation", "trainer evaluation", "f/hr/11"] },
  { id: "hr-training-feedback", aliases: ["training feedback", "feedback & evaluation", "feedback and evaluation", "f/hr/12"] },
  { id: "hr-mobile-authorization", aliases: ["mobile authorization", "mobile authorisation", "mobile usage", "mobile handset", "mobile", "f/hr/13"] },
  { id: "hr-visitor-health", aliases: ["visitor health", "visitor declaration", "visitor", "visitors", "f/hr/14"] },
  { id: "hr-gmp-checklist", aliases: ["gmp inspection", "gmp checklist", "gmp check list", "prp check list", "prp checklist", "monthly prp", "gmp", "f/hr/19"] },
  { id: "hr-psc-survey", aliases: ["product safety culture survey", "culture survey", "psc survey", "safety culture", "f/hr/20"] },
  { id: "hr-psc-survey-analysis", aliases: ["culture survey analysis", "survey analysis", "psc analysis", "f/hr/21"] },
  { id: "hr-hygiene-report", aliases: ["hygiene inspection", "hygiene report", "personal hygiene", "sanitation", "hygiene", "frisking", "f/hr/22"] },
  // The two cleaning records (REQUIREMENTS §86) — never a bare "cleaning", which F/MNT/04 and the fly catcher record say too.
  { id: "hr-daily-cleaning", aliases: ["daily cleaning record", "daily cleaning", "floor cleaning", "dry and wet mopping", "dry & wet mopping", "mopping record", "f/hr/15"] },
  { id: "hr-monthly-cleaning", aliases: ["monthly cleaning record", "monthly cleaning", "walls and ceiling cleaning", "walls & ceiling cleaning", "glass doors cleaning", "f/hr/16"] },
  // Purchase — the five formats supplied on 23-Sep-2026 (REQUIREMENTS §68).
  // Every one is also found by its format number, which needs no alias
  // (engine/formatNumbers.ts) — these are the words the department says
  // instead. "supplier performance" is the material suppliers' register and
  // "service provider monitoring" the service providers', because those are
  // the two the papers are headed with; a message that says only "performance"
  // is the Performance Scorecard's word and is left to it.
  {
    id: "pur-supplier-registration",
    aliases: ["supplier registration form", "supplier registration", "registration form", "register a supplier", "new supplier form", "f/pur/01"],
  },
  { id: "pur-supplier-audit-report", aliases: ["supplier audit report", "supplier audit", "audit report", "audit a supplier", "f/pur/02"] },
  {
    id: "pur-approved-suppliers",
    aliases: ["list of approved suppliers", "approved suppliers list", "approved suppliers", "approved supplier list", "supplier list", "f/pur/03"],
  },
  // Maintenance (REQUIREMENTS §74), by the words the maintenance team uses.
  // Kept specific on purpose: a bare "master list" is the calibration master
  // list's, "daily" belongs to the pest control daily report, and "schedule"
  // or "cleaning" alone name nothing in particular.
  {
    id: "mnt-equipment-list",
    aliases: ["list of equipments", "list of equipment", "equipment list", "equipments list", "machine list", "list of machines", "equipment master", "machine master", "list of equipments & utilities", "f/mnt/01"],
  },
  { id: "mnt-new-equipment", aliases: ["new equipment installation", "equipment installation report", "new equipment installation report", "installation report", "commissioning record", "new machine installation", "f/mnt/08"] },
  {
    id: "mnt-pm-record",
    aliases: ["preventive maintenance schedule & record", "preventive maintenance record", "pm record", "pm schedule & record", "pm schedule and record", "pm check list", "pm checklist", "f/mnt/02"],
  },
  { id: "mnt-yearly-pm-schedule", aliases: ["yearly preventive maintenance schedule", "yearly pm schedule", "yearly pm plan", "annual pm schedule", "pm plan", "f/mnt/03"] },
  {
    id: "mnt-daily-health",
    aliases: ["daily equipment health", "equipment health status", "equipment health", "machine health", "daily machine health", "machine cleaning record", "daily equipment health status & cleaning record", "f/mnt/04"],
  },
  // The two F/MNT/05 slips (REQUIREMENTS §82) print one number between them, so
  // what names either — "breakdown memo", "breakdown slip", F/MNT/05 — names
  // both, and the answer lists the two for the person to choose; each slip's
  // own title names it alone.
  {
    id: "mnt-breakdown-memo",
    aliases: ["breakdown maintenance memo & post maintenance hygiene record", "post maintenance hygiene record", "post maintenance hygiene", "breakdown maintenance memo", "breakdown memo", "breakdown intimation slip", "breakdown slip", "f/mnt/05"],
  },
  {
    id: "mnt-breakdown-clearance",
    aliases: ["breakdown maintenance memo & hygiene clearance record", "hygiene clearance record", "breakdown maintenance memo", "breakdown memo", "breakdown intimation slip", "breakdown slip", "f/mnt/05"],
  },
  {
    id: "mnt-breakdown-record",
    aliases: ["breakdown record", "equipment breakdown", "equipments breakdown", "breakdown maintenance record", "machine breakdown", "breakdown register", "breakdowns", "breakdown", "f/mnt/06"],
  },
  { id: "mnt-temporary-engineering", aliases: ["temporary engineering log", "temporary engineering record", "temporary engineering", "temp engineering", "f/mnt/07"] },
  {
    id: "mnt-glass-breakage",
    aliases: ["glass breakage", "glass articles", "list of glass articles", "glass breakage monitoring", "brittle plastic", "glass monitoring", "glass and brittle plastic", "f/mnt/09"],
  },
  {
    id: "mnt-wooden-articles",
    aliases: ["list of wooden articles", "wooden article monitoring", "wooden articles", "wooden article", "wooden pallets", "wooden pallet", "f/mnt/10"],
  },
  { id: "mnt-lux-level", aliases: ["lux level", "lux levels", "lux measurement", "lux meter", "light level", "lighting level", "lux", "f/mnt/11"] },
  // System / Management — the PSTL's eighteen F/SYS formats (REQUIREMENTS §76),
  // by the words the product safety team uses. Kept specific: a bare "master
  // list" is the calibration master list's and a bare "audit report" the
  // supplier audit's (F/PUR/02) — "internal audit report" is longer and wins
  // (matchDocuments). "traceability" alone names both traceability tests.
  {
    id: "sys-document-list",
    aliases: ["master list of documents", "master list of document", "controlled documents list", "document master list", "f/sys/01"],
  },
  {
    id: "sys-format-list",
    aliases: ["master list of formats", "master list of formats & records", "master list of formats and records", "retention period", "f/sys/02"],
  },
  {
    id: "sys-document-change",
    aliases: ["document change request", "document change", "change request", "change request note", "approval note", "document change note", "f/sys/03"],
  },
  {
    id: "sys-mrm-record",
    aliases: ["management review meeting", "management review record", "management review", "mrm record", "mrm meeting", "mrm", "f/sys/04"],
  },
  {
    id: "sys-mrm-agenda",
    aliases: ["mrm agenda", "mrm notification", "mrm notice", "management review agenda", "agenda for mrm", "management review notification", "f/sys/04-a"],
  },
  {
    id: "sys-objectives",
    aliases: ["quality & product safety objectives", "quality and product safety objectives", "product safety objectives", "quality objectives", "objectives sheet", "objectives", "f/sys/16"],
  },
  {
    id: "sys-audit-schedule",
    aliases: ["internal audit schedule", "yearly internal audit schedule", "audit schedule", "iqa schedule", "f/sys/05"],
  },
  { id: "sys-audit-plan", aliases: ["internal audit plan", "internal audit schedule & plan", "audit plan", "iqa plan", "f/sys/06"] },
  {
    id: "sys-audit-risk",
    aliases: ["internal audit risk assessment", "audit risk assessment", "internal audit risk", "audit risk", "audit frequency", "f/sys/07"],
  },
  {
    id: "sys-audit-findings",
    aliases: [
      "internal audit findings",
      "internal audit report",
      "audit findings",
      "audit checklist",
      "audit checklist & compliance report",
      "compliance report",
      "observation report",
      "brcgs checklist",
      "f/sys/08",
    ],
  },
  { id: "sys-audit-nc", aliases: ["internal audit nc report", "internal audit nc", "audit nc report", "audit nc", "f/sys/10"] },
  {
    id: "sys-nc-car",
    aliases: ["non conformance & corrective action report", "non-conformance report", "non conformance report", "corrective action report", "non conformance", "non-conformance", "nc & car", "ncr", "f/sys/11"],
  },
  {
    id: "sys-hara-monthly",
    aliases: ["monthly hara verification", "monthly hara", "monthly hara review", "hara verification", "monthly review & hara verification", "hara verification meeting", "f/sys/12"],
  },
  {
    id: "sys-hara-annual",
    aliases: ["annual hara review", "annual hara", "yearly hara review", "yearly hara verification", "yearly hara", "annual hara review & verification", "annual hara review and verification", "hara review", "annual hara verification", "f/sys/20"],
  },
  {
    id: "sys-site-security",
    aliases: ["site security risk assessment", "site security", "security risk assessment", "product defence", "product defense", "food defence", "food defense", "f/sys/17"],
  },
  // F/SYS/18 and F/SYS/19 (REQUIREMENTS §490).
  {
    id: "sys-legal-requirements",
    aliases: ["list of applicable product safety legal requirements", "applicable product safety legal requirements", "product safety legal requirements", "legal requirements", "legal requirement", "f/sys/18"],
  },
  {
    id: "sys-brcgs-participate",
    aliases: ["monthly review of brcgs participate", "brcgs participate protocol", "brcgs participate", "participate review", "brcgs position statement", "f/sys/19"],
  },
  { id: "sys-mock-recall", aliases: ["mock product withdrawal", "mock withdrawal", "mock recall", "product withdrawal", "recall test", "f/sys/13"] },
  { id: "sys-backward-trace", aliases: ["backward traceability", "backward trace", "customer to supplier", "traceability", "f/sys/14"] },
  { id: "sys-forward-trace", aliases: ["forward traceability", "forward trace", "supplier to customer", "traceability", "f/sys/15"] },
  // Marketing (REQUIREMENTS §77). "customer feedback" alone is the form and the
  // analysis needs its word; "complaint" alone stays the complaint checklist
  // (F/MKT/05), so the trend needs "trend" or "pareto".
  { id: "mkt-customer-feedback", aliases: ["customer value added feedback", "customer feedback form", "customer feedback", "value added feedback", "feedback form", "f/mkt/01"] },
  { id: "mkt-feedback-analysis", aliases: ["customer feedback analysis", "feedback analysis", "customer satisfaction index", "satisfaction index", "f/mkt/02"] },
  {
    id: "mkt-complaint-trend",
    aliases: ["customer complaints trend analysis", "customer complaint trend analysis", "complaints trend analysis", "complaint trend analysis", "complaints trend", "complaint trend", "pareto analysis", "pareto", "f/mkt/04"],
  },
  // Store (REQUIREMENTS §71): the stamp put on incoming material paperwork,
  // and the sharp tool register. The store says "blade" and "cutter" far more
  // often than it says the format's own name, so both are aliases, and
  // "incoming material" is deliberately NOT one on its own — Quality Control
  // has thirteen incoming material inspection records, and a bare "incoming
  // material" belongs to them.
  {
    id: "str-incoming-material-vehicle",
    aliases: [
      "incoming material vehicle",
      "incoming material vehicle & condition monitoring record",
      "incoming vehicle check",
      "vehicle and condition monitoring",
      "condition monitoring record",
      "incoming material stamp",
      "vehicle stamp",
      "f/str/01",
    ],
  },
  {
    id: "str-sharp-metal-objects",
    aliases: [
      // The title as printed, its four tools included (REQUIREMENTS §93): the longer phrase is this register,
      // not F/PRD/10, whose "scissor" sits inside it.
      "sharp metal objects (razor blade, scissor, cutter blade, surgical blade) issuance (new) & return (old) record",
      "razor blade, scissor, cutter blade, surgical blade",
      "sharp metal objects",
      "sharp metal object record",
      "sharp tool register",
      "sharp tool",
      "blade issue",
      "blade issuance",
      "issue a blade",
      "cutter blade record",
      "razor blade record",
      "f/str/02",
    ],
  },
  // F/STR/02's register for one tool each, as the owner split it on 01.01.2026 (REQUIREMENTS §332).
  { id: "str-scissor-issuance", aliases: ["scissor blade issuance (new) & return (old) record", "scissor blade issuance", "scissor issuance (new) & return (old)", "scissor issuance", "f/str/02a"] },
  { id: "str-tio2-blade-issuance", aliases: ["tio2 coated blade issuance (new) & return (old) record", "tio2 coated blade issuance", "tio2 coated blade", "tio2 blade", "f/str/02b"] },
  { id: "str-safety-cutter-issuance", aliases: ["safety cutter & blade issuance (new) & return (old) record", "safety cutter & blade issuance", "safety cutter and blade issuance", "safety cutter", "f/str/02c"] },
  // Dispatch (REQUIREMENTS §70): the agreement a transporter signs, and the
  // check on the container before a load goes. "container" and "vehicle
  // inspection" are the words the paper is headed with.
  {
    id: "disp-safe-transporter-agreement",
    aliases: ["safe transporter agreement", "transporter agreement", "safe transportation agreement", "transport agreement", "transporter code of practice", "f/disp/01"],
  },
  {
    id: "disp-container-stuffing",
    aliases: [
      "container stuffing",
      "container stuffing record",
      "vehicle inspection record",
      "vehicle inspection",
      "container inspection",
      "container and vehicle inspection",
      "stuffing record",
      "f/disp/02",
    ],
  },
  // F/DISP/04 (REQUIREMENTS §86): the company's own vehicles, cleaned dry daily and wet weekly.
  {
    id: "disp-vehicle-cleaning",
    aliases: ["vehicle cleaning protocol", "vehicle cleaning record", "vehicle cleaning", "company owned vehicle cleaning", "company vehicle cleaning", "truck cleaning", "f/disp/04"],
  },
  {
    id: "pur-supplier-performance",
    aliases: [
      "supplier performance monitoring",
      "supplier performance",
      "rm & pm supplier performance",
      "rm and pm supplier performance",
      "raw material supplier performance",
      "packing material supplier performance",
      "supplier rating",
      "supplier grade",
      "f/pur/05",
    ],
  },
  {
    id: "pur-service-provider-performance",
    aliases: [
      "service provider performance monitoring",
      "service provider monitoring",
      "service provider performance",
      "service provider rating",
      "f/pur/06",
    ],
  },
];

// The pest control file is a shelf of the Human Resources module, not a module
// (REQUIREMENTS §46): "pest" names that shelf — F/HR/17, F/HR/18, the service
// reports, the training record — and not HR's competence or training registers.
const PEST_FILE_ALIASES = ["pest control", "pest"];

const MODULE_KEYWORDS: { module: string; aliases: string[] }[] = [
  // System / Management as a whole (REQUIREMENTS §76) — reached only when no
  // single F/SYS format was named.
  { module: "System / Management", aliases: ["system module", "sys module", "sys documents", "sys records", "sys formats", "system documents", "system records", "pstl documents", "sys"] },
  { module: "Human Resources", aliases: ["human resources", "hr module", "hr records", "hr documents", "hr"] },
  { module: "Lamination — Quality Control", aliases: ["lamination qc", "lamination quality control", "lamination quality"] },
  // The Production module as a whole (REQUIREMENTS §91), reached only when no single format was named ("lamination
  // production" names its two lamination records, in DOC_KEYWORDS above).
  { module: "Production", aliases: ["production module", "production documents", "production records", "production formats", "production files", "production"] },
  {
    module: "Quality Control — Inspection Records",
    aliases: ["inspection records", "inspection record", "qc inspection", "qc records", "qc record", "qc module", "quality control records", "quality control documents", "quality control module"],
  },
  { module: "CAPA (Corrective & Preventive Action)", aliases: ["capa"] },
  // The Purchase module as a whole (REQUIREMENTS §68) — only reached when the
  // message named no single F/PUR format, so "the supplier audit report" is
  // still that one document and "the purchase documents" is all five.
  { module: "Purchase", aliases: ["purchase module", "purchase documents", "purchase records", "purchasing", "purchase"] },
  // Maintenance, Store and Dispatch as wholes (REQUIREMENTS §74, §71, §70) — Store
  // and Dispatch never had an entry, so "the store documents" found nothing.
  { module: "Maintenance", aliases: ["maintenance module", "maintenance documents", "maintenance records", "maintenance formats", "maintenance"] },
  { module: "Store", aliases: ["store module", "store documents", "store records", "store formats"] },
  { module: "Dispatch", aliases: ["dispatch module", "dispatch documents", "dispatch records", "dispatch formats", "dispatch"] },
  // Marketing as a whole (REQUIREMENTS §77) — reached only when no single F/MKT format was named.
  { module: "Marketing", aliases: ["marketing module", "marketing documents", "marketing records", "marketing formats", "marketing"] },
];

function escapeReg(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function mentionsAny(lower: string, aliases: string[]): boolean {
  return aliases.some((a) => new RegExp(`\\b${escapeReg(a)}\\b`, "i").test(lower));
}
/** The longest alias the message uses, or null. */
function longestMentioned(lower: string, aliases: string[]): string | null {
  const hits = aliases.filter((a) => new RegExp(`\\b${escapeReg(a)}\\b`, "i").test(lower));
  return hits.length ? hits.sort((a, b) => b.length - a.length)[0] : null;
}

// Which document id(s) the message names — a specific document first
// ("daily pest control monitoring record"), falling back to a whole module
// ("pest", "lamination") only when no single document was recognised, so a
// precise request never gets diluted into every document in the module.
// A document named by a longer phrase wins over one named by a word inside
// it: "complaint acknowledgement report" is the acknowledgement report, not
// also the customer complaint checklist.
export function matchDocuments(lower: string): string[] {
  // A format number names its document outright, in any module and however it
  // is written — F/HR/05, f-hr-05, hr 5 (engine/formatNumbers.ts, REQUIREMENTS
  // §52) — and only the person's own departments' documents are found.
  const byNumber = documentsByFormatNumber(lower);
  if (byNumber.length > 0) return byNumber.map((d) => d.id);
  const hits: { id: string; alias: string }[] = [];
  for (const { id, aliases } of DOC_KEYWORDS) {
    const alias = longestMentioned(lower, aliases);
    if (alias) hits.push({ id, alias });
  }
  const ids = new Set(hits.filter((h) => !hits.some((o) => o.id !== h.id && o.alias.length > h.alias.length && o.alias.includes(h.alias))).map((h) => h.id));
  // DOC_KEYWORDS is a hardcoded alias table, so a word can name a document
  // this user's department may not see — nothing above went through the
  // scoped repository. Keeping only the ids that survive a scoped lookup
  // stops the assistant naming, listing or opening another department's
  // document just because the words matched (REQUIREMENTS §40). When the
  // words named nothing visible, the message counts as naming no document at
  // all and goes to the model, rather than being answered out of somebody
  // else's paperwork.
  if (ids.size > 0) return Array.from(ids).filter((id) => documentRepository.getById(id) !== undefined);

  const recordable = documentRepository.getRecordable();
  for (const { module, aliases } of MODULE_KEYWORDS) {
    if (mentionsAny(lower, aliases)) recordable.filter((d) => d.module === module).forEach((d) => ids.add(d.id));
  }
  if (ids.size === 0 && mentionsAny(lower, PEST_FILE_ALIASES)) recordable.filter(isPestFileDocument).forEach((d) => ids.add(d.id));
  if (ids.size === 0 && /\blamination\b/i.test(lower)) {
    // "Lamination" is two shelves: Lamination QC's three registers and the Production module's Lamination section
    // (F-PRD-18 and F-PRD-19), which until REQUIREMENTS §91 was a module whose name began with the word.
    recordable.filter((d) => d.module.startsWith("Lamination") || (d.module === "Production" && d.section === "Lamination")).forEach((d) => ids.add(d.id));
  }
  return Array.from(ids);
}

export interface DateRange {
  from: string;
  to: string;
  label: string;
}

function isValidYMD(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

interface ExplicitDate {
  date: string;
  /** Where in the message it was written — dates come back in this order. */
  pos: number;
  /** Whether the year was written, rather than assumed to be this one. */
  yearGiven: boolean;
}

// Every explicit calendar date named in the message (ISO, dd-mm-yy, dd-mm-yyyy,
// "1 January[ 2026]", "January 1[, 2026]"), deduplicated, in the order the
// message names them — used for BOTH a two-sided range ("from 1 January to 19
// January" finds both) and a single date ("documents for 5 September" finds
// one, so from===to).
function extractExplicitDates(text: string, yearFallback: number): ExplicitDate[] {
  const out = new Map<string, ExplicitDate>();
  const push = (y: number, m: number, d: number, pos: number, yearGiven: boolean) => {
    if (!isValidYMD(y, m, d)) return;
    const date = `${y}-${pad2(m)}-${pad2(d)}`;
    const prev = out.get(date);
    if (!prev || pos < prev.pos) out.set(date, { date, pos, yearGiven: yearGiven || !!prev?.yearGiven });
  };
  // Shorthand where the month is only stated once for both ends — "1 to 19
  // January", "1-19 January 2026" — checked first so both day numbers get
  // the trailing month attached, not just the second one.
  for (const m of text.matchAll(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:to|-|–|—)\s*(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?\b/gi
  )) {
    const year = m[4] ? Number(m[4]) : yearFallback;
    const mi = MONTHS.indexOf(m[3].toLowerCase()) + 1;
    push(year, mi, Number(m[1]), m.index, !!m[4]);
    push(year, mi, Number(m[2]), m.index + 1, !!m[4]);
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(Number(m[1]), Number(m[2]), Number(m[3]), m.index, true);
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/g)) push(Number(m[3]), Number(m[2]), Number(m[1]), m.index, true);
  for (const m of text.matchAll(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2})\b/g)) push(twoFigureYear(Number(m[3]), `${yearFallback}-01-01`), Number(m[2]), Number(m[1]), m.index, true);
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?\b/gi)) {
    // "The top 3 may break down" is not 3 May (see MAY_AS_MONTH).
    if (!m[3] && m[0].toLowerCase().endsWith("may") && MAY_VERB_AFTER.test(text.slice(m.index + m[0].length))) continue;
    push(m[3] ? Number(m[3]) : yearFallback, MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]), m.index, !!m[3]);
  }
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/gi)) {
    push(m[3] ? Number(m[3]) : yearFallback, MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]), m.index, !!m[3]);
  }
  return Array.from(out.values()).sort((a, b) => a.pos - b.pos);
}

// A month as people write it — "jan", "January", "sept." — and nothing that
// merely starts like one: "marked", "decided", "augment" and "may I" are not
// months. Capture group 1 is the word; its first three letters index MONTHS.
const MONTHS_BUT_MAY = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
// "MAY" IS MOSTLY NOT A MONTH (REQUIREMENTS §75). "Which machine may break
// down most?", "what may be the reason?" — read as the month, the question was
// answered about May alone. It is the month only where it cannot be the verb:
// beside a day or a year ("May 5", "May 2026", "5 May"), after a word that
// leads to a month ("in May", "for May", "during May", "of May", "since May",
// "from May", "until May"), or after "last", "this" or "next" when nothing
// follows it that the verb would need ("last May?", "this May and June" — not
// "this may be late").
// The words the verb "may" goes on with ("3 may break down", "5 may be late"),
// after which a day and "may" are not a date.
const MAY_VERBS = "be|have|not|also|need|take|help|cause|want|break|fail|get|go|run|stop|come|happen|occur|show|mean|well|still|never|already|soon";
const MAY_VERB_AFTER = new RegExp(`^\\s+(?:${MAY_VERBS})\\b`, "i");
const MAY_AS_MONTH =
  "(?<=\\b(?:in|for|during|of|since|from|until|till|through|between)\\s+)may\\b" +
  "|(?<=\\b(?:last|this|next)\\s+)may(?=\\s*(?:$|[?.!,;:)]|['’]s\\b|\\d|(?:and|or|to|till|until|vs|versus|compared|so far|to date)\\b))" +
  "|may(?=\\s*,?\\s*(?:\\d{1,2}(?:st|nd|rd|th)?|'\\d{2}|(?:19|20)\\d{2})\\b)" +
  `|(?<=\\b\\d{1,2}(?:st|nd|rd|th)?\\s+)may(?!\\s+(?:${MAY_VERBS})\\b)`;
const MONTH_WORD = `(${MONTHS_BUT_MAY}|${MAY_AS_MONTH})`;
// Between two months ("April to May", "May to July") either may be May, since
// the other month beside it says which "may" it is.
const MONTH_WORD_IN_SPAN = `(${MONTHS_BUT_MAY}|may(?!\\s+(?:i|we|you)\\b))`;

function monthRange(year: number, month: number, label: string): DateRange {
  return { from: `${year}-${pad2(month + 1)}-01`, to: `${year}-${pad2(month + 1)}-${pad2(daysInMonth(year, month))}`, label };
}

function weekBounds(today: string, weekOffset: number): { from: string; to: string } {
  const dow = fromISODate(today).getDay();
  const from = addDays(today, -dow + weekOffset * 7);
  return { from, to: addDays(from, 6) };
}

// What span the user named — an explicit day-to-day range, a single day, a
// week, or a whole month (bare month name, or "this/last/next month") — so
// "1 to 19 January" lists 19 days and "for January" lists the whole month,
// exactly as asked. Returns null when no date reference is found at all.
export function parseDateRange(text: string, today: string): DateRange | null {
  const lower = text.toLowerCase();
  const year0 = fromISODate(today).getFullYear();

  const explicit = extractExplicitDates(text, year0);
  if (explicit.length >= 1) {
    let dates = explicit.map((e) => e.date);
    // "25 December to 5 January" with no year written runs into next year,
    // the way "November to February" does — sorted as they stood, it became
    // 5 January to 25 December of this year, nearly the whole year.
    if (explicit.length === 2 && !explicit[0].yearGiven && !explicit[1].yearGiven && compareISO(explicit[1].date, explicit[0].date) < 0) {
      const [y, m, d] = explicit[1].date.split("-").map(Number);
      if (isValidYMD(y + 1, m, d)) dates = [explicit[0].date, `${y + 1}-${pad2(m)}-${pad2(d)}`];
    }
    const sorted = dates.slice().sort(compareISO);
    const from = sorted[0];
    const to = sorted[sorted.length - 1];
    return { from, to, label: from === to ? formatDisplayDate(from) : `${formatDisplayDate(from)} to ${formatDisplayDate(to)}` };
  }

  if (/\bthis week\b/.test(lower)) {
    const { from, to } = weekBounds(today, 0);
    return { from, to, label: `this week (${formatDisplayDate(from)} to ${formatDisplayDate(to)})` };
  }
  if (/\blast week\b/.test(lower)) {
    const { from, to } = weekBounds(today, -1);
    return { from, to, label: `last week (${formatDisplayDate(from)} to ${formatDisplayDate(to)})` };
  }
  if (/\bnext week\b/.test(lower)) {
    const { from, to } = weekBounds(today, 1);
    return { from, to, label: `next week (${formatDisplayDate(from)} to ${formatDisplayDate(to)})` };
  }

  const d = fromISODate(today);
  if (/\bthis month\b/.test(lower)) return monthRange(d.getFullYear(), d.getMonth(), `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`);
  if (/\blast month\b/.test(lower)) {
    const m = (d.getMonth() + 11) % 12;
    const y = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
    return monthRange(y, m, `${MONTH_NAMES[m]} ${y}`);
  }
  if (/\bnext month\b/.test(lower)) {
    const m = (d.getMonth() + 1) % 12;
    const y = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
    return monthRange(y, m, `${MONTH_NAMES[m]} ${y}`);
  }

  // Month to month — "from January to March", "June-August 2026",
  // "between Nov 2025 and Feb 2026": the first day of the first month to the
  // last day of the second. With no year on the second month and it coming
  // earlier in the year than the first ("November to February"), it means
  // the following year.
  const span = lower.match(new RegExp(`\\b${MONTH_WORD_IN_SPAN}\\.?(?:\\s+(20\\d{2}))?\\s*(?:to|till|until|through|thru|and|-|–|—)\\s*${MONTH_WORD_IN_SPAN}\\.?(?:\\s+(20\\d{2}))?\\b`));
  if (span) {
    const m1 = MONTHS.indexOf(span[1].slice(0, 3));
    const m2 = MONTHS.indexOf(span[3].slice(0, 3));
    const trailingYear = lower.match(/\b(20\d{2})\b/g)?.map(Number) ?? [];
    let y1 = span[2] ? Number(span[2]) : span[4] && !span[2] ? Number(span[4]) : trailingYear[0] ?? year0;
    let y2 = span[4] ? Number(span[4]) : y1;
    if (!span[4] && m2 < m1) y2 = y1 + 1;
    if (span[4] && !span[2] && m1 > m2) y1 = y2 - 1;
    const from = monthRange(y1, m1, "").from;
    const to = monthRange(y2, m2, "").to;
    if (compareISO(from, to) <= 0) {
      return { from, to, label: `${MONTH_NAMES[m1]} ${y1} to ${MONTH_NAMES[m2]} ${y2}` };
    }
  }

  const monthMatch = lower.match(new RegExp(`\\b${MONTH_WORD}\\b`));
  if (monthMatch) {
    const mi = MONTHS.indexOf(monthMatch[1].slice(0, 3));
    const yearMatch = lower.match(/\b(20\d{2})\b/);
    const year = yearMatch ? Number(yearMatch[1]) : year0;
    return monthRange(year, mi, `${MONTH_NAMES[mi]} ${year}`);
  }

  const ref = parseDateRef(text, today);
  if (ref) return { from: ref.date, to: ref.date, label: ref.phrase };
  return null;
}

// "Reports" is left out on purpose: "all reports of August" means the monthly
// Reports page, which the model routes to.
const ALL_DOCUMENTS_RE = /\b(?:all|every)\s+(?:the\s+)?(?:documents?|records?|files?|registers?|paperwork)\b/i;
const LIST_INTENT_RE = /\b(document|documents|record|records|report|reports|register|registers|file|files|folder|folders|paperwork)\b/i;
// Rows for this many days fit comfortably on screen without needing "…and N
// more" — a bounded date range the user themselves named (never "everything
// pending") is meant to be shown in full, so this is generous compared to
// the briefing's MAX_ROWS=12.
const MAX_LISTED_RECORDS = 40;

function listDocumentsAnswer(text: string, isDemo: boolean): LocalAnswer | null {
  const lower = text.toLowerCase();
  if (!LIST_INTENT_RE.test(lower)) return null;
  // "all documents from 1 to 5 August" — every module — is the one request
  // that names no document or module and still means a listing.
  const everything = ALL_DOCUMENTS_RE.test(lower);
  const named = matchDocuments(lower);
  const docIds = named.length > 0 ? named : everything ? documentRepository.getRecordable().map((d) => d.id) : [];
  if (docIds.length === 0) return null; // no document/module named — let the model handle plain navigation requests
  const today = todayISO();
  const range = parseDateRange(text, today);
  if (!range) return null; // no date reference — e.g. "open the rat and mice service reports" navigates instead

  // Scoped to just the named document(s) — cheap even across many months,
  // and the launch-date floor still applies (see engine/recordGenerator.ts),
  // so a range before this browser went live correctly comes back empty.
  const records = recordsInRange(docIds, range.from, range.to, isDemo);
  const docs = docIds.map((id) => documentRepository.getById(id)).filter((x): x is DocumentDefinition => !!x);

  // The answer OPENS the Document Files view for exactly this span — module →
  // document → month → the dated files, nothing outside the dates asked for
  // (pages/FileBrowserPage.tsx) — and the chat keeps a short written list.
  const files = filesRoute(scopeForDocuments(docIds), range.from, range.to);
  const filesChip: Chip = { label: t("ai.chip.openFiles"), action: { type: "navigate", route: files }, tone: "primary" };
  const scopeLabel =
    named.length === 0 ? "All documents" : docs.length === 1 ? docs[0].name : docs.length > 0 ? `${docs.length} matching documents` : "matching documents";

  if (records.length === 0) {
    return {
      reply: `No ${scopeLabel} records between ${formatDisplayDate(range.from)} and ${formatDisplayDate(range.to)}${isDemo ? " (demo)" : ""}.`,
      chips: [filesChip],
      navigate: files,
    };
  }

  const shown = records.slice(0, MAX_LISTED_RECORDS);
  const lines = shown.map((r) => {
    const doc = docs.length > 1 ? documentRepository.getById(r.documentId) : docs[0];
    const holiday = r.documentId === "daily-pest-monitoring" && (r.data as DailyPestMonitoringData)?.isHoliday;
    const status = holiday ? "Holiday" : r.status;
    const prefix = docs.length > 1 ? `${formatDisplayDate(r.dueDate)} — ${doc?.name ?? r.documentId}` : formatDisplayDate(r.dueDate);
    return `• ${prefix} — ${status}${r.isDemo ? " (demo)" : ""}`;
  });
  const more = records.length > shown.length ? `\n…and ${records.length - shown.length} more — all of them are in the files view.` : "";
  const reply = `${scopeLabel} — ${range.label} (${records.length} record${records.length === 1 ? "" : "s"}):\n${lines.join("\n")}${more}`;

  const chips: Chip[] = [filesChip];
  if (shown.length === 1) {
    chips.push({ label: t("ai.chip.openIt"), action: { type: "navigate", route: routeForRecord(documentRepository.getById(shown[0].documentId), shown[0].id) } });
  } else if (shown.length <= 6) {
    for (const r of shown) chips.push({ label: formatDisplayDate(r.dueDate), action: { type: "navigate", route: routeForRecord(documentRepository.getById(r.documentId), r.id) } });
  }
  return { reply, chips, navigate: files };
}

function answerForDay(info: DayInfo, phrase: string, today: string): string {
  const master = masterRepository.get();
  const off = WEEKDAY_LONG[weeklyOffDay(master)];
  switch (info.kind) {
    case "weekly-off": {
      const adjustments = (master.adjustmentDays ?? []).filter((a) => a.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 3);
      const adj = adjustments.length
        ? ` ${off}s the plant does work (adjustment days): ${adjustments.map((a) => `${formatDisplayDate(a.date)}${a.forHoliday ? ` for ${a.forHoliday}` : ""}`).join(", ")}.`
        : "";
      return `${phrase} is the weekly off — every ${off} is a holiday here, so no records are due and the Daily Pest Control Monitoring Record is pre-marked as a holiday.${adj}`;
    }
    case "holiday":
      return `${phrase} is a company holiday — ${info.name} (Gujarat Print Pack Leave Calendar 2026). Nothing is due; anything scheduled for that day moves to the next working day.`;
    case "adjustment":
      return `${phrase} is an adjustment day${info.name ? ` for ${info.name}` : ""}: it's a ${info.weekday}, but everyone reports to the company, so it's a normal working day — records are due as usual.`;
    default:
      return `${phrase} is a working day (${info.weekday}). Records are due as normal.`;
  }
}

// "CAPA summary", "summary of the internal CAPA", "how many complaints are
// open" — answered from the records themselves, instantly and with no network
// call. Internal covers the inspection findings reports and the complaint
// acknowledgement reports; External covers the customer complaint checklists.
const CAPA_RE = /\b(capa|corrective (?:and|&) preventive|complaints?|inspection findings?)\b/i;
const CAPA_SUMMARY_RE = /\b(summary|summarise|summarize|overview|status|how many|where (?:do|does) (?:we|it|they) stand)\b/i;

function capaSummary(lower: string, isDemo: boolean): LocalAnswer {
  const today = todayISO();
  // The document ids this summary counts are written in below, so the
  // department filter the repositories apply never gets a say: asked plainly,
  // this would tell a Production or Stores account how many of Marketing's
  // customer complaints are open (REQUIREMENTS §40). Each side is reported
  // only when its own document is visible, and they are checked one at a time
  // because they belong to different departments — the inspection findings
  // report to QA, the complaint checklist and its acknowledgement to Marketing.
  const wantsInternal = !/\bexternal\b/.test(lower) && isDocumentIdVisible("gap-inspection");
  const wantsExternal = !/\binternal\b/.test(lower) && isDocumentIdVisible("capa-customer-complaint");
  const parts: string[] = [];
  const chips: Chip[] = [];
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  if (wantsInternal) {
    const reports = recordRepository.query({ documentId: "gap-inspection", isDemo }) as RecordInstance<GapInspectionData>[];
    const findings = reports.flatMap((r) => r.data.findings);
    const open = findings.filter((f) => f.status === "Open" || f.status === "Overdue");
    const overdue = open.filter((f) => f.status === "Overdue" || (!!f.targetDate && compareISO(f.targetDate, today) < 0));
    const closed = findings.filter((f) => f.status === "Closed" || f.status === "Verified");
    const latest = reports.slice().sort((a, b) => compareISO(b.dueDate, a.dueDate))[0];
    const acks = (isDocumentIdVisible("capa-complaint-ack")
      ? recordRepository.query({ documentId: "capa-complaint-ack", isDemo })
      : []) as RecordInstance<ComplaintAckData>[];
    const oldest = overdue.slice().sort((a, b) => compareISO(a.targetDate ?? "9999-12-31", b.targetDate ?? "9999-12-31"))[0];
    parts.push(
      [
        `Internal — ${count(reports.length, "inspection findings report")} holding ${count(findings.length, "finding")}: ${open.length} open (${overdue.length} overdue), ${closed.length} closed or verified.`,
        latest ? ` Last inspection ${formatDisplayDate(latest.data.inspectionDate || latest.dueDate)}.` : "",
        oldest ? ` Oldest overdue: "${oldest.findingOfInspection}"${oldest.targetDate ? `, target ${formatDisplayDate(oldest.targetDate)}` : ""}.` : "",
        acks.length ? ` ${count(acks.length, "complaint acknowledgement report")}, ${acks.filter((r) => r.status === "Verified").length} signed off.` : "",
      ].join("")
    );
    chips.push({ label: "Open Internal CAPA", action: { type: "navigate", route: "/gap/internal" } });
  }

  if (wantsExternal) {
    const complaints = recordRepository.query({ documentId: "capa-customer-complaint", isDemo }) as RecordInstance<ComplaintChecklistData>[];
    const approved = complaints.filter((r) => r.status === "Verified");
    const awaiting = complaints.filter((r) => r.status === "Submitted" || r.status === "Pending Verification");
    const working = complaints.filter((r) => ["Scheduled", "Due", "In Progress", "Rejected"].includes(r.status));
    const items = complaints.flatMap((r) => r.data.sections.flatMap((s) => s.items));
    const done = items.filter((it) => it.done || it.notRequired).length;
    const latest = complaints.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
    parts.push(
      [
        `External — ${count(complaints.length, "customer complaint")}: ${working.length} being worked on, ${awaiting.length} waiting for approval, ${approved.length} approved.`,
        items.length ? ` ${done} of ${items.length} checklist activities done.` : "",
        latest ? ` Latest ${latest.data.complaintNo || "(no number yet)"}${latest.data.customerName ? ` — ${latest.data.customerName}` : ""}.` : "",
      ].join("")
    );
    chips.push({ label: "Open External CAPA", action: { type: "navigate", route: "/gap/external" } });
  }

  // Nothing left to report means the CAPA documents asked about belong to
  // another department (REQUIREMENTS §40) — said plainly, and before the
  // "Demo data." prefix, so it cannot read as an empty answer or a fault.
  if (parts.length === 0) {
    return {
      reply: `That part of CAPA isn't yours to see: your account covers ${departmentScopeLabel()}, while the inspection findings reports belong to ${documentDepartmentLabel("gap-inspection")} and the customer complaint records to ${documentDepartmentLabel("capa-customer-complaint")}. Ask the system administrator to add the department to your account if you need them.`,
    };
  }

  return { reply: `${isDemo ? "Demo data. " : ""}${parts.join("\n\n")}`, chips };
}

// THE LANGUAGE OF THE APP'S OWN ANSWERS (REQUIREMENTS §89). "Gujarati asked,
// Gujarati answered; the same for Hindi and English." These answers are given
// when the model cannot be (no key, no internet, the call failed): written from
// the string tables, they follow the language of the QUESTION where both tables
// have the words (a question in Gujarati, script or Latin letters, gets
// Gujarati, one in English gets English, whatever the screens are in), and the
// screens' language otherwise. Hindi has no table: a question in Hindi gets the
// answer as it is, with one short Hindi line in front saying the full Hindi
// answer needs the AI service, which is not there right now (i18n/hindi.ts),
// in Devanagari, or in Latin letters for a question asked in Latin letters.

/** The language the app's own answer to `question` is written in: Gujarati or English as asked, else (null) the screens'. */
export function answerLanguageFor(question: string): Language | null {
  const asked = askedLanguage(question);
  return asked === "gu" || asked === "en" ? asked : null;
}

/** `reply` with the Hindi line in front when `question` was asked in Hindi (once: a reply that has it already is left alone). */
export function withHindiNote(reply: string, question: string): string {
  if (askedLanguage(question) !== "hi") return reply;
  const note = hasDevanagari(question) ? HINDI.note : HINDI.noteLatin;
  return reply.startsWith(note) ? reply : `${note}\n${reply}`;
}

/** The app's own answer (below), in the question's language (see above). */
export function localAnswer(message: string, isDemo: boolean, userName?: string): LocalAnswer | null {
  const answer = answerIn(answerLanguageFor(message), () => answerHere(message, isDemo, userName));
  return answer ? { ...answer, reply: withHindiNote(answer.reply, message) } : null;
}

function answerHere(message: string, isDemo: boolean, userName?: string): LocalAnswer | null {
  const text = message.trim();
  const lower = text.toLowerCase();
  const today = todayISO();
  const master = masterRepository.get();

  // Scope first: a message that cannot be about this system is declined
  // before any intent routing (see offTopicReply above).
  const offTopic = offTopicReply(text);
  if (offTopic) return offTopic;

  // WHO IS TALKING (REQUIREMENTS §50). A greeting, a thank you, "what can you
  // do?" and "are you a real person?" are answered here and now — a buddy
  // shouldn't need a network round trip to say hello, and the honest answer to
  // the last one is never the model's to improvise.
  if (IDENTITY_RE.test(lower)) return { kind: "identity", reply: whoIAm(), chips: guide("home").chips };
  if (GREETING_RE.test(text)) {
    const home = guide("home");
    return { kind: "greeting", reply: `${hello(userName)}\n${home.text}`, chips: home.chips };
  }
  if (THANKS_RE.test(text)) {
    const first = (userName ?? "").trim().split(/\s+/)[0];
    return { kind: "greeting", reply: t("ai.youreWelcome", { name: first ? `, ${first}` : "" }), chips: guide("home").chips };
  }
  if (CAPABILITY_RE.test(lower)) {
    const about = guide("about");
    return { kind: "greeting", reply: about.text, chips: about.chips };
  }

  // "F/HR/05", "what is F-QC-12?", "open hr 5": the document by its format
  // number — what it is and what to do with it, asked first; opened when that
  // is what was asked (engine/formatNumbers.ts, REQUIREMENTS §52).
  const byFormat = formatNumberAnswer(text);
  if (byFormat) return byFormat;

  // "open HR master data", and where a fetch from it is done (REQUIREMENTS §53).
  const hrMaster = hrMasterChatAnswer(text);
  if (hrMaster) return hrMaster;

  // "which machine is M-47?", "where is the Delta 330", "machines in QC" — from
  // the equipment master, F/MNT/01 (REQUIREMENTS §74). A data answer, so the
  // model gives it when it can be reached and this is the labelled fallback.
  const equipment = equipmentChatAnswer(text);
  if (equipment) return equipment;

  if (HOLIDAY_RE.test(lower)) {
    if (ADJUSTMENT_RE.test(lower)) return { reply: listAdjustmentDays(today), chips: holidayChips() };
    const ref = parseDateRef(text, today);
    if (ref) return { reply: answerForDay(dayInfo(ref.date, master), ref.phrase, today), chips: holidayChips() };
    if (NEXT_RE.test(lower)) return { reply: listUpcoming(today, 8), chips: holidayChips() };
    return null; // e.g. "which day is our weekly off?" — the model answers from the context
  }

  if (/\b(due today|what'?s due|whats due|pending today|today'?s (work|records|tasks|list)|to-?do)\b/.test(lower)) {
    // "What's due on Friday / tomorrow / this week / next month?" is about
    // another day or a span — the model handles that (it can open /day/{date}
    // or the month's calendar); only today is answered locally.
    const ref = parseDateRef(text, today);
    if (ref && ref.date !== today) return null;
    if (/\b(week|month|year|fortnight)\b/.test(lower)) return null;
    const due = recordRepository.query({ dueDate: today, isDemo });
    const done = due.filter((r) => ["Submitted", "Pending Verification", "Verified"].includes(r.status)).length;
    const open = due.length - done;
    const info = dayInfo(today, master);
    let prepared = "";
    if (!isDemo) {
      const b = computeBriefing(userName);
      const ready = b.ready.length + b.needsInput.length;
      if (ready) prepared = ` I've already prepared ${ready} of them — ${b.ready.length} ready for your OK${b.needsInput.length ? `, ${b.needsInput.length} needing a detail only you know` : ""}.`;
      if (b.awaitingVerification.length) prepared += ` ${b.awaitingVerification.length} ${b.awaitingVerification.length === 1 ? "is" : "are"} waiting for a verifier.`;
      if (b.dueToday.length) prepared += ` ${b.dueToday.length} ${b.dueToday.length === 1 ? "is" : "are"} still to open today.`;
      if (b.overdue.length) prepared += ` ${b.overdue.length} older ${b.overdue.length === 1 ? "record is" : "records are"} overdue.`;
    }
    const dayNote = info.isHoliday ? ` (${info.label} — so nothing is expected today)` : "";
    return {
      reply: `${formatDisplayDate(today)}${dayNote}: ${due.length} record${due.length === 1 ? "" : "s"} due — ${done} done, ${open} still open.${prepared}`,
      chips: [
        { label: t("ai.chip.openToday"), action: { type: "navigate", route: `/day/${today}` }, tone: "primary" },
        { label: t("ai.chip.briefing"), action: { type: "briefing" } },
      ],
    };
  }

  if (/\bbriefing\b/.test(lower) || /\bwhat (did|have) you (prepare|fill|do)/.test(lower)) {
    if (isDemo) return { reply: "The briefing covers your Live records — switch to Live Mode to see what I've prepared for you.", chips: [{ label: "Dashboard", action: { type: "navigate", route: "/dashboard" } }] };
    const b = computeBriefing(userName);
    const parts = [
      b.ready.length ? `${b.ready.length} record${b.ready.length === 1 ? "" : "s"} prepared and ready for your OK` : "",
      b.needsInput.length ? `${b.needsInput.length} needing a detail only you know` : "",
      b.awaitingVerification.length ? `${b.awaitingVerification.length} waiting for a verifier` : "",
      b.dueToday.length ? `${b.dueToday.length} due today` : "",
      b.overdue.length ? `${b.overdue.length} overdue` : "",
    ].filter(Boolean);
    return {
      reply: parts.length ? `Here's where things stand: ${parts.join(", ")}. Open the briefing to review and submit them in one go.` : "You're all caught up — nothing is waiting on you right now.",
      chips: [{ label: "Open today's briefing", action: { type: "briefing" }, tone: "primary" }],
    };
  }

  if (CAPA_RE.test(lower) && CAPA_SUMMARY_RE.test(lower)) return capaSummary(lower, isDemo);

  const listing = listDocumentsAnswer(text, isDemo);
  if (listing) return listing;

  if (/^(help|\?|what can you do\??|how do you work\??)$/.test(lower) || /\b(what can you do|what do you do|how can you help)\b/.test(lower)) {
    const off = WEEKDAY_LONG[weeklyOffDay(master)];
    return {
      reply: `I can take you anywhere in the app in plain words ("show me August's reports", "open the rat / mice service reports"), list a document's records for a date range ("daily pest control monitoring record from 1 to 19 January", "pest records for September"), fill in a record you have open ("checker is Ramesh, time 9:15"), fill a whole document for you — question by question ("I want to fill the external CAPA", "walk me through it") or with realistic sample data ("fill it with sample data", "generate an external CAPA for me") — start a new one ("create a new fly catcher record"), submit it, verify it, print it, put an edit back or delete it — anything the buttons do, said in words or spoken — tell you what's due and what I've already prepared, summarise CAPA for you (internal findings and customer complaints), and answer calendar questions — holidays, the ${off} weekly off, adjustment days. I stick to this record system only — I'm not a general chatbot, so anything outside this software I'll politely decline.`,
      chips: [
        { label: t("ai.chip.dueToday"), action: { type: "navigate", route: `/day/${today}` } },
        { label: t("ai.chip.pestControl"), action: { type: "navigate", route: "/pest-control" } },
        { label: t("ai.chip.monthReports"), action: { type: "navigate", route: "/reports" } },
      ],
    };
  }

  return null;
}

// WHAT STANDS OUT, AND THE MACHINE ASKED ABOUT (REQUIREMENTS §75). With the
// message being sent, two lines are added AFTER the essential ones, so the
// 3800-character cap can only ever cut these: the Insights headline — counts
// and the most severe titles, from the very insights the Insights page shows
// (engine/scopedInsights.ts, kept until the records change, and warmed in
// slices by the sender before it asks) — and, when the message names a
// machine, what the equipment list says about it (F/MNT/01), so the model does
// not have to guess what M-47 is. Without a message nothing extra is worked out.
export function buildAssistantContext(isDemo: boolean, userName?: string, message?: string): string {
  const master = masterRepository.get();
  const today = todayISO();
  const t = dayInfo(today, master);
  const tomorrow = dayInfo(addDays(today, 1), master);
  const off = WEEKDAY_LONG[weeklyOffDay(master)];
  const upcoming = upcomingHolidays(today, master, 8, 150).map((i) =>
    i.kind === "adjustment" ? `${formatDisplayDate(i.date)} (${i.weekday}) adjustment day${i.name ? ` for ${i.name}` : ""} — a WORKING day` : `${formatDisplayDate(i.date)} (${i.weekday}) ${i.name} — holiday`
  );
  const due = recordRepository.query({ dueDate: today, isDemo });
  const done = due.filter((r) => ["Submitted", "Pending Verification", "Verified"].includes(r.status)).length;
  let workload = `Records due today: ${due.length} (${done} submitted or verified, ${due.length - done} still open).`;
  if (!isDemo) {
    const b = computeBriefing(userName);
    workload += ` Prepared by the assistant and waiting for review: ${b.ready.length + b.needsInput.length}. Awaiting verification: ${b.awaitingVerification.length}. Due today and not opened yet: ${b.dueToday.length}. Overdue from an earlier day: ${b.overdue.length}.`;
  }
  const extra: string[] = [];
  if (message !== undefined) {
    try {
      extra.push(scopedInsightsHeadline(isDemo, 400));
    } catch (err) {
      // An extra: the live facts go without it rather than not at all.
      console.error("The insights headline could not be worked out", err);
    }
    if (machineNumbersIn(message).length > 0) {
      const machine = equipmentFactsForModel(message);
      if (machine) extra.push(machine);
    }
    // THE SUPER ADMIN'S OPEN ESCALATIONS (REQUIREMENTS §75), so "who has been
    // late?" is answered from what the server raised. Read from what the bell
    // last fetched — never a fetch of its own, and only ever filled for the
    // super admin (api/client.ts), so no other account's Mitra hears of it.
    const open = escalationsSeen()?.escalations ?? [];
    if (open.length > 0) {
      const named = open
        .slice(0, 3)
        .map((e) => `${e.subjectName} (${[e.late ? `${e.late} late` : "", e.neverDone ? `${e.neverDone} never done` : ""].filter(Boolean).join(", ")})`)
        .join("; ");
      extra.push(`Escalated to the super admin, not yet acknowledged: ${named}${open.length > 3 ? ` and ${open.length - 3} more` : ""}.`.slice(0, 200));
    }
  }
  return [
    `Today: ${describeDay(t)}.`,
    `Tomorrow: ${describeDay(tomorrow)}.`,
    `Weekly off: every ${off} (next: ${formatDisplayDate(nextWeeklyOff(addDays(today, 1), master))}). An "adjustment day" is a ${off} on which everyone reports to the company — a working day that makes up for a festival holiday. Source: Gujarat Print Pack Leave Calendar 2026 (Master Data → Holidays).`,
    `Upcoming holidays / adjustment days: ${upcoming.length ? upcoming.join("; ") : "none in the next five months"}.`,
    // THE STAFF'S HOURS (REQUIREMENTS §84 addendum, 6-Oct-2026): the hours are the staff's, never DCRS's opening
    // hours — and the super admin, who may sign in and work at any time, is told so.
    `${hoursSentence(workingHoursOf(master))} Outside them staff cannot sign in.${superAdminSignedIn() ? " The person asking is the super admin: these hours do not hold him, so he can keep working now, at any hour." : ""}`,
    "Scheduling rule: a Daily Pest Control Monitoring Record on a closed day is pre-marked as a holiday; other daily registers have no sheet that day; fortnightly / monthly / quarterly / yearly records that land on a closed day move to the next working day.",
    workload,
    // The model is told which mode this is only where there are two (engine/features.ts,
    // REQUIREMENTS §65): the product has one, and Mitra has no "Live mode" to speak of.
    `${demoModeAvailable() ? `Mode: ${isDemo ? "Demo (synthetic data)" : "Live"}. ` : ""}User: ${userName ?? "unknown"}.`,
    ...extra,
  ]
    .join("\n")
    .slice(0, 3800);
}
