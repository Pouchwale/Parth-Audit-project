# Developer kit: read-only API keys and module endpoints (design, 2-Jan-2027)

## Intent

The owner, 2-Jan-2027: "create the developer kit, end points, api inside frontend in superadmin so in that i can give api,
end point and make all module api".

The owner runs other systems online (the GP3 portal, the online system that already reads scores). They want to hand those
systems a key and a list of addresses so they can pull DCRS data for every module, without anyone signing in as a DCRS
person. The super admin manages this from a page inside DCRS.

## Decisions the owner made

- **Read only.** A key can never fill, submit, verify, delete or change anything in DCRS.
- **Grow the existing Scores API program** (REQUIREMENTS §488, `backend/scoresApi.ts`, `scripts/scores-api.ts`, port
  4105, already carried to the internet by the ngrok tunnel). The internet reaches only this program, never DCRS's own
  server (port 4100), its sign-in page or its writing routes.

## Goals

1. A **Developer kit** page in DCRS, seen and opened by the super admin (role `admin`) only.
2. On it, the super admin **creates a key**: a name (who it is for, e.g. "GP3 portal") and the modules it may read, ticked
   from DCRS's departments (`PLANT_DEPARTMENTS`: SYS, MKT, PUR, STR, QC, QA, PRD, MNT, HR, DISP) plus **Scores**.
3. The key is **shown once** with a Copy button. DCRS keeps only its SHA-256 digest; it cannot show the key again.
4. Each key can be **switched off** and on, and **deleted**. Off or deleted, the program refuses it within a minute.
5. The page lists the **endpoints per module** (one tab or section per module): method, address, what it answers, the
   query options, a Copy button for the full public link, and a ready `curl` example.
6. **Try it**: the super admin pastes a key, picks an endpoint, and sees the real answer.
7. **Downloads**: an OpenAPI file of the kit's endpoints and a one-page developer guide (English, plain).
8. The program answers every module's read endpoints, each key limited to its ticked modules.

## Endpoints (served by the grown program)

All under `/api/v1`, key as today's scores key (`Authorization: Bearer`, `X-API-Key` or `?key=`):

| Endpoint | Answers | Engine op |
|---|---|---|
| `GET /api/v1/modules` | the modules this key may read | none |
| `GET /api/v1/{module}/documents` | the module's documents (formats) | `documents` |
| `GET /api/v1/{module}/documents/{id}` | one document | `document` |
| `GET /api/v1/{module}/records?from=&to=&status=&documentId=` | records in a date range | `records` |
| `GET /api/v1/{module}/records/search?q=` | records found by words | `search` |
| `GET /api/v1/{module}/records/{id}` | one record, whole | `record` |
| `GET /api/v1/people?q=` | HR people list, whole when `q` is left out: only a key with HR ticked; everyone but super admins and switched-off accounts, with name, GP3 No., designation and department only (owner approved, 2-Jan-2027) | `people` |
| `GET /api/v1/equipment?q=` | F/MNT/01 machines, whole list when `q` is left out: only a key with MNT ticked | `equipment` |
| `GET /api/v1/scores` | unchanged (§488): a key with Scores ticked, or the old key file | `scores` |
| `GET /health` | unchanged | none |

`{module}` is the department code in lower case (`qc`, `hr`, ...). The answers are the engine's own answers, as
`backend/apiV1Records.ts` gives them to Mitra, minus anything that only makes sense to a signed-in person (routes/links into
the DCRS app).

## Rules

- **Department limit.** The engine is called with a caller whose `departments` is the key's ticked modules (not `null`), so
  DCRS's own department rule decides what is seen. A record of another module is answered 404, never 403, so a key cannot
  learn it exists.
- **Read only twice over.** The program's database connections stay `default_transaction_read_only = on`, and its engine
  store's `writeItem` still refuses. No write route exists.
- **Keys never in a log, an answer or an error.** Only the key's name and id are logged.
- **Limits.** Today's 120 calls a minute becomes 120 calls a minute per key. Answers are kept a minute as today.
- **The old scores key file** (`backend/data/scores-api-key.txt`) keeps working for `/api/v1/scores` only, so the owner's
  online system needs no change.

