// ===========================================================================
// F/SYS/10 — THE COMMON HYGIENE NCs TO PICK FROM (the owner, 30-Dec-2026, REQUIREMENTS §478)
// ===========================================================================
//
// "add dropdown option like nail polished found then the what action does company has taken and if big nails is found
// than what company has done like given him nail cutter ... this is an food packaging company so they have maintain
// protocol for hygiene so add dropdown box accordingly in sys-10".
//
// A finding picked on the NC report writes its NC Finding Statement, and brings its Clause No., Root Cause, Correction
// Action and Correction & Corrective Action; the Dept. / Area / Function becomes PERSONNEL and the box Non-Conformance
// when they are empty. A box the auditor typed is never written over (only one a pick filled, or an empty one); the
// finding itself always takes the pick. Nothing below the action (follow-up, CAR closing) is ever filled: that is
// verified when it happens.
//
// The findings follow the plant's own daily frisking checks (F/HR/22, HYGIENE_CHECKS in hrLayouts.ts) and its hygiene
// rules; the beard snood one is the plant's own report Apr -24/03 (clause 6.5.1). The other clause numbers are BRCGS
// Packaging Issue 6's personal hygiene (6.2.1) and protective clothing (6.5.1) clauses, for the owner to confirm.

/** One finding to pick, with what the company did about it. */
export interface HygieneNc {
  /** Short words in the drop-down. */
  label: string;
  finding: string;
  clause: string;
  rootCause: string;
  correction: string;
  correctiveAction: string;
}

