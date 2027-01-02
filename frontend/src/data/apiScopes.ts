// THE DCRS API'S SUBMODULES (REQUIREMENTS §501): the one list the super admin's Developer kit page, the Scores API
// program's /api/v1 routes (backend/dcrsApi.ts) and its sender (backend/apiSender.ts) all read.
//
// The owner, 2-Jan-2027, from the "API master prompt" (the OneDesk CRM way): scores only, read only, Send + Ask.
// To share more later: one line here and one reader in backend/dcrsApi.ts (SCOPE_READERS). An id never changes after
// it has gone live, because the other app files the data under it.

export interface ApiScope {
  /** "scores.this-month": never changed after release. */
  id: string;
  /** "Scores" */
  module: string;
  /** "This month" */
  label: string;
  /** Under /api/v1, e.g. "/scores/this-month". */
  path: string;
  /** True only where a pending request can be approved or rejected; nothing in DCRS can be, so far. */
  canAct: boolean;
}

export type ApiAccess = "read" | "act";

export const API_SCOPES: readonly ApiScope[] = [
  { id: "scores.this-month", module: "Scores", label: "This month", path: "/scores/this-month", canAct: false },
  { id: "scores.last-month", module: "Scores", label: "Last month", path: "/scores/last-month", canAct: false },
];

/** The short name every message carries as `source`. */
export const API_SOURCE = "dcrs";
/** What a DCRS API key starts with: letters alone, so chat and email cannot break it. */
export const API_KEY_PREFIX = "DcrsApi";
/** How long a key may last, as the page offers it. */
export const API_KEY_LASTS = [
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
  { id: "1y", label: "1 year", days: 365 },
  { id: "never", label: "Until removed", days: null },
] as const;
export type ApiKeyLasts = (typeof API_KEY_LASTS)[number]["id"];

export const scopeById = (id: string): ApiScope | undefined => API_SCOPES.find((s) => s.id === id);
