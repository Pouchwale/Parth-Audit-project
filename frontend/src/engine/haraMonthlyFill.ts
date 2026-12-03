// F/SYS/12's VERIFICATION STATUS (REQUIREMENTS §419; the owner, 3-Dec-2026: "autofill every row of 3rd column with C but keep
// it editable"). A new sheet takes it from the column's standard; a sheet made before then takes it when a person who may
// fill it opens it. A sheet with any line's status already chosen is left as it is.

import type { LogSheetData } from "../types";

export const HARA_MONTHLY_FILL_NOTE = "Verification status written C on every line; each can be changed.";

export function haraMonthlyFillOnOpen(documentId: string, data: LogSheetData | undefined): LogSheetData | null {
  if (documentId !== "sys-hara-monthly" || !data?.rows?.length) return null;
  if (data.rows.some((r) => String(r.verification ?? "") !== "")) return null;
  return { ...data, rows: data.rows.map((r) => ({ ...r, verification: "C" })) };
}