export const HYGIENE_NCS: readonly HygieneNc[] = [
  {
    label: "Beard snood not worn",
    finding: "Few workers with beard and moustache found to be not wearing beard snood in the production area.",
    clause: "6.5.1",
    rootCause:
      "Beard snood covers were provided at the change room area but due to lack of formal communication of requirements, few workers did not follow the stated protocol.",
    correction: "Beard snoods given to the workers at once and worn before they went back to work.",
    correctiveAction:
      "Workers with beard and moustache have been provided with beard snoods, and proper awareness / instruction given to all workers for the grooming protocol. Beard snoods checked daily at frisking (F/HR/22).",
  },
  {
    label: "Nail polish found",
    finding: "Nail polish found on the finger-nails of a worker in the production area.",
    clause: "6.2.1",
    rootCause: "The worker was not aware that nail polish is not allowed in the production area, and the nails were not checked at frisking at entry.",
    correction: "Nail polish removed with nail polish remover before the worker was allowed back into the production area.",
    correctiveAction:
      "Nail polish remover kept at the change room. All workers told again that nail polish, false nails, bindi and kajal are not allowed in the production area. Nails checked daily at frisking (F/HR/22).",
  },
  {
    label: "Long nails found",
    finding: "Long, untrimmed finger-nails found on a worker in the production area.",
    clause: "6.2.1",
    rootCause: "The worker did not keep the nails short and trimmed as per the hygiene rules, and the nails were not checked at frisking at entry.",
    correction: "Nail cutter given to the worker and the nails cut short before the worker went back to work.",
    correctiveAction:
      "Nail cutters kept at the change room. All workers told again to keep their finger-nails short, trimmed and clean. Nails checked daily at frisking (F/HR/22).",
  },
  {
    label: "Jewellery / watch worn",
    finding: "Worker found wearing jewellery / ring / wrist watch in the production area.",
    clause: "6.2.1",
    rootCause: "The worker forgot to remove the jewellery / watch before entering, and it was not checked at frisking at entry.",
    correction: "Jewellery / watch removed and kept in the worker's locker before the worker went back to work.",
    correctiveAction:
      "All workers told again that jewellery, rings and watches are not allowed in the production area (to be kept in the locker). Checked daily at frisking (F/HR/22).",
  },
  {
    label: "Hair not covered",
    finding: "Worker found in the production area with hair not fully covered by the hair net.",
    clause: "6.5.1",
    rootCause: "The worker did not wear the hair net properly, and it was not checked at entry.",
    correction: "Hair net worn properly, covering all the hair, before the worker went back to work.",
    correctiveAction:
      "Hair nets kept at the change room entry with a mirror. Awareness given to all workers on wearing the hair net to cover all hair. Checked daily at frisking (F/HR/22).",
  },
  {
    label: "Apron / PPE not worn",
    finding: "Worker found working without the company apron / protective clothing, or with dirty protective clothing, in the production area.",
    clause: "6.5.1",
    rootCause: "The worker did not follow the PPE rule of the change room, and it was not checked at entry.",
    correction: "A clean apron / protective clothing given to the worker and worn at once.",
    correctiveAction:
      "Clean aprons issued and changed when dirty. All workers told to wear all PPE in the order shown at the change room (hair net, mask, apron, shoe cover). Checked daily at frisking (F/HR/22).",
  },
  {
    label: "Outside footwear",
    finding: "Worker found in the production area wearing outside footwear instead of the company-issued footwear.",
    clause: "6.5.1",
    rootCause: "The worker did not change the footwear at the change room, and it was not checked at entry.",
    correction: "Worker sent to the change room to change into the company footwear.",
    correctiveAction:
      "Footwear rack kept at the change room; outside footwear not allowed beyond the change room. All workers told again. Checked daily at frisking (F/HR/22).",
  },
  {
    label: "Food / tobacco found",
    finding: "Food items / tobacco / gutka found with a worker in the production area during frisking.",
    clause: "6.2.1",
    rootCause: "The worker carried the items into the production area instead of keeping them in the locker.",
    correction: "The items taken out of the production area and kept in the worker's locker.",
    correctiveAction:
      "All workers told again that eating, drinking, chewing and smoking are allowed only in the canteen / designated area. Lockers given for personal items. Frisking at entry made strict (F/HR/22).",
  },
  {
    label: "Wound not covered",
    finding: "Worker with an open cut / wound on the hand found working without covering it.",
    clause: "6.2.1",
    rootCause: "The worker did not report the cut / wound to the supervisor before starting work.",
    correction: "The wound cleaned and covered with a plaster and glove from the first-aid box before the worker went back to work.",
    correctiveAction:
      "All workers told to report any cut, wound or illness to the supervisor before starting work. First-aid box kept stocked. Checked daily at frisking (F/HR/22).",
  },
  {
    label: "Strong perfume",
    finding: "Worker found using strongly scented perfume / after-shave in the production area.",
    clause: "6.2.1",
    rootCause: "The worker was not aware of the hygiene rule against strong perfume or after-shave.",
    correction: "The worker told to wash it off before going back to work.",
    correctiveAction: "Awareness given to all workers on the hygiene rule against strong perfume or after-shave. Checked daily at frisking (F/HR/22).",
  },
  {
    label: "Hands not washed",
    finding: "Worker found entering the production area without washing / sanitising the hands.",
    clause: "6.2.1",
    rootCause: "The worker skipped the hand wash point at entry, and it was not checked by the supervisor.",
    correction: "The worker sent back to wash and sanitise the hands before entering.",
    correctiveAction: "Hand wash instructions put up at the hand wash and sanitiser points at entry. Supervisor checks hand washing at entry every shift.",
  },
  {
    label: "Mobile phone carried",
    finding: "Worker found carrying a mobile phone in the production area.",
    clause: "6.2.1",
    rootCause: "The worker did not keep the phone in the locker before entering.",
    correction: "The phone taken out of the production area and kept in the worker's locker.",
    correctiveAction: "All workers told again that mobile phones are not allowed beyond the change room. Lockers given. Checked daily at frisking (F/HR/22).",
  },
];

/** The boxes a pick writes, and the words of each finding for them. */
const FILLS: readonly [key: string, words: (nc: HygieneNc) => string][] = [
  ["clauseNo", (nc) => nc.clause],
  ["rootCause", (nc) => nc.rootCause],
  ["correctionAction", (nc) => nc.correction],
  ["correctiveAction", (nc) => nc.correctiveAction],
];

/**
 * What picking the finding `label` writes on an F/SYS/10 report whose boxes are `header`: the finding always; the clause,
 * root cause and actions where the box is empty or still holds what an earlier pick wrote; PERSONNEL and Non-Conformance
 * where empty. Null for a label not on the list.
 */
export function hygieneNcFill(header: Readonly<Record<string, unknown>>, label: string): Record<string, string> | null {
  const nc = HYGIENE_NCS.find((n) => n.label === label);
  if (!nc) return null;
  const fill: Record<string, string> = { ncFindingStatement: nc.finding };
  for (const [key, words] of FILLS) {
    const now = String(header[key] ?? "").trim();
    if (!now || HYGIENE_NCS.some((n) => words(n) === now)) fill[key] = words(nc);
  }
  if (!String(header.deptAreaFunction ?? "").trim()) fill.deptAreaFunction = "PERSONNEL";
  if (!String(header.ncType ?? "").trim()) fill.ncType = "Non-Conformance";
  return fill;
}