## Calls made after the builder check (my calls, for the owner to check)

- **Scope is exactly the ticked modules.** Access levels and the plant's access rules (`viewFor`, `lineVisibility`) are not
  used for a key: the engine host gets a department-only caller mode, so a key never sees a module it was not given and
  always sees its own modules whole.
- **No figures endpoint.** The engine's `figures` op answers a worded question for Mitra, not a set of module figures; it is
  left out. `people` and `equipment` answer the whole list when `q` is left out (a small change to those ops).
- **Server to server only.** The program sends no CORS headers, so a key cannot be used from a web page's own code; the
  guide says keys belong on the other system's server.
- **Try it goes through DCRS's server**, which forwards the pasted key to 127.0.0.1:4105 for that one call and neither
  stores nor logs it, so Try it works even when the tunnel is down.

## Where the keys live

The program only reads the database, so the **DCRS server writes the keys**: a super-admin-only route in DCRS's backend
saves the key list (name, modules, on/off, digest, created by/at) as one stored item, e.g. `app_storage` scope `system`, key
`developerKitKeys`. The program reads that item (by its `seq`, re-read at most once a minute) and checks a key by digest with
`timingSafeEqual`. Creating the key's random value happens on the DCRS server, not in the browser (the LAN page is plain
http, where the browser's crypto is missing).

Going live therefore needs: the new DCRS build, **one DCRS restart** (new backend route), and the Scores API program moved
to the new commit and restarted (its own task, §488 memory). This corrects the chat's earlier "DCRS needs no restart".

## Approaches considered

1. **Grow the Scores API program (chosen).** The tunnel shows only a read-only program; the old scores link keeps working.
   Costs a second program to move on each deploy, and no PDF there.
2. **Routes inside DCRS's own server.** Reuses `/api/v1` code and PDF printing, but outside systems could reach it only by
   tunnelling the whole of DCRS, sign-in page included. Rejected by the owner.

## Non-goals

- No writing of any kind (owner's decision).
- No PDF of a record in this first version: the program has no browser to print with. Listed on the page as "not yet".
- No per-key usage counts or "last used" in this first version: the program cannot write to the database. (Builder may
  add it later through a small file of the program's own if the owner asks.)
- No change to who can reach port 4100; the tunnel is not changed.
- No customers from the GP3 portal (owner's standing rule, 1-Dec-2026).

## Anti-goals (a failure even if it works)

- A key seeing a module it was not given, or any password, session token or key digest in an answer.
- Anything in the tunnel that changes DCRS data.
- The owner's existing scores link breaking.
- A staff account (not role `admin`) seeing the Developer kit in the menu or opening its address.

## The page (text sketch)

```
Developer kit                                      Public address: https://chip-bubble-levitator.ngrok-free.dev [edit]

Keys                                                                       [ + New key ]
  GP3 portal     QC, HR, Scores      On  [switch]   created 2-Jan-2027 by Super admin   [Delete]
  Online system  Scores              On  [switch]   ...

Endpoints    [QC] [HR] [PUR] [STR] [PRD] [MNT] [SYS] [MKT] [QA] [DISP] [Scores]
  GET /api/v1/qc/records?from=2027-01-01&to=2027-01-31        [Copy link] [curl] [Try it]
      Records of Quality Control between two dates. Options: status, documentId.
  ...
[Download OpenAPI]  [Download guide]
```

New key dialog: name, module ticks, [Create] → the key in a box with [Copy] and the line "This key is shown only now.".

## Left to the builder

- Exact React component layout, following DCRS's existing super admin pages (e.g. Users & Access, the §463 dashboard) and
  the daylight theme.
- Where the "public address" setting is kept (the same stored item is fine).
- Which engine answer fields to drop as person-only.
- Tests: unit tests for the key checks (wrong, off, deleted, other module → 404, old key file → scores only) and a browser
  check on a private dev-local copy (owner's rule: check locally before deploy; test account made and deleted there only).
- A REQUIREMENTS.md section number (next free §).
