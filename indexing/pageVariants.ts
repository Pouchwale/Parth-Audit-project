// THE PAGES A FORMAT IS DRAWN ON, AS THE PAGE DESIGNER OFFERS THEM (indexing/PageDesigner.tsx, REQUIREMENTS §412). Most have
// one. F/HR/15 has one for a month of 28, 29, 30 and 31 days (§378) and F/SYS/16 one for each half of the year (§397); each
// is changed by itself.

import { documentRepository } from "../frontend/src/data/repositories/documentRepository";
import { fhr15PaperFor } from "../frontend/src/data/seed/hrPapers357";
import { getLogSheetLayout } from "../frontend/src/data/seed/logSheetLayouts";
import { issuedPaperFor, type PaperTable } from "../frontend/src/data/seed/qcPaperTables";
import { objectivesPaperFor } from "../frontend/src/data/seed/sysPapers354";
import { readablePaper } from "../frontend/src/engine/paperReadable";
import type { LogSheetLayout } from "../frontend/src/types";
import { documentOfPage, pageDesignFor, withPlaces, type PageDesign } from "./pageLayout";

export interface PageVariant {
  key: string;
  label: string;
}

export function pagesOf(documentId: string): PageVariant[] {
  if (documentId === "hr-daily-cleaning") return [31, 30, 29, 28].map((n) => ({ key: `${documentId}#${n}`, label: `Month of ${n} days` }));
  if (documentId === "sys-objectives")
    return [
      { key: `${documentId}#H1`, label: "January to June" },
      { key: `${documentId}#H2`, label: "July to December" },
    ];
  return issuedPaperFor(documentId) && getLogSheetLayout(documentId) ? [{ key: documentId, label: "" }] : [];
}

/** Whether the format's page can be changed in the page designer. */
export const canDesignPage = (documentId: string): boolean => pagesOf(documentId).length > 0;

function issuedPaper(key: string): PaperTable | undefined {
  const [id, variant] = key.split("#");
  if (id === "hr-daily-cleaning") return variant ? fhr15PaperFor(Number(variant)) : undefined;
  if (id === "sys-objectives") return variant ? objectivesPaperFor(variant === "H2" ? "2026-07-01" : "2026-01-01") : undefined;
  return issuedPaperFor(id);
}

let made = 0;
const known = new Map<string, { from: PaperTable; design: PageDesign }>();

/**
 * The issued page as it is drawn, every row and cell marked with its place: what a design starts from. A page whose letters
 * are fitted to be read (§282), or whose last page is empty (§285), starts as it is drawn today, so opening it in the
 * designer changes nothing.
 */
export function issuedDesign(key: string): PageDesign | null {
  const from = issuedPaper(key);
  if (!from) return null;
  const hit = known.get(key);
  if (hit && hit.from === from) return hit.design;
  const placed = withPlaces(from);
  const design: PageDesign = { paper: readablePaper(placed, undefined, `page:${key}:${made++}`) };
  known.set(key, { from, design });
  return design;
}

/** The page in force now. */
export const currentDesign = (key: string): PageDesign | null => pageDesignFor(key) ?? issuedDesign(key);

/** The format's own layout, with the boxes a page design added (they are the format's now too). */
export const baseLayoutOf = (documentId: string): LogSheetLayout | undefined => getLogSheetLayout(documentId);

export function pageName(key: string): string {
  const id = documentOfPage(key);
  const doc = documentRepository.getByIdUnscoped(id);
  const variant = pagesOf(id).find((v) => v.key === key)?.label;
  return `${doc ? `${doc.formatNo} ${doc.name}` : id}${variant ? ` (${variant})` : ""}`;
}
