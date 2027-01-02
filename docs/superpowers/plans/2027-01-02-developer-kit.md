# Developer kit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A super-admin Developer kit page in DCRS that makes read-only API keys per module, and the Scores API program
(port 4105) answering every module's read endpoints with those keys.

**Architecture:** DCRS's server writes the key list (digests only) to `app_storage` scope `developer-kit`, key `keys` — a
scope `/api/storage` never serves (`storedItems` reads only `company` and the user's id). The Scores API program reads that
item read-only, checks keys by SHA-256 digest, calls DCRS's engine as the system and cuts every answer down to the key's
modules with `departmentOfDocument`. The page's endpoint list, the OpenAPI file and the guide are all drawn from one
catalogue file.

**Tech Stack:** TypeScript, Express, node:test (`npm run test:unit -- <name>`), React (existing pages), PostgreSQL via the
existing `readItem`/`writeItem`.

**Spec:** `docs/superpowers/specs/2027-01-02-developer-kit-design.md`

## Global Constraints

- Read only: no route in the program writes; its DB connections keep `default_transaction_read_only = on`.
- Keys shown once; stored as SHA-256 hex digest only; never in a log line, an answer or an error.
- Key format: `dcrs_kit_` + 32 random bytes as hex (73 chars). Made on the DCRS server (`crypto.randomBytes`).
- Modules: `PLANT_DEPARTMENTS` codes (SYS, MKT, PUR, STR, QC, QA, PRD, MNT, HR, DISP) plus `SCORES`.
- A record/document of a module the key lacks: 404 `not-found`, never 403.
- 120 calls a minute per key; answers kept 60 s (as §488).
- The old key file `backend/data/scores-api-key.txt` works for `/api/v1/scores` only.
- People: HR Master staff, fields `gp3No`, `name`, `designation`, `department` only.
- Super admin = role `admin`; the page and `/api/developer-kit/*` refuse everyone else.
- No CORS headers from the program.
- REQUIREMENTS section: **§499**.
- Owner rules: check on a private dev-local copy (4111/5175) before live; no test account on the plant; no deploy, restart
  or push without the owner's yes; commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Plant disk is nearly full: run only the named test files, never the whole suites in parallel.

## Review Focus

1. A key with QC only asks `/api/v1/qc/records/{id}` for an HR record id → 404 (test in Task 4).
2. A key switched off or deleted keeps working until the program re-reads → must stop within 60 s (test in Task 4 with a
   fake clock).
3. Module in the address written in capitals or unknown (`/api/v1/QC/...`, `/api/v1/xyz/...`) → capitals accepted,
   unknown 404 (test in Task 4).
4. The key list item missing or broken JSON (fresh plant) → program answers 401 for kit keys, old scores key still works
   (test in Task 4).
5. Try it with the program stopped → the page shows "The API program is not running on the plant PC." not a crash
   (test in Task 2).

---

### Task 1: The key list

**Files:**
- Create: `backend/developerKitKeys.ts`
- Test: `backend/tests/developerKitKeys.test.ts`

**Interfaces:**
- Produces:
  - `export const KIT_SCOPE = "developer-kit"`, `export const KIT_KEY = "keys"`
  - `export const KIT_MODULES: readonly string[]` — `PLANT_DEPARTMENTS` codes then `"SCORES"`
  - `export interface KitKey { id: string; name: string; modules: string[]; active: boolean; digest: string; createdAt: string; createdBy: string }`
  - `export interface KitList { keys: KitKey[]; publicAddress: string }`
  - `export type PublicKitKey = Omit<KitKey, "digest">`
  - `export function parseKitList(value: string | null): KitList` — broken/missing → `{ keys: [], publicAddress: "" }`
  - `export function digestOf(key: string): string` — sha256 hex
  - `export function newKey(): string`
  - `export function addKey(list: KitList, input: { name: string; modules: string[] }, by: string, now: Date): { list: KitList; key: string; made: PublicKitKey } | { wrong: string }`
  - `export function setActive(list: KitList, id: string, active: boolean): KitList | null` (null = no such id)
  - `export function removeKey(list: KitList, id: string): KitList | null`
  - `export function setAddress(list: KitList, address: string): KitList | { wrong: string }` — must be `https://`, no path
  - `export function publicList(list: KitList): { keys: PublicKitKey[]; publicAddress: string }`
  - `export function findKey(list: KitList, given: string): KitKey | null` — by digest, `timingSafeEqual`, active only

- [ ] **Step 1: Write the failing tests** — `addKey` refuses an empty name, a name over 60 chars, no modules, an unknown
  module (`"XYZ"`), a duplicate name (case-insensitive); upper-cases modules; the returned key matches
  `/^dcrs_kit_[0-9a-f]{64}$/`; `made` and `publicList` carry no `digest`; `findKey` finds the key, not after
  `setActive(false)`, not after `removeKey`, not for a wrong key; `parseKitList("{oops")` gives empty; `setAddress` refuses
  `http://x` and `https://x/path`, keeps `https://chip-bubble-levitator.ngrok-free.dev` without a trailing `/`.
- [ ] **Step 2: Run** `npm run test:unit -- developerKitKeys` — expect FAIL (module missing).
- [ ] **Step 3: Implement** the functions above. Pure; no I/O.
- [ ] **Step 4: Run** the same — expect PASS.
- [ ] **Step 5: Commit** `git commit -m "§499 Developer kit: the key list" -- backend/developerKitKeys.ts backend/tests/developerKitKeys.test.ts`

### Task 2: DCRS routes for the super admin

**Files:**
- Create: `backend/developerKitRoutes.ts`
- Modify: `backend/index.ts` (register beside `registerBackupRoutes`, line ~519)
- Test: `backend/tests/developerKitRoutes.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `export function registerDeveloperKitRoutes(app: Express, deps: { requireAuth: RequestHandler; requireAdmin: RequestHandler; logActivity: LogActivity; store?: { readItem; writeItem }; apiBase?: string }): void`
  - `GET /api/developer-kit` → `publicList`
  - `POST /api/developer-kit/keys` `{name, modules}` → 201 `{ key, made }`
  - `POST /api/developer-kit/keys/:id/active` `{active: boolean}` → 200 list
  - `DELETE /api/developer-kit/keys/:id` → 200 list
  - `PUT /api/developer-kit/address` `{address}` → 200 list
  - `POST /api/developer-kit/try` `{key, path}` → forwards `GET {apiBase}{path}` (default `http://127.0.0.1:${SCORES_PORT||4105}`)
    with `Authorization: Bearer key`, 20 s timeout; answers `{ status, body }`; program down → 502
    `{ error: "The API program is not running on the plant PC." }`. `path` must start `/api/v1/` or be `/health`.
  - Writes go through `writeItem(KIT_SCOPE, KIT_KEY, json, version, userEmail)`; a 409 version clash retries once.
  - Activity log lines: "Developer kit: key made" / "switched on|off" / "deleted" / "address changed", target = key name.
    Never the key.

- [ ] **Step 1: Write the failing tests** (fake store, fake auth that sets role from a header): staff → 403 on every route;
  admin makes a key → answer has `key`, stored JSON has the digest and not the key; GET never shows `digest`; off/on/delete
  work, unknown id 404; try with a stopped `apiBase` (unused port) → 502 with the sentence above; try path `/etc/x` → 400;
  no log line contains the key (capture `logActivity` and `console`).
- [ ] **Step 2: Run** `npm run test:unit -- developerKitRoutes` — FAIL.
- [ ] **Step 3: Implement**, then register in `backend/index.ts`: `registerDeveloperKitRoutes(app, { requireAuth, requireAdmin, logActivity });`
- [ ] **Step 4: Run** — PASS. Also the repo's server tsc — 0 errors.
- [ ] **Step 5: Commit** the three files.

### Task 3: Engine reads for a whole module

**Files:**
- Modify: `frontend/src/engineHost/entry.ts` (`recordsOp` ~1325, `searchOp` ~1363, `peopleOp` ~1610)
- Test: `backend/tests/engineHost.test.ts` (add cases in its style)

**Interfaces:**
- Produces (engine args, all optional so Mitra's routes are unchanged):
  - `records` / `search`: `department: string` — only records whose `departmentOfDocument(r.documentId)` equals it.
  - `people`: with `all: true` and no `q` → `{ people: [{ gp3No, name, designation, department }], total }`, every HR Master
    line, sorted by name, no `limit` cap below 1000.

- [ ] **Step 1: Write the failing tests**: `records` with `department: "QC"` returns only QC records from a fixture holding
  QC and HR records; `search` the same; `people` `{all:true}` returns exactly those four fields per line; `people` without
  `q` or `all` still refuses 400 (Mitra's rule kept).
- [ ] **Step 2: Run** `npm run test:unit -- engineHost` — FAIL on the new cases.
- [ ] **Step 3: Implement**; the engine bundle is rebuilt by the host when its source changes (`engineBundleIsCurrent`).
- [ ] **Step 4: Run** — PASS, and `npm run test:unit -- apiV1Records` still PASS.
- [ ] **Step 5: Commit**.

### Task 4: The program answers module endpoints

**Files:**
- Create: `backend/developerKitApi.ts`
- Modify: `backend/scoresApi.ts` (accept kit keys on `/api/v1/scores` when `SCORES` ticked; mount kit routes before the 404),
  `scripts/scores-api.ts` (pass a `kitList: () => Promise<string | null>` reading `app_storage` `developer-kit`/`keys`)
- Test: `backend/tests/developerKitApi.test.ts`; `backend/tests/scoresApi.test.ts` must still pass

**Interfaces:**
- Consumes: Task 1 (`parseKitList`, `findKey`), Task 3 engine args, `departmentOfDocument` from
  `frontend/src/data/seed/documentDepartments.ts`.
- Produces: `export function registerKitRoutes(app: Express, deps: { kitList: () => Promise<string | null>; read: ScoresApiDeps["read"]; now?: () => number; log?: (line: string) => void }): { keyFor(req: Request): Promise<KitKey | null> }`
  - Key taken from `Authorization: Bearer`, `X-API-Key` or `?key=` (as §488). List re-read when older than 60 s.
  - `GET /api/v1/modules` → `{ name, modules }`
  - `GET /api/v1/:module/documents` → engine `documents` (limit 200), filtered to the module
  - `GET /api/v1/:module/documents/:id` → engine `document`; other module → 404
  - `GET /api/v1/:module/records` (`from,to,status,documentId,limit,offset`) → engine `records` with `department`
  - `GET /api/v1/:module/records/search` (`q,...`) → engine `search` with `department`
  - `GET /api/v1/:module/records/:id` → engine `record`; its `documentId` outside the module → 404
  - `GET /api/v1/people` (HR ticked) → engine `people` `{all:true}`
  - `GET /api/v1/equipment` (`q,limit`; MNT ticked) → engine `equipment`
  - Engine caller: `{ userId: "system", userName: "API key <name>", email: "system", departments: null, client: "API key <name>", role: "admin" }`
  - Drop `route` and `link` fields from every answer object, at any depth.
  - Refusals: 401 `bad-key`, 404 `not-found` (unknown module, module not ticked, other module's item), 429 `too-many` per key.
  - Log line: `[kit api] <key name> GET <path without query> <status> <ms>ms` — never the key or the query string.

- [ ] **Step 1: Write the failing tests** (fake `read` returning fixed bodies, fake `kitList`, fake clock): the 5 Review
  Focus cases; a QC key on `/api/v1/hr/records` → 404; `/api/v1/QC/records` works; records call passes `department: "QC"`
  to `read`; `route`/`link` gone from the answer; HR key `/api/v1/people` gives only the four fields; a kit key without
  SCORES → 404 on `/api/v1/scores`, with SCORES → 200; the old file key → 200 on scores, 401 on `/api/v1/qc/records`;
  121st call in a minute from one key → 429 while another key still gets 200; the key is in no log line.
- [ ] **Step 2: Run** `npm run test:unit -- developerKitApi` — FAIL.
- [ ] **Step 3: Implement** and wire into `createScoresApi` (`ScoresApiDeps.kitList?`) and `scripts/scores-api.ts`.
- [ ] **Step 4: Run** `developerKitApi` and `scoresApi` — PASS.
- [ ] **Step 5: Commit**.

### Task 5: The Developer kit page

**Files:**
- Create: `frontend/src/data/developerKitEndpoints.ts`, `frontend/src/pages/DeveloperKitPage.tsx`
- Modify: `frontend/src/store/router.tsx` (route `developer-kit`, admin only like `user-master-list`),
  `frontend/src/App.tsx` (case beside `user-master-list`, line ~218), `frontend/src/components/layout/Sidebar.tsx`
  (item "Developer kit" under Users & Access, admin only)
- Test: `frontend/tests/developerKitEndpoints.test.ts`

**Interfaces:**
- Consumes: Task 2 routes.
- Produces (`developerKitEndpoints.ts`):
  - `export interface KitEndpoint { module: string; method: "GET"; path: string; summary: string; params: { name: string; example: string; note: string }[] }`
  - `export function endpointsFor(module: string): KitEndpoint[]` — the table in the spec; `people` only for HR,
    `equipment` only for MNT, `scores` only for SCORES
  - `export function exampleLink(base: string, e: KitEndpoint): string` — with the params' examples, no key
  - `export function curlFor(base: string, e: KitEndpoint): string` — `-H "Authorization: Bearer YOUR_KEY" -H "ngrok-skip-browser-warning: true"`
  - `export function openApiDocument(base: string): object` — OpenAPI 3.0.3, bearer security, every endpoint
  - `export function developerGuide(base: string): string` — Markdown, drawn from
    `share/DCRS-scores-guide-for-replit.md`'s sections (server-only rule, Secrets, errors, last-good answer) plus a table
    of all endpoints

- Page (follows `UserMasterListPage` look, daylight theme): keys table (name, modules, On/Off switch, created, Delete with
  confirm), "New key" dialog (name, module ticks) → key box with Copy and "This key is shown only now.", public address with
  Edit, module tabs listing endpoints with Copy link / curl / Try it (paste key field, path, answer shown as formatted JSON,
  status), buttons Download OpenAPI (`dcrs-kit.openapi.json`) and Download guide (`dcrs-developer-guide.md`). PDF listed
  as "not yet".

- [ ] **Step 1: Write the failing tests**: `endpointsFor("QC")` has documents/records/search/record and no people;
  `endpointsFor("HR")` includes people; `exampleLink` never contains `key=`; `openApiDocument` has every path of every
  module and `components.securitySchemes.bearer`; `developerGuide` contains "never from the browser".
- [ ] **Step 2: Run** `npm run test:unit -- developerKitEndpoints` — FAIL.
- [ ] **Step 3: Implement** the catalogue, then the page and the three small wiring edits.
- [ ] **Step 4: Run** the test — PASS; app `tsc` 0 errors.
- [ ] **Step 5: Commit**.

### Task 6: Written down and checked on a private copy

**Files:**
- Modify: `docs/REQUIREMENTS.md` (§499 after §497, CRLF as the file), `docs/scores-api.md` (kit keys and endpoints)

- [ ] **Step 1:** Write §499 and the guide changes.
- [ ] **Step 2:** Start private dev-local `LOCAL_API_PORT=4111 LOCAL_WEB_PORT=5175 node scripts/dev-local.ts` (background) and
  the program against it on a spare port (`SCORES_PORT=4115 DCRS_FOLDER=<its temp data>`; check the port is free first).
- [ ] **Step 3:** In the browser at `http://localhost:5175` as the local admin: open Developer kit, make a key with QC +
  SCORES, copy it, Try it on `/api/v1/qc/records` and `/api/v1/scores` (200), on `/api/v1/hr/records` (404); switch it off,
  wait a minute, Try it → 401; delete it. Download both files and open them.
- [ ] **Step 4:** Sign in as a staff test account on 5175 (made and deleted by a wrapper of
  `tests/verify_with_test_account.py`): no Developer kit in the menu; `/developer-kit` refused.
- [ ] **Step 5:** Stop the private servers started in Step 2 (by their own PIDs). Commit docs. Report to the owner and ask
  before going live: live needs the DCRS build, one DCRS restart, and the Scores API folder moved to the new commit and its
  task restarted.
