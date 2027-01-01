import type { LogSheetLayout, LogSheetRow } from "../types";
import { departmentOfDocument } from "../data/seed/departments";
import { referenceRepository } from "../data/repositories/referenceRepository";
import { documentTextIn } from "../i18n/documentText";

// THE NAMES THE QC DOCUMENTS' SIGN BOXES OFFER (the owner, 1-Jan-2027, REQUIREMENTS §481: "in whole qc module ... keep just 4
// names ... and make sure if user want to edit that dropdown like add new name or delete any name then he can do it"). One
// list for every QC document and every computer, kept beside the reference documents' corrections (the company item
// "referenceEdits"), so two people's changes are put together. It is only what is OFFERED: a name already on a record is never
// touched, and any other name can still be typed.

export const QC_SIGN_NAMES: readonly string[] = ["Kapila Barad", "Roshni Senma", "Harsh Parmar", "Meet Patel"];
const KEY = "qc-sign-names";
const NAME_MAX = 60;

const tidy = (name: string): string => name.replace(/\s+/g, " ").trim();
const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function qcSignNames(): string[] {
  const kept = referenceRepository.get<{ names?: unknown }>(KEY)?.data?.names;
  return Array.isArray(kept) ? kept.filter((n): n is string => typeof n === "string" && n.trim() !== "") : [...QC_SIGN_NAMES];
}

/** Adds a name at the end of the list; the words say why it was not added. */
export function addQcSignName(typed: string, by: string): string | null {
  const name = tidy(typed);
  const names = qcSignNames();
  if (!name) return "Type a name first.";
  if (name.length > NAME_MAX) return `A name can have up to ${NAME_MAX} letters.`;
  if (names.some((n) => sameName(n, name))) return `${name} is already in the list.`;
  return referenceRepository.save(KEY, { names: [...names, name] }, by) ? null : "The list could not be saved on this computer.";
}

export function deleteQcSignName(name: string, by: string): string | null {
  return referenceRepository.save(KEY, { names: qcSignNames().filter((n) => n !== name) }, by) ? null : "The list could not be saved on this computer.";
}

// A box a QC person signs or is named in. An operator's box is a production person's, and keeps its own list.
const SIGNED = /sign|\bby\b|person|inspector/i;
const NOT_QC = /operator|sales|reason|client|reading|designation/i;
const isSigned = (key: string, label: string, type: string): boolean => {
  const words = `${key} ${label} ${documentTextIn(label, "en")}`;
  return type === "text" && SIGNED.test(words) && !NOT_QC.test(words);
};

/** The keys of a QC document's sign and name boxes; none for a document of another module. */
export function qcSignBoxes(documentId: string, layout: Pick<LogSheetLayout, "headerFields" | "footerFields" | "columns"> | undefined): string[] {
  if (!layout || departmentOfDocument(documentId) !== "QC") return [];
  const boxes = [...layout.headerFields, ...(layout.footerFields ?? [])].filter((f) => !f.printed && !f.computed);
  const cells = layout.columns.filter((c) => !c.fixed && !c.computed);
  return [...new Set([...boxes, ...cells].filter((f) => isSigned(f.key, f.label, f.type)).map((f) => f.key))];
}

/** F/QC/42's signatures stand in lines of their own ("CHECKED BY – QC SUPERVISOR"), a box for every month. */
export const QC_SIGN_LINES_ID = "qc-portable-items";
export const isSignLine = (documentId: string | undefined, row: LogSheetRow): boolean => documentId === QC_SIGN_LINES_ID && /\bby\b/i.test(String(row.parameter ?? ""));
